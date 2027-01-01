// إعدادات الموقع. غيّر ما بين علامتي التنصيص فقط ثم احفظ الملف.
window.RESIDENCE = {
  // اسم المشروع كما يظهر أعلى الصفحة
  nom: "Residence",

  // رقم واتساب بالصيغة الدولية، أرقام فقط، مثل: 213XXXXXXXXX
  // إذا بقي فارغًا فلن يظهر الزر.
  whatsapp: "",

  // معلومات كل طابق. الخانة الفارغة لا تظهر في الموقع.
  // surface = المساحة، prix = السعر، statut = التوفر. مثال: { surface: "120 m²", prix: "", statut: "Available" }
  etages: {
    1: { surface: "", prix: "", statut: "" },
    2: { surface: "", prix: "", statut: "" },
    3: { surface: "", prix: "", statut: "" },
    4: { surface: "", prix: "", statut: "" }
  }
};
