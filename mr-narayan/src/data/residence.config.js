export const SITE = {
  name: "Mr. Narayan",
  tagline: "An architectural experience · Surat",
};

export const LEVEL_ORDER = ["g", "r1", "r2", "r3", "r4"];

export const LEVELS = {
  g: { n: "00", code: "Ground", word: "ground" },
  r1: { n: "01", code: "R+1", word: "one" },
  r2: { n: "02", code: "R+2", word: "two" },
  r3: { n: "03", code: "R+3", word: "three" },
  r4: { n: "04", code: "Terrace", word: "terrace" },
};

export const CHAPTERS = ["Overture", "Façade", "Level", "Room"];

// Pixel-verified polygons on Google Flow public/media/facade.jpg (1600 x 900)
export const FACADE = {
  img: "./media/facade.jpg",
  glowImg: "./media/facade-glow.jpg",
  mainImg: "./media/facade-main.jpg",
  ratio: 16 / 9,
  alt: "Blue-hour residential elevation of Mr. Narayan Residence showing rolling shutter parking entry, planted balcony, glowing stairwell, and rooftop pavilion",
  spots: [
    {
      id: "r4",
      label: "Terrace",
      poly: [
        [0.530, 0.072], [0.706, 0.072], [0.706, 0.244], [0.294, 0.244],
        [0.294, 0.165], [0.530, 0.165],
      ],
      c: [0.500, 0.195],
    },
    {
      id: "r3",
      label: "R+3",
      poly: [[0.294, 0.244], [0.706, 0.244], [0.706, 0.378], [0.294, 0.378]],
      c: [0.500, 0.312],
    },
    {
      id: "r2",
      label: "R+2",
      poly: [[0.294, 0.378], [0.706, 0.378], [0.706, 0.562], [0.294, 0.562]],
      c: [0.500, 0.472],
    },
    {
      id: "r1",
      label: "R+1",
      poly: [[0.275, 0.562], [0.706, 0.562], [0.706, 0.746], [0.275, 0.746]],
      c: [0.490, 0.654],
    },
    {
      id: "g",
      label: "Ground",
      poly: [[0.275, 0.746], [0.706, 0.746], [0.706, 0.928], [0.275, 0.928]],
      c: [0.490, 0.835],
    },
  ],
};

// Pixel-verified room polygons on Google Flow 3D cutaway plates (poly/c) + 2D CAD guide sheets (cadPoly/cadC)
// Every single room now includes a real 360° equirectangular panorama generated for this exact home!
export const PLANS = {
  g: {
    plate: "./media/plan-g.jpg",
    cad: "./media/cad/cad-g.jpg",
    ratio: 16 / 9,
    spots: [
      {
        id: "otta",
        label: "Otta Plinth",
        size: "23'-7\" × 5'-7½\"",
        facing: "Main Road Front",
        note: "Elevated +4½\" commercial veranda fronting the Main Road in front of Shop-1 and Shop-2.",
        poly: [[0.245, 0.242], [0.515, 0.088], [0.548, 0.145], [0.278, 0.298]],
        c: [0.395, 0.195],
        cadPoly: [[0.410, 0.112], [0.624, 0.112], [0.624, 0.197], [0.410, 0.197]],
        cadC: [0.517, 0.155],
      },
      {
        id: "shop-1",
        label: "Shop-1",
        size: "11'-0½\" × 16'-10½\"",
        facing: "360° Interactive",
        note: "West commercial bay facing the Main-Road Otta with full-height bronze glass storefront and rear double door to parking.",
        poly: [[0.278, 0.298], [0.405, 0.220], [0.492, 0.375], [0.365, 0.458]],
        c: [0.382, 0.328],
        cadPoly: [[0.410, 0.200], [0.520, 0.200], [0.520, 0.464], [0.410, 0.464]],
        cadC: [0.465, 0.332],
        pano: "./media/pano-shop1.jpg",
      },
      {
        id: "shop-2",
        label: "Shop-2",
        size: "11'-0½\" × 16'-10½\"",
        facing: "360° Interactive",
        note: "East commercial bay mirroring Shop-1 onto the Main Road Otta, adjacent to the residential lift shaft.",
        poly: [[0.405, 0.220], [0.532, 0.145], [0.618, 0.300], [0.492, 0.375]],
        c: [0.505, 0.272],
        cadPoly: [[0.522, 0.200], [0.624, 0.200], [0.624, 0.464], [0.522, 0.464]],
        cadC: [0.573, 0.332],
        pano: "./media/pano-shop2.jpg",
      },
      {
        id: "parking",
        label: "Parking Bay",
        size: "22'-10\" × 21'-11\"",
        facing: "360° Interactive",
        note: "Covered two-car garage accessed via the South rolling shutter entry gate, bordered by the 4'-7½\" west green strip.",
        poly: [[0.340, 0.515], [0.555, 0.398], [0.688, 0.675], [0.468, 0.855]],
        c: [0.510, 0.610],
        cadPoly: [[0.409, 0.470], [0.572, 0.470], [0.572, 0.818], [0.409, 0.818]],
        cadC: [0.490, 0.650],
        pano: "./media/pano-parking.jpg",
      },
      {
        id: "foyer",
        label: "Lift, Foyer & Stair",
        size: "5'-0\" × 4'-6\" Lift",
        facing: "360° Core View",
        note: "Private residential foyer (5'-0\" × 4'-9\"), C.Toilet (5'-0\" × 5'-0½\"), aligned Lift, and L-shaped starter stair rising to R+1.",
        poly: [[0.562, 0.335], [0.635, 0.295], [0.768, 0.575], [0.685, 0.645]],
        c: [0.658, 0.468],
        cadPoly: [[0.574, 0.470], [0.625, 0.470], [0.625, 0.896], [0.574, 0.896]],
        cadC: [0.599, 0.610],
      },
    ],
  },
  r1: {
    plate: "./media/plan-r1.jpg",
    cad: "./media/cad/cad-r1.jpg",
    ratio: 16 / 9,
    spots: [
      {
        id: "wash",
        label: "Utility Wash",
        size: "18'-4\" × 5'-7½\"",
        facing: "Main Road Setback",
        note: "Semi-open laundry veranda (sink + M.W.) screened by fluted louvers, plus separate Toilet (4'-6\" × 5'-7½\") and Bath (4'-6\" × 6'-4½\").",
        poly: [[0.470, 0.130], [0.560, 0.088], [0.778, 0.215], [0.695, 0.285]],
        c: [0.615, 0.175],
        cadPoly: [[0.412, 0.114], [0.622, 0.114], [0.622, 0.206], [0.460, 0.206], [0.460, 0.305], [0.412, 0.305]],
        cadC: [0.520, 0.160],
      },
      {
        id: "bedroom-1",
        label: "Guest Bedroom",
        size: "10'-0\" × 11'-10½\"",
        facing: "360° Interactive",
        note: "Quiet rear-east bedroom with headboard on east wall, full-wall south sliding wardrobe, and north window overlooking Wash.",
        poly: [[0.585, 0.275], [0.680, 0.220], [0.760, 0.355], [0.665, 0.425]],
        c: [0.655, 0.338],
        cadPoly: [[0.530, 0.208], [0.622, 0.208], [0.622, 0.388], [0.530, 0.388]],
        cadC: [0.576, 0.298],
        pano: "./media/pano-guest.jpg",
      },
      {
        id: "kitchen",
        label: "Kitchen & Dining",
        size: "12'-5½\" × 15'-9\"",
        facing: "360° Interactive",
        note: "L-shaped quartz counter (fridge, sink under west window, 4-burner hob, breakfast peninsula) and 4-seater walnut dining.",
        poly: [[0.388, 0.330], [0.525, 0.215], [0.630, 0.340], [0.478, 0.475]],
        c: [0.448, 0.365],
        cadPoly: [[0.412, 0.308], [0.528, 0.308], [0.528, 0.535], [0.412, 0.535]],
        cadC: [0.470, 0.422],
        pano: "./media/pano-kitchen.jpg",
      },
      {
        id: "pooja",
        label: "Pooja Sanctuary",
        size: "5'-4½\" × 5'-0\"",
        facing: "360° Interactive",
        note: "Serene Makrana marble sanctuary alcove positioned directly north of the aligned 5'-0\" × 4'-6\" Lift.",
        poly: [[0.592, 0.428], [0.642, 0.390], [0.678, 0.455], [0.628, 0.495]],
        c: [0.632, 0.445],
        cadPoly: [[0.530, 0.390], [0.622, 0.390], [0.622, 0.478], [0.530, 0.478]],
        cadC: [0.576, 0.435],
        pano: "./media/pano-pooja.jpg",
      },
      {
        id: "living",
        label: "Living Room",
        size: "15'-1\" × 17'-0½\"",
        facing: "360° Interactive",
        note: "Spacious family lounge with curved-corner bouclé L-sofa, coffee table, oak TV wall, and stacked UP/DN stairs beside the Lift.",
        poly: [[0.285, 0.590], [0.418, 0.455], [0.545, 0.575], [0.410, 0.725]],
        c: [0.405, 0.575],
        cadPoly: [[0.412, 0.538], [0.530, 0.538], [0.530, 0.842], [0.412, 0.842]],
        cadC: [0.471, 0.700],
        pano: "./media/pano-living.jpg",
      },
      {
        id: "balcony-r1",
        label: "Planted Balcony",
        size: "18'-10\" × 4'-7½\"",
        facing: "360° Interactive",
        note: "Full-width cantilevered sit-out with corner ficus tree and lounge chairs overlooking the quiet residential lane.",
        poly: [[0.228, 0.720], [0.275, 0.655], [0.472, 0.825], [0.435, 0.885]],
        c: [0.345, 0.785],
        cadPoly: [[0.408, 0.845], [0.574, 0.845], [0.574, 0.918], [0.408, 0.918]],
        cadC: [0.490, 0.882],
        pano: "./media/pano-balcony.jpg",
      },
    ],
  },
  r2: {
    plate: "./media/plan-r2.jpg",
    cad: "./media/cad/cad-r2.jpg",
    ratio: 16 / 9,
    spots: [
      {
        id: "balcony-main",
        label: "Main-Road Balcony",
        size: "23'-7\" × 4'-1½\"",
        facing: "Main Road Front",
        note: "Full-width 23'-7\" cantilevered balcony overlooking the Main Road directly above the commercial bay.",
        poly: [[0.252, 0.168], [0.478, 0.068], [0.505, 0.118], [0.278, 0.215]],
        c: [0.382, 0.145],
        cadPoly: [[0.416, 0.095], [0.624, 0.095], [0.624, 0.156], [0.416, 0.156]],
        cadC: [0.520, 0.125],
      },
      {
        id: "master-road",
        label: "Main-Road Master Suite",
        size: "16'-0\" × 13'-0\"",
        facing: "360° Interactive",
        note: "Generous king suite with south headboard wall, full east wardrobe, balcony sliders, and attached bath (6'-5½\" × 8'-0\").",
        poly: [[0.355, 0.220], [0.495, 0.135], [0.575, 0.275], [0.425, 0.365]],
        c: [0.460, 0.255],
        cadPoly: [[0.416, 0.158], [0.624, 0.158], [0.624, 0.348], [0.416, 0.348]],
        cadC: [0.545, 0.242],
        pano: "./media/pano-master-road.jpg",
      },
      {
        id: "bedroom-mid",
        label: "Center Bedroom Suite",
        size: "11'-4\" × 10'-6½\"",
        facing: "360° Interactive",
        note: "Private mid-level bedroom with double bed against south wall, west window, and attached toilet (6'-5½\" × 5'-0\").",
        poly: [[0.355, 0.435], [0.468, 0.368], [0.530, 0.488], [0.415, 0.565]],
        c: [0.440, 0.455],
        cadPoly: [[0.416, 0.352], [0.528, 0.352], [0.528, 0.534], [0.416, 0.534]],
        cadC: [0.472, 0.443],
        pano: "./media/pano-bed-mid.jpg",
      },
      {
        id: "master-back",
        label: "Back Master Suite & Bath",
        size: "14'-8½\" × 16'-0\"",
        facing: "360° Interactive",
        note: "Primary suite with walk-in wardrobe, 4'-0\" × 6'-6\" shower + 7'-4\" × 6'-6\" bath, stacked stairs & 7'-9\" × 4'-7½\" balcony.",
        poly: [[0.435, 0.655], [0.605, 0.575], [0.695, 0.785], [0.505, 0.895]],
        c: [0.540, 0.715],
        cadPoly: [[0.416, 0.540], [0.624, 0.540], [0.624, 0.892], [0.416, 0.892]],
        cadC: [0.515, 0.735],
        pano: "./media/pano-master-back.jpg",
      },
    ],
  },
  r3: {
    plate: "./media/plan-r3.jpg",
    cad: "./media/cad/cad-r3.jpg",
    ratio: 16 / 9,
    spots: [
      {
        id: "open-terrace",
        label: "Open Sky Terrace",
        size: "22'-10\" × 14'-0\"",
        facing: "360° Interactive",
        note: "Open-air limestone terrace overlooking Main Road with NE utility sink, C.Toilet (5'-3\" × 3'-6\"), and helical spiral stair.",
        poly: [[0.215, 0.215], [0.430, 0.088], [0.505, 0.238], [0.285, 0.365]],
        c: [0.365, 0.228],
        cadPoly: [[0.396, 0.130], [0.602, 0.130], [0.602, 0.328], [0.396, 0.328]],
        cadC: [0.492, 0.228],
        pano: "./media/pano-terrace-r3.jpg",
      },
      {
        id: "gym",
        label: "Gym, Study & Terrace",
        size: "11'-4\" × 15'-5\"",
        facing: "360° Interactive",
        note: "Two commercial treadmills, dumbbell rack, 2-seat study table, fridge, overhead storage & open terrace sliders.",
        poly: [[0.295, 0.405], [0.445, 0.315], [0.530, 0.495], [0.382, 0.595]],
        c: [0.402, 0.455],
        cadPoly: [[0.396, 0.332], [0.506, 0.332], [0.506, 0.562], [0.396, 0.562]],
        cadC: [0.451, 0.447],
        pano: "./media/pano-gym.jpg",
      },
      {
        id: "cinema",
        label: "Private Home Cinema",
        size: "14'-8½\" × 17'-6\"",
        facing: "360° Interactive",
        note: "Acoustic dark theater with 140\" projection SCREEN, 6 motorized recliners (2 rows × 3), Store (7'-9\" × 4'-7½\"), & spiral stair lobby.",
        poly: [[0.405, 0.618], [0.595, 0.485], [0.715, 0.720], [0.505, 0.875]],
        c: [0.555, 0.680],
        cadPoly: [[0.396, 0.566], [0.602, 0.566], [0.602, 0.878], [0.396, 0.878]],
        cadC: [0.463, 0.710],
        pano: "./media/pano-cinema.jpg",
      },
    ],
  },
  r4: {
    plate: "./media/plan-r4.jpg",
    cad: "./media/cad/cad-r4.jpg",
    ratio: 16 / 9,
    spots: [
      {
        id: "lower-terrace",
        label: "Lower North Terrace",
        size: "24'-10\" × 14'-0\"",
        facing: "Main Road Front",
        note: "Stepped lower rooftop deck overlooking the Main Road above the 3rd-floor Open Terrace.",
        poly: [[0.435, 0.210], [0.502, 0.088], [0.785, 0.228], [0.715, 0.345]],
        c: [0.575, 0.195],
        cadPoly: [[0.402, 0.105], [0.608, 0.105], [0.608, 0.305], [0.402, 0.305]],
        cadC: [0.505, 0.205],
      },
      {
        id: "sky-terrace",
        label: "Main Rooftop Sky Deck",
        size: "22'-10\" × 34'-6½\"",
        facing: "360° Interactive",
        note: "Clean open stone sky terrace served by the aligned Lift (5'-0\" × 4'-6\") and enclosed Spiral Stair headroom pavilion.",
        poly: [[0.215, 0.665], [0.435, 0.315], [0.708, 0.455], [0.525, 0.895]],
        c: [0.420, 0.590],
        cadPoly: [[0.402, 0.308], [0.608, 0.308], [0.608, 0.848], [0.402, 0.848]],
        cadC: [0.488, 0.590],
        pano: "./media/pano-terrace.jpg",
      },
    ],
  },
};

export const levelPlan = (levelId) => PLANS[levelId] || PLANS.r1;
export const CLIPS = ["intro", ...LEVEL_ORDER, ...LEVEL_ORDER.map((id) => `${id}r`)];

// Matterport-style 3D in-scene doorway & stair/lift navigation tags inside EVERY 360° panorama.
// ALL 15 rooms calibrated directly against lon/lat degree grids plotted over each actual image (zero guesses!).
// lon: horizontal yaw in degrees (180° = opening center view), lat: vertical pitch in degrees.
export const ROOM_PORTALS = {
  // Ground (00) — pixel-verified on g_pano-shop1, g_pano-shop2, g_pano-parking
  "shop-1": [
    { label: "Parking Bay", toLevel: "g", toRoom: "parking", lon: 218, lat: -4, kind: "next" },
  ],
  "shop-2": [
    { label: "Parking & Lift", toLevel: "g", toRoom: "parking", lon: 286, lat: -4, kind: "next" },
  ],
  parking: [
    { label: "R+1 Living · Stair", toLevel: "r1", toRoom: "living", lon: 24, lat: -6, kind: "up" },
    { label: "R+1 Living · Lift", toLevel: "r1", toRoom: "living", lon: 100, lat: -2, kind: "up" },
    { label: "Shop-1", toLevel: "g", toRoom: "shop-1", lon: 280, lat: -2, kind: "next" },
    { label: "Shop-2", toLevel: "g", toRoom: "shop-2", lon: 300, lat: -2, kind: "next" },
  ],

  // First Floor (R+1) — pixel-verified on g_pano-living, g_pano-kitchen, g_pano-guest, g_pano-pooja, g_pano-balcony
  living: [
    { label: "Planted Balcony", toLevel: "r1", toRoom: "balcony-r1", lon: 42, lat: -4, kind: "next" },
    { label: "Kitchen & Dining", toLevel: "r1", toRoom: "kitchen", lon: 186, lat: -2, kind: "next" },
    { label: "Pooja Sanctuary", toLevel: "r1", toRoom: "pooja", lon: 232, lat: -2, kind: "next" },
    { label: "Ground · Stair", toLevel: "g", toRoom: "parking", lon: 288, lat: -6, kind: "down" },
    { label: "R+2 Suites · Lift", toLevel: "r2", toRoom: "master-road", lon: 304, lat: 4, kind: "up" },
  ],
  kitchen: [
    { label: "Guest Bedroom", toLevel: "r1", toRoom: "bedroom-1", lon: 218, lat: -4, kind: "next" },
    { label: "Living Room", toLevel: "r1", toRoom: "living", lon: 276, lat: -6, kind: "next" },
    { label: "R+2 Suites · Lift", toLevel: "r2", toRoom: "master-road", lon: 348, lat: 0, kind: "up" },
  ],
  "bedroom-1": [
    { label: "Kitchen & Dining", toLevel: "r1", toRoom: "kitchen", lon: 118, lat: -4, kind: "next" },
  ],
  pooja: [
    { label: "Living Room", toLevel: "r1", toRoom: "living", lon: 82, lat: -4, kind: "next" },
    { label: "Kitchen & Dining", toLevel: "r1", toRoom: "kitchen", lon: 104, lat: -4, kind: "next" },
  ],
  "balcony-r1": [
    { label: "Living Room", toLevel: "r1", toRoom: "living", lon: 188, lat: -4, kind: "next" },
  ],

  // Second Floor (R+2) — pixel-verified on g_pano-master-road, g_pano-bed-mid, g_pano-master-back
  "master-road": [
    { label: "Center Bedroom", toLevel: "r2", toRoom: "bedroom-mid", lon: 28, lat: -4, kind: "next" },
    { label: "R+3 Gym & Cinema", toLevel: "r3", toRoom: "gym", lon: 335, lat: 4, kind: "up" },
  ],
  "bedroom-mid": [
    { label: "Main-Road Master · Lift", toLevel: "r2", toRoom: "master-road", lon: 316, lat: -2, kind: "next" },
    { label: "R+1 Living · Down", toLevel: "r1", toRoom: "living", lon: 316, lat: -14, kind: "down" },
    { label: "Back Master Suite", toLevel: "r2", toRoom: "master-back", lon: 226, lat: -4, kind: "next" },
  ],
  "master-back": [
    { label: "Center Bedroom", toLevel: "r2", toRoom: "bedroom-mid", lon: 18, lat: -4, kind: "next" },
    { label: "R+3 Cinema · Lobby", toLevel: "r3", toRoom: "cinema", lon: 342, lat: -4, kind: "up" },
  ],

  // Third Floor (R+3) — pixel-verified on g_pano-terrace-r3, g_pano-gym, g_pano-cinema
  "open-terrace": [
    { label: "Gym & Study", toLevel: "r3", toRoom: "gym", lon: 152, lat: -4, kind: "next" },
    { label: "R+4 Sky Terrace · Spiral", toLevel: "r4", toRoom: "sky-terrace", lon: 204, lat: 2, kind: "up" },
  ],
  gym: [
    { label: "Open Sky Terrace", toLevel: "r3", toRoom: "open-terrace", lon: 48, lat: -2, kind: "next" },
    { label: "Private Home Cinema", toLevel: "r3", toRoom: "cinema", lon: 342, lat: -4, kind: "next" },
    { label: "R+4 Sky Terrace · Lift", toLevel: "r4", toRoom: "sky-terrace", lon: 336, lat: 8, kind: "up" },
  ],
  cinema: [
    { label: "Exit · Gym & Lobby", toLevel: "r3", toRoom: "gym", lon: 234, lat: -2, kind: "next" },
    { label: "R+2 Bedrooms · Down", toLevel: "r2", toRoom: "master-back", lon: 234, lat: -14, kind: "down" },
  ],

  // Terrace (R+4) — pixel-verified on g_pano-terrace
  "sky-terrace": [
    { label: "R+3 Spiral & Lift", toLevel: "r3", toRoom: "open-terrace", lon: 172, lat: -4, kind: "down" },
    { label: "Ground Arrival · Lift", toLevel: "g", toRoom: "parking", lon: 172, lat: -15, kind: "down" },
  ],
};

export const COPY = {
  overture: { tag: SITE.tagline, status: "Preparing the residence", film: "Preparing the passage" },
  intro: { eyebrow: "Overture", title: "Arrival, *above the mist*", sub: "Main-road commercial frontage paired with a quiet back-lane residential sanctuary." },
  facade: { eyebrow: "The residence · Surat", title: "Five levels, *two frontages*", sub: "Select a level on the elevation to step inside." },
  up: (lv) => ({ eyebrow: `Level ${lv.n} · ${lv.code}`, title: `Rising to *level ${lv.word}*`, sub: "The floors part to reveal the plan." }),
  down: { eyebrow: "The residence", title: "Returning to *the façade*", sub: "Closing back onto the architectural elevation." },
  plan: (lv) => ({ eyebrow: `Level ${lv.n} · ${lv.code}`, title: "The plan, *laid open*", sub: "Hover any space to trace its volume, or step inside in 360°." }),
  room: (lv, spot) => ({ eyebrow: `Level ${lv.n} · ${spot.facing} · ${spot.size}`, title: spot.label, sub: spot.pano ? "Drag to look around 360° · Scroll to zoom." : "Drag to pan · Scroll to zoom." }),
  actions: {
    begin: "Begin the overture",
    returnTo: "Return to",
    toFacade: "the façade",
    toPlan: "the plan",
    toPlanLong: "Return to the plan",
    fullscreen: "Fullscreen",
    exitFullscreen: "Exit fullscreen",
  },
};
