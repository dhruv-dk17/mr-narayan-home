// ─────────────────────────────────────────────────────────────
//  إعدادات الموقع
//  عدّل ما بين علامتي الاقتباس '' فقط، ثم احفظ الملف.
//  أي خانة تتركها فارغة لا تظهر في الموقع.
// ─────────────────────────────────────────────────────────────

export default {
  // اسم الإقامة كما يظهر في أعلى الموقع
  name: 'Residence',

  // زر التواصل: يظهر تلقائياً عند ملء واحدة من هذه الخانات
  contact: {
    whatsapp: '',  // رمز الدولة ثم الرقم، بلا + ولا أصفار في البداية
    phone: '',     // بالصيغة الدولية، مع + ورمز الدولة
    email: '',
  },

  // بيانات كل شقة: الطابق ثم الجهة (left يسار الواجهة، right يمينها)
  // area: المساحة بالمتر المربع (الرقم فقط)   price: السعر مع العملة
  // status: 'available' متاح، 'reserved' محجوز، 'sold' مباع
  apartments: {
    '4-left': { area: '', price: '', status: '' },  '4-right': { area: '', price: '', status: '' },
    '3-left': { area: '', price: '', status: '' },  '3-right': { area: '', price: '', status: '' },
    '2-left': { area: '', price: '', status: '' },  '2-right': { area: '', price: '', status: '' },
    '1-left': { area: '', price: '', status: '' },  '1-right': { area: '', price: '', status: '' },
  },

  // كل الكلمات الظاهرة في الموقع (يمكنك ترجمتها)
  text: {
    eyebrow: 'Four floors · Eight apartments',
    title: 'Choose a window.\nStep inside.',
    intro: 'Pick any apartment and the camera takes you in from the street.',
    apartment: (floor, side) => `Floor ${floor} · ${side === 'left' ? 'Left' : 'Right'} apartment`,
    rooms: { living: 'Living room', kitchen: 'Kitchen', bedroom: 'Bedroom' },
    hints: {
      living: 'An open living space with the kitchen beyond and a balcony on the street side.',
      kitchen: 'Island kitchen with the dining table beside the windows.',
      bedroom: 'A quiet bedroom with fitted wardrobes and its own balcony door.',
    },
    drag: 'Drag sideways to look around.',
    walkTo: room => `Walk to the ${room.toLowerCase()}`,
    back: 'Building',
    keyTitle: 'Apartments',
    left: 'Left', right: 'Right',
    facts: { area: 'Area', price: 'Price', status: 'Status' },
    states: { available: 'Available', reserved: 'Reserved', sold: 'Sold' },
    contact: 'Contact us',
    message: (floor, side) => floor
      ? `Hello, I would like information about the ${side} apartment on floor ${floor}.`
      : 'Hello, I would like information about the residence.',
  },
};
