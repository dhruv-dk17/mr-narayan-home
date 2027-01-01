(() => {
  'use strict';

  const CONFIG = window.RESIDENCE || {};
  const PIECES = ['sejour', 'cuisine', 'chambre-1', 'chambre-2'];
  const ADRESSES = { sejour: 'living-room', cuisine: 'kitchen', 'chambre-1': 'bedroom-1', 'chambre-2': 'bedroom-2' };
  const T = {
    nom: 'Residence', choisir: 'Choose a floor', choisirSous: 'Open its plan and visit every room.',
    etage: n => `Floor ${n}`, etageSous: 'Choose a room to step inside.',
    sejour: 'Living room', cuisine: 'Kitchen', 'chambre-1': 'Bedroom 1', 'chambre-2': 'Bedroom 2',
    glisser: 'Drag to see it all.', versFacade: 'to the building', versPlan: 'to the plan',
    surface: 'Area', prix: 'Price', statut: 'Availability',
    message: (nom, lieu) => `Hello, I would like more information about ${nom}${lieu ? ` (${lieu})` : ''}.`
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const corps = document.body, scene = $('#scene'), monde = $('#monde'), titre = $('#titre');
  const vues = Object.fromEntries($$('.vue').map(v => [v.dataset.vue, v]));
  const lecteurs = $$('.clip');
  const couches = [...Object.values(vues), ...lecteurs];
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const borner = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------- places: façade, floor plan, room. The address is the only source of truth. ---------- */
  const lire = () => {
    const m = location.hash.match(/^#\/floor-([1-4])(?:\/([a-z0-9-]+))?$/);
    if (!m) return { l: 'facade' };
    const p = PIECES.find(x => ADRESSES[x] === m[2]);
    return p ? { l: 'piece', e: +m[1], p } : { l: 'plan', e: +m[1] };
  };
  const vueDe = x => (x.l === 'piece' ? x.p : x.l);
  const clipEntre = (a, b) => {
    if (a.l === 'facade' && b.l === 'plan') return `etage-${b.e}`;
    if (a.l === 'plan' && b.l === 'facade') return `etage-${a.e}-r`;
    if (a.l === 'plan' && b.l === 'piece' && a.e === b.e) return b.p;
    if (a.l === 'piece' && b.l === 'plan' && a.e === b.e) return `${a.p}-r`;
    return null;
  };
  const inverse = n => (n.endsWith('-r') ? n.slice(0, -2) : `${n}-r`);

  /* ---------- pictures ---------- */
  const images = {};
  function image(nom) {
    return images[nom] || (images[nom] = new Promise(res => {
      const im = $('img', vues[nom]), d = im.dataset;
      const ok = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(res);
      if (im.complete && im.naturalWidth) return ok();
      im.onload = ok;
      im.onerror = () => { images[nom] = null; res(); };      // asked again next time
      if (d.src) { im.srcset = d.srcset; im.src = d.src; }
    }));
  }

  /* ---------- transition clips: fetched whole ahead of time, the chosen one always first ---------- */
  const Clips = (() => {
    const PATIENCE = 4000;                       // beyond this a simple cross-fade replaces the clip
    const local = location.protocol === 'file:';
    const tous = {};
    let ext = '.mp4', file = [], fond = null, urgents = 0;

    const codec = (async () => {                 // AV1 is about 40% lighter, only where it plays smoothly
      const type = 'video/mp4; codecs="av01.0.05M.08"';
      try {
        if (!lecteurs[0].canPlayType(type) || !navigator.mediaCapabilities) return;
        const i = await navigator.mediaCapabilities.decodingInfo({
          type: 'file', video: { contentType: type, width: 1280, height: 720, bitrate: 2500000, framerate: 30 }
        });
        if (i.supported && i.smooth) ext = '.av1.mp4';
      } catch { /* H.264 */ }
    })();

    const clip = n => {
      if (!tous[n] || (tous[n].etat === 'pret' && tous[n].ext !== ext)) tous[n] = { n, etat: 'vide', part: 0, essais: 0 };
      return tous[n];
    };

    function lancer(c) {
      if (c.etat !== 'vide') return c.fin;
      c.etat = 'charge'; c.part = 0; c.t0 = performance.now(); c.arret = new AbortController();
      return (c.fin = (async () => {
        await codec;
        c.ext = ext;
        const url = `media/${c.n}${c.ext}`;
        if (local) { c.url = url; c.part = 1; c.etat = 'pret'; return; }
        try {
          const r = await fetch(url, { signal: c.arret.signal });
          if (!r.ok) throw new Error(r.status);
          const total = +r.headers.get('content-length') || 0, bouts = [];
          let recu = 0;
          c.t0 = performance.now();
          const l = r.body.getReader();
          for (;;) {
            const { done, value } = await l.read();
            if (done) break;
            bouts.push(value); recu += value.length;
            if (total) c.part = Math.min(1, recu / total);
          }
          if (recu < total) throw new Error('incomplet');
          c.url = URL.createObjectURL(new Blob(bouts, { type: 'video/mp4' }));
          c.part = 1; c.etat = 'pret';
        } catch {
          if (!c.arret.signal.aborted) c.essais++;
          c.etat = 'vide'; c.part = 0;
        }
      })());
    }

    const econome = () => {
      const k = navigator.connection;
      return !!k && (k.saveData || /2g/.test(k.effectiveType || ''));
    };
    async function pomper() {
      if (fond || urgents || document.hidden || calme.matches || econome()) return;
      const n = file.find(x => clip(x).etat === 'vide' && clip(x).essais < 3);
      if (!n) return;
      fond = clip(n);
      await lancer(fond);
      if (fond.etat === 'pret' && file[0] === n) amorcer(fond.url);
      fond = null;
      pomper();
    }
    document.addEventListener('visibilitychange', pomper);

    async function obtenir(n, valable) {
      const c = clip(n);
      if (c.etat !== 'pret') {
        if (fond && fond !== c && fond.part < .6) fond.arret.abort();
        const t = performance.now();
        urgents++;
        lancer(c).then(() => { urgents--; pomper(); });
        while (c.etat === 'charge') {
          await pause(50);
          if (!valable()) return null;
          const dt = performance.now() - t;
          if (dt > 300) attente(c.part);
          const reste = c.part > .02 ? (performance.now() - c.t0) * (1 - c.part) / c.part : dt > 2500 ? Infinity : 0;
          if ((dt > 900 && dt + reste > PATIENCE) || dt > PATIENCE + 1500) break;
        }
        attente(null);
        if (c.etat === 'charge') {               // given up: the picture gets all the bandwidth
          file = [];
          if (c.part < .6) c.arret.abort();
        }
      }
      return c.etat === 'pret' ? c.url : null;
    }

    return {
      obtenir,
      prevoir(liste) { file = liste; pomper(); },
      devancer(n) {
        file = [n, ...file.filter(x => x !== n)];
        if (clip(n).etat === 'pret') amorcer(clip(n).url);
        pomper();
      },
      repli() { ext = '.mp4'; }                  // a browser that announced AV1 but failed to play it
    };
  })();

  const jauge = $('#attente');
  function attente(part) {                       // null: hidden, -1: length unknown
    jauge.hidden = part === null;
    jauge.classList.toggle('inconnu', part === -1);
    if (part !== null) jauge.style.setProperty('--p', Math.max(0, part).toFixed(3));
  }
  async function patienter(attendu, moi) {
    const id = setTimeout(() => { if (moi === course) attente(-1); }, 300);
    await attendu;
    clearTimeout(id);
    if (moi === course) attente(null);
  }

  /* ---------- layers: the newest one fades in on top, then the ones below are switched off ---------- */
  let pile = 1;
  vues.facade.style.zIndex = pile;
  let dessus = vues.facade, fondu = Promise.resolve();
  function montrer(el, ms) {
    if (dessus !== el) {
      dessus = el;
      el.style.zIndex = ++pile;
      el.style.visibility = 'visible';
      el.style.opacity = 1;
      fondu = ms ? el.animate({ opacity: [0, 1] }, { duration: ms, easing: 'cubic-bezier(.4,0,.4,1)' }).finished.catch(() => {}) : Promise.resolve();
    }
    return fondu.then(() => {
      if (dessus !== el) return;
      for (const c of couches) if (c !== el) {
        c.style.visibility = 'hidden';
        if (c.pause) c.pause();
      }
    });
  }

  /* ---------- playing a clip ---------- */
  let passer = null;                             // ends the running clip early
  function amorcer(url) {                        // puts a clip in the player that is not on screen, ready to start
    const libres = lecteurs.filter(v => v !== dessus);
    const v = libres.find(x => x.dataset.url === url) || libres.sort((a, b) => (+a.style.zIndex || 0) - (+b.style.zIndex || 0))[0];
    if (v.dataset.url !== url) { v.dataset.url = url; v.src = url; v.load(); }
    return v;
  }
  const premiereImage = v => new Promise(res => {
    const debut = v.currentTime, t = performance.now();
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(res);
    const id = setInterval(() => {               // second witness, for browsers where the callback is missing or late
      if (v.currentTime > debut + .06) res();
      else if (performance.now() - t < 2000) return;
      clearInterval(id);
    }, 40);
  });
  const finDe = (v, moi) => new Promise(res => {
    let t = -1, depuis = performance.now();
    const fini = () => { clearInterval(id); v.removeEventListener('ended', fini); passer = null; res(); };
    const id = setInterval(() => {
      if (moi !== course || v.error || v.duration - v.currentTime <= .3) return fini();
      if (v.currentTime !== t || document.hidden) { t = v.currentTime; depuis = performance.now(); }
      else if (performance.now() - depuis > 1500) fini();
    }, 30);
    v.addEventListener('ended', fini);
    passer = fini;
  });

  async function jouer(nom, url, depart, cible, attendu, moi) {
    const v = amorcer(url);
    let parti = false;
    try {
      if (depart || v.currentTime) v.currentTime = depart;
      v.style.zIndex = 0; v.style.opacity = 0; v.style.visibility = 'visible';
      const vue = premiereImage(v);
      parti = await Promise.race([Promise.all([v.play(), vue]).then(() => true), pause(1800).then(() => false)]);
    } catch {
      if (v.error && v.error.code >= 3) Clips.repli();
    }
    if (moi !== course) { v.pause(); return true; }
    if (!parti) { v.pause(); return false; }     // too slow or unreadable: the caller cross-fades
    joue = { nom, v };
    Clips.prevoir(suite(ici));
    const soir = facade.classList.contains('soir'), visible = montrer(v, soir ? 420 : 140);
    visible.then(() => { if (moi === course) eteindre(); });
    Promise.all([visible, attendu]).then(() => {
      if (moi !== course || dessus !== v) return;
      cible.style.zIndex = ++pile;               // painted ahead of time, all but transparent, so the ending never stalls
      cible.style.opacity = .004;
      cible.style.visibility = 'visible';
    });
    await finDe(v, moi);
    if (moi !== course) return true;
    await patienter(attendu, moi);               // the last frame holds until the picture is ready
    if (moi !== course) return true;
    await montrer(cible, 420);
    if (moi === course) joue = null;
    return true;
  }

  /* moving from one floor to another: the plate leaves, the next one arrives from above or below */
  async function ascenseur(sens, moi) {
    const el = vues.plan;
    await montrer(el, 200);
    if (moi !== course) return;
    await el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${sens * 7}%)` }],
      { duration: 260, easing: 'ease-in' }).finished.catch(() => {});
    if (moi !== course) return;
    await el.animate([{ opacity: 0, transform: `translateY(${-sens * 7}%)` }, { opacity: 1, transform: 'none' }],
      { duration: 460, easing: 'cubic-bezier(.2,.7,.2,1)' }).finished.catch(() => {});
  }

  /* ---------- navigation ---------- */
  const cache = e => !!e && e !== corps && (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden');
  let course = 0, ici = null, joue = null;

  async function aller(vers) {
    const moi = ++course, de = ici, avant = joue, actif = document.activeElement;
    ici = vers; joue = null;
    if (avant) avant.v.pause();
    corps.dataset.lieu = vers.l;
    corps.dataset.mvt = '';
    attente(null);
    ecrire();
    if (cache(actif)) titre.focus({ preventScroll: true });
    recentrer();
    if (vers.l !== 'plan' || !de || de.l !== 'facade') eteindre();
    if (de && scene.getBoundingClientRect().top < 0) scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' });

    const cible = vues[vueDe(vers)], attendu = image(vueDe(vers));
    if (!de && cible !== vues.facade) vues.facade.style.visibility = 'hidden';
    let fait = false;
    if (de && !calme.matches) {
      let nom = clipEntre(de, vers), depart = 0;
      if (avant) {                               // interrupted: go back from the very same frame, else cross-fade
        if (nom && avant.nom === inverse(nom)) depart = Math.max(0, avant.v.duration - avant.v.currentTime);
        else nom = null;
      }
      if (nom) {
        const url = await Clips.obtenir(nom, () => moi === course);
        if (moi !== course) return;
        if (url) fait = await jouer(nom, url, depart, cible, attendu, moi);
      } else if (!avant && de.l === 'plan' && vers.l === 'plan') {
        await ascenseur(Math.sign(vers.e - de.e), moi);
        fait = true;
      }
      if (moi !== course) return;
    }
    if (!fait) {
      await patienter(attendu, moi);
      if (moi !== course) return;
      await montrer(cible, calme.matches ? 200 : 480);
    }
    if (moi !== course) return;
    eteindre();
    delete corps.dataset.mvt;
    if (vers.l === 'piece') promener(moi);
    if (vers.l === 'facade' && de) inviter(moi);
    prevoir(vers, moi);
  }

  /* what the visitor is likely to open next, most likely first */
  const suite = x => {
    if (x.l === 'facade') return [1, 2, 3, 4].map(n => `etage-${n}`);
    if (x.l === 'plan') return [...PIECES.slice(0, 2), `etage-${x.e}-r`, ...PIECES.slice(2)];
    return [`${x.p}-r`, ...PIECES.filter(p => p !== x.p), `etage-${x.e}-r`];
  };
  async function prevoir(x, moi) {
    if (x.l === 'facade') await lumieres();
    for (const n of x.l === 'facade' ? ['plan'] : x.l === 'plan' ? PIECES : ['plan', ...PIECES]) {
      await image(n);
      if (moi !== course) return;
    }
    Clips.prevoir(suite(x));
  }

  /* Moving inside the visit replaces the address instead of adding to the history, so ONE press of the browser's
     or phone's back button leaves the site, from any floor or room. The addresses can still be shared, and the
     back button drawn in the page goes up one level: room, plan, building. */
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/"]');
    if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;     // a new tab stays possible
    e.preventDefault();
    const h = a.getAttribute('href');
    if (h !== (location.hash || '#/')) location.replace(h);
  });
  addEventListener('hashchange', () => aller(lire()));
  addEventListener('keydown', e => { if (e.key === 'Escape' && !retour.hidden) retour.click(); });
  scene.addEventListener('click', () => { if (passer) passer(); });

  /* ---------- texts ---------- */
  const retour = $('#retour'), infos = $('#infos'), contact = $('#contact');

  const courant = (a, oui) => (oui ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));

  function ecrire() {
    const t = T, x = ici, nom = CONFIG.nom || t.nom;
    const lieu = x.l === 'facade' ? '' : x.l === 'plan' ? t.etage(x.e) : `${t.etage(x.e)}, ${t[x.p]}`;
    const h = x.l === 'facade' ? t.choisir : x.l === 'plan' ? t.etage(x.e) : t[x.p];
    if (titre.textContent !== h) {
      titre.textContent = h;
      if (!calme.matches && titre.animate) titre.animate({ opacity: [0, 1], transform: ['translateY(8px)', 'none'] }, { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    const sous = $('#sous');
    sous.textContent = x.l === 'facade' ? t.choisirSous : x.l === 'plan' ? t.etageSous : t.etage(x.e);
    if (x.l === 'piece') {
      const g = document.createElement('span');
      g.className = 'glisser'; g.textContent = ` · ${t.glisser}`;
      sous.append(g);
    }
    document.title = lieu ? `${lieu} · ${nom}` : nom;
    $('#nom').textContent = nom;

    retour.hidden = x.l === 'facade';
    retour.setAttribute('href', x.l === 'piece' ? `#/floor-${x.e}` : '#/');
    const ou = x.l === 'piece' ? t.versPlan : t.versFacade;
    $('em span', retour).textContent = ou;
    retour.setAttribute('aria-label', `Back ${ou}`);

    for (const a of $$('[data-piece]')) {
      a.setAttribute('href', `#/floor-${x.e || 1}/${ADRESSES[a.dataset.piece]}`);
      courant(a, x.p === a.dataset.piece);
    }
    for (const a of $$('#etages [data-etage]')) courant(a, x.e === +a.dataset.etage);

    const d = (x.l === 'plan' && CONFIG.etages && CONFIG.etages[x.e]) || {};
    infos.replaceChildren(...['surface', 'prix', 'statut'].filter(k => d[k]).map(k => {
      const b = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = t[k]; dd.textContent = d[k]; b.append(dt, dd);
      return b;
    }));
    infos.hidden = !infos.children.length;
    sous.hidden = !infos.hidden;

    const num = String(CONFIG.whatsapp || '').replace(/\D/g, '');
    contact.hidden = !num;
    if (num) contact.href = `https://wa.me/${num}?text=${encodeURIComponent(t.message(nom, lieu))}`;
  }

  /* ---------- light: night falls on the façade and the pointed floor lights up, brighter around the pointer ---------- */
  let touche = false;                            // the visitor has started to explore
  const facade = vues.facade, boite = $('.lampes'), lampes = $$('.lampes i'), halos = $('.halos'), torche = $('.torche'), souffle = $('.souffle');
  let allumees = null, eclaire = false;
  const charger = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(`url(${src})`); im.onerror = rej; im.src = src; });
  const lumieres = () => allumees || (allumees = Promise.all([
    charger(`media/facade-allumee-${monde.offsetWidth * Math.min(devicePixelRatio, 2) > 1500 ? 1476 : 1000}.webp`), charger('media/facade-halo.webp')
  ]).then(([vitres, halo]) => {
    for (const l of lampes) l.style.backgroundImage = vitres;
    for (const h of halos.children) h.style.backgroundImage = halo;
    return (eclaire = true);
  }, () => false));

  const eclairer = (sel, on) => { for (const e of $$(sel)) e.classList.toggle('on', on); };
  function eteindre() { eclairer('.on', false); facade.classList.remove('soir'); }

  /* middle of the windows of each floor, in % of .lampes: left end, corner of the building, right end */
  const AXES = {
    4: [[9.5, 38], [63.2, 17], [91.9, 55]], 3: [[9.5, 56], [57.2, 40.6], [93.2, 66.8]],
    2: [[10.3, 73.8], [51.9, 62.6], [94, 80.3]], 1: [[10.6, 90.5], [46.5, 84.5], [71.3, 86.7]]
  };
  const surAxe = (n, u) => {
    const [a, b, c] = AXES[n], x = a[0] + (c[0] - a[0]) * u, [p, q] = x < b[0] ? [a, b] : [b, c];
    return [x, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])];
  };
  const phare = { n: 0, mode: '', x: 0, y: 0, cx: 0, cy: 0, t0: 0, t: 0, fin: 0, id: 0, barre: null };

  function viser(e, a) {                         // over the picture the light is under the pointer, over the list it runs along the floor
    const p = phare, r = (p.mode === 'libre' ? boite : $('i', a)).getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
    if (p.mode === 'libre') { p.cx = x * 100; p.cy = (e.clientY - r.top) / r.height * 100; }
    else [p.cx, p.cy] = surAxe(p.n, borner(x, 0, 1));
  }
  function eclairage(t) {
    const p = phare, k = 1 - Math.exp(-Math.min(60, t - p.t) / 95), w = boite.offsetWidth / 100, h = boite.offsetHeight / 100;
    p.t = t;
    if (p.mode === 'seul') [p.cx, p.cy] = surAxe(p.n, .5 + .5 * Math.cos((t - p.t0) / 1150));     // no pointer: it strolls by itself
    p.x += (p.cx - p.x) * k; p.y += (p.cy - p.y) * k;
    $('u', torche).style.transform = souffle.style.transform = `translate(${(p.x * w).toFixed(1)}px, ${(p.y * h).toFixed(1)}px)`;
    halos.style.setProperty('--vie', (1.12 + .2 * Math.sin((t - p.t0) / 560)).toFixed(3));
    p.barre.style.setProperty('--mx', `${((p.x - AXES[p.n][0][0]) / (AXES[p.n][2][0] - AXES[p.n][0][0]) * 100).toFixed(1)}%`);
    if (facade.classList.contains('soir')) p.fin = t + 800;
    p.id = t < p.fin ? requestAnimationFrame(eclairage) : 0;
  }
  function allumer(n, e, a) {
    const p = phare, l = lampes.find(x => +x.dataset.etage === n), nuit = !facade.classList.contains('soir');
    eteindre();
    p.n = n; p.t0 = performance.now(); p.barre = $(`#etages [data-etage="${n}"]`);
    p.mode = !e || e.clientX === undefined ? 'seul' : a.closest('.zones') ? 'libre' : 'liste';
    if (p.mode === 'seul') [p.cx, p.cy] = surAxe(n, 1); else viser(e, a);
    if (nuit) { p.x = p.cx; p.y = p.cy; }
    l.style.setProperty('--x', `${p.cx.toFixed(1)}%`); l.style.setProperty('--y', `${p.cy.toFixed(1)}%`);
    torche.style.clipPath = l.style.clipPath;
    eclairer(`[data-etage="${n}"]`, true);
    lumieres().then(ok => {
      if (!ok || p.n !== n || !l.classList.contains('on')) return;
      facade.classList.add('soir');
      if (calme.matches) return;                 // reduced motion: the floor lights up, nothing moves
      torche.classList.add('on'); souffle.classList.add('on');
      if (!p.id) { p.t = p.fin = performance.now(); p.fin += 800; p.id = requestAnimationFrame(eclairage); }
    });
  }

  for (const type of ['etage', 'piece']) for (const a of $$(`a[data-${type}]`)) {
    const id = a.dataset[type], sel = `[data-${type}="${id}"]`, surPlan = !!a.closest('.z-plan');
    const entrer = e => {
      touche = true;
      if ('mvt' in corps.dataset) return;
      if (type === 'etage') {
        if (ici.l !== 'facade' || e.pointerType === 'touch') return;
        if (!a.classList.contains('on')) allumer(+id, e, a);
        else if (e.clientX !== undefined) phare.mode = a.closest('.zones') ? 'libre' : 'liste';
        Clips.devancer(`etage-${id}`);
        return;
      }
      if (!surPlan) { eteindre(); eclairer(sel, true); }     // the plan itself stays untouched under the pointer
      if (ici.l === 'plan') { image(id); Clips.devancer(id); }
    };
    const sortir = e => {
      if ('mvt' in corps.dataset) return;
      if (type === 'piece') return eclairer(sel, false);
      if (ici.l === 'facade' && e.pointerType !== 'touch' && a.classList.contains('on')) eteindre();
    };
    a.addEventListener('pointerenter', entrer);
    a.addEventListener('pointerleave', sortir);
    a.addEventListener('focus', entrer);
    a.addEventListener('blur', sortir);
    if (type === 'etage') a.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && a.classList.contains('on') && ici.l === 'facade' && phare.n === +id && phare.mode !== 'seul') viser(e, a); });
  }

  /* a finger does what the mouse does: the light follows it from floor to floor, over the picture and over the list.
     A quick tap opens the floor, a slide only plays with the light. Touch events, not pointer events: they keep
     coming whatever the finger reaches, and refusing the first move keeps the page from scrolling. */
  let doigt = null, gestes = 0, repos = 0;
  const etageSous = t => { const e = document.elementFromPoint(t.clientX, t.clientY); return e && e.closest('.z-facade a, #etages a'); };
  function suivre(t) {
    const d = doigt, a = etageSous(t);
    if (!a) { if (d.a) eteindre(); }
    else if (!d.a || d.a.dataset.etage !== a.dataset.etage) {
      touche = true; gestes++;
      allumer(+a.dataset.etage, t, a);
      clearTimeout(repos);                       // its clip is made ready once the finger settles, not for every floor it crosses
      repos = setTimeout(() => { if (ici.l === 'facade' && !('mvt' in corps.dataset)) Clips.devancer(`etage-${a.dataset.etage}`); }, 160);
    } else { phare.mode = a.closest('.zones') ? 'libre' : 'liste'; viser(t, a); }
    d.a = a;
  }
  function poserDoigt(e) {
    if (doigt && doigt.a) eteindre();            // a second finger: the visitor is zooming
    doigt = null;
    if (e.touches.length > 1 || !ici || ici.l !== 'facade' || 'mvt' in corps.dataset) return;
    const t = e.changedTouches[0], zoom = window.visualViewport && visualViewport.scale > 1.05;
    doigt = { id: t.identifier, x: t.clientX, y: t.clientY, t0: performance.now(), glisse: false, a: null };
    doigt.tenu = !zoom && !!etageSous(t);        // from the sky or the garden the page scrolls as usual
    suivre(t);
  }
  function glisserDoigt(e) {
    const d = doigt, t = d && [...e.changedTouches].find(x => x.identifier === d.id);
    if (!t) return;
    if ('mvt' in corps.dataset || ici.l !== 'facade') { doigt = null; return; }
    if (d.tenu && e.cancelable) e.preventDefault();
    if (!d.glisse && Math.hypot(t.clientX - d.x, t.clientY - d.y) < 10) return;     // a tap is never perfectly still
    d.glisse = true;
    suivre(t);
  }
  function leverDoigt(e) {
    const d = doigt;
    if (!d || ![...e.changedTouches].some(x => x.identifier === d.id)) return;
    doigt = null;
    const tape = e.type === 'touchend' && !d.glisse && performance.now() - d.t0 < 500;
    if (d.tenu && e.cancelable) e.preventDefault();          // the tap is handled here, no late click
    if (!d.a || 'mvt' in corps.dataset) return;
    if (tape && d.tenu) { location.replace(d.a.getAttribute('href')); return; }
    const t0 = phare.t0;
    setTimeout(() => { if (!doigt && !('mvt' in corps.dataset) && phare.t0 === t0) eteindre(); }, tape ? 1200 : 350);
  }
  for (const z of [scene, $('#etages')]) {
    z.addEventListener('touchstart', poserDoigt, { passive: true });
    z.addEventListener('touchmove', glisserDoigt, { passive: false });
    z.addEventListener('touchend', leverDoigt);
    z.addEventListener('touchcancel', leverDoigt);
    z.addEventListener('contextmenu', e => { if (doigt) e.preventDefault(); });     // a resting finger must not open the link menu
  }

  /* opening: night falls, the floors light up one after the other, which also shows they can be chosen */
  async function ouverture() {
    const moi = course, libre = () => !touche && moi === course;
    if (calme.matches || !await lumieres()) return;
    await pause(450);
    if (!libre()) return;
    facade.classList.add('soir');
    for (const n of [1, 2, 3, 4]) {
      if (!libre()) return;
      eclairer(`[data-etage="${n}"]`, true);
      await pause(260);
    }
    await pause(1100);
    for (const n of [1, 2, 3, 4]) {
      if (!libre()) return;
      eclairer(`[data-etage="${n}"]`, false);
      await pause(130);
    }
    if (libre()) eteindre();
    inviter(moi);
  }
  /* a phone has no pointer to wake the light: a floor glows by itself now and then, until a finger takes over */
  async function inviter(moi) {
    if (calme.matches || !matchMedia('(hover: none)').matches) return;
    const g = gestes;
    for (let n = 4; ; n = n > 1 ? n - 1 : 4) {
      await pause(2600);
      if (moi !== course || g !== gestes) return;
      if (document.hidden || facade.classList.contains('soir')) continue;
      allumer(n);
      const t0 = phare.t0;
      await pause(2600);
      if (moi !== course || g !== gestes) return;
      if (phare.t0 === t0) eteindre();
    }
  }

  /* ---------- narrow screens crop the rooms: drag, or let the view drift once from side to side ---------- */
  let pan = 0, prise = null, image0 = 0, manuel = 0;
  const marge = () => Math.max(0, (monde.offsetWidth - scene.clientWidth) / 2);
  const poser = x => { const m = marge(); pan = borner(x, -m, m); monde.style.setProperty('--pan', `${pan.toFixed(1)}px`); };
  const immobile = () => cancelAnimationFrame(image0);
  function recentrer() { immobile(); prise = null; if (pan) { monde.classList.add('doux'); poser(0); } }
  function promener(moi) {
    if (calme.matches || marge() < 12) return;
    const T = 15000;
    let t0 = 0;
    const pas = t => {
      if (moi !== course) return;
      t0 = t0 || t;
      const u = (t - t0) / T;
      if (u >= 1) return poser(0);
      const d = Math.min(1, u * 6, (1 - u) * 6);    // leaves and settles softly
      poser(-marge() * Math.sin(2 * Math.PI * u) * d * d * (3 - 2 * d));
      image0 = requestAnimationFrame(pas);
    };
    setTimeout(() => { if (moi === course && manuel !== moi) { monde.classList.remove('doux'); image0 = requestAnimationFrame(pas); } }, 900);
  }
  scene.addEventListener('pointerdown', e => {
    if (!ici || ici.l !== 'piece' || 'mvt' in corps.dataset || marge() < 4) return;
    immobile(); monde.classList.remove('doux');
    prise = { x: e.clientX, pan }; manuel = course;
    scene.setPointerCapture(e.pointerId);
  });
  scene.addEventListener('pointermove', e => { if (prise) poser(prise.pan + e.clientX - prise.x); });
  for (const t of ['pointerup', 'pointercancel']) scene.addEventListener(t, () => { prise = null; });
  addEventListener('resize', () => { if (pan) poser(pan); });

  /* ---------- start ---------- */
  aller(lire()).then(() => { if (ici.l === 'facade') ouverture(); });
})();
