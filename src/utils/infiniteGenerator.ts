import type { ReelCategory, ReelComment, ReelItem } from '../types/reel';

interface RealVideoPreset {
  id: string;
  category: ReelCategory;
  categoryLabel: string;
  titles: string[];
  captions: string[];
  soundBase: string;
  tags: string[];
  palette: [string, string, string];
}

const mkVid = (id: string) => ({
  videoUrl: `https://assets.mixkit.co/videos/${id}/${id}-720.mp4`,
  coverImage: `https://assets.mixkit.co/videos/${id}/${id}-thumb-360-0.jpg`,
});

const REAL_VIDEO_POOL: RealVideoPreset[] = [
  {
    id: '51501',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['منظر جوي للجبال والخضرة', 'هواء نظيف وجو يرد الروح', 'طبيعة ساحرة من السماء'],
    captions: [
      'يا سلام على الهدوء بعيد عن زحمة الشوارع 🌿✨ #طبيعة #سفر #اكسبلور',
      'لو معك تذكرة سفر مجانية، وين تروح؟ ✈️ #طبيعة #ريلز',
    ],
    soundBase: 'نسيم الجبال',
    tags: ['طبيعة', 'جبال', 'سفر', 'درون', 'خضرة'],
    palette: ['#10B981', '#38BDF8', '#09090B'],
  },
  {
    id: '1183',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['شروق الشمس فوق التلال', 'لقطة دافية لبداية اليوم', 'جمال السماء وقت الغروب'],
    captions: [
      'كل بداية يوم جديدة فيها فرصة أحلى 🌅🤍 #غروب #شروق #تفاؤل',
      'خذ نفس عميق وكمّل يومك بروقان ✨ #طبيعة #ريلز',
    ],
    soundBase: 'هدوء الغروب',
    tags: ['شمس', 'غروب', 'سماء', 'طبيعة', 'روقان'],
    palette: ['#F59E0B', '#FB7185', '#09090B'],
  },
  {
    id: '1186',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['ورود وردية مع النسيم', 'تفاصيل الربيع الهادئة', 'أجواء وردية ناعمة'],
    captions: [
      'الورد يغيّر مزاج اليوم كله 🌸💕 #ورد #ربيع #طبيعة',
      'أرسلها للشخص اللي يستاهل وردة اليوم 🌷 #ريلز #اكسبلور',
    ],
    soundBase: 'همس الربيع',
    tags: ['ورد', 'وردي', 'ربيع', 'طبيعة', 'هدوء'],
    palette: ['#F472B6', '#10B981', '#09090B'],
  },
  {
    id: '1191',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['سعف النخيل أمام الشمس', 'أجواء صيف وإجازة', 'لقطة دافئة للطبيعة'],
    captions: [
      'مزاج البحر والصيف ما يتعوض 🌴☀️ #صيف #سفر #إجازة',
      'عدّ الأيام للإجازة الجاية معي 😂 #نخيل #ريلز',
    ],
    soundBase: 'صيف الساحل',
    tags: ['نخيل', 'شمس', 'صيف', 'إجازة'],
    palette: ['#F59E0B', '#F97316', '#09090B'],
  },
  {
    id: '1280',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['تموجات الضوء تحت الماء', 'صفاء المياه الفيروزية', 'لحظة استرخاء تحت الشمس'],
    captions: [
      'تحس بانتعاش بس من النظر للمي الصافية 💧✨ #مسبح #صيف #انتعاش',
      'أفضل جو بالحر هذا مسبح بارد وبس 🏊 #اكسبلور',
    ],
    soundBase: 'تموجات الماء',
    tags: ['ماء', 'مسبح', 'صيف', 'بحر', 'هدوء'],
    palette: ['#06B6D4', '#38BDF8', '#09090B'],
  },
  {
    id: '1164',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['أمواج هادئة على السطح', 'صوت المي والسكينة', 'تأمل بسيط في البحر'],
    captions: [
      'البحر دايماً عنده حل لكل التوتر 🌊💙 #بحر #هدوء #ريلز',
      'استراحة قصيرة للعين والقلب ✨ #طبيعة #موج',
    ],
    soundBase: 'صوت الموج',
    tags: ['بحر', 'موج', 'هدوء', 'طبيعة'],
    palette: ['#0EA5E9', '#1D4ED8', '#09090B'],
  },
  {
    id: '1188',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['أغصان الشجر مع الهواء', 'لحظة هدوء في الحديقة', 'حركة الطبيعة الهادئة'],
    captions: [
      'أحياناً ما نحتاج أكثر من شجرة وظل وقهوة 🍃☕ #طبيعة #روقان',
    ],
    soundBase: 'حفيف الأوراق',
    tags: ['شجر', 'أوراق', 'هواء', 'طبيعة'],
    palette: ['#22C55E', '#A3E635', '#09090B'],
  },
  {
    id: '1181',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['أزهار صفراء وبيضاء', 'ألوان الطبيعة الصافية', 'صباح منعش بالورود'],
    captions: [
      'صباح الخير لكل الناس الرايقة اليوم 🌼🤍 #صباح #ورد #تفاؤل',
    ],
    soundBase: 'صباح الورد',
    tags: ['ورد', 'أزهار', 'صباح', 'طبيعة'],
    palette: ['#FACC15', '#22C55E', '#09090B'],
  },
  {
    id: '1173',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['شجرة مزهرة باللون الأصفر', 'جمال تفاصيل الشجر', 'لقطة ربيعية ناعمة'],
    captions: [
      'ألوان الطبيعة دايماً تفتح النفس 💛🌿 #ربيع #طبيعة #اكسبلور',
    ],
    soundBase: 'نسيم الربيع',
    tags: ['شجر', 'أصفر', 'ربيع', 'طبيعة'],
    palette: ['#EAB308', '#4ADE80', '#09090B'],
  },
  {
    id: '1168',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['ورود وردية تتمايل', 'منظر رقيق يريح العين', 'جمال الورد الطبيعي'],
    captions: [
      'من أكثر اللقطات راحة للعين اليوم 🌸✨ #ورد #جمال #ريلز',
    ],
    soundBase: 'إيقاع ناعم',
    tags: ['ورد', 'جمال', 'طبيعة'],
    palette: ['#EC4899', '#F472B6', '#09090B'],
  },
  {
    id: '1185',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['أوراق خضراء تحت السماء الزرقاء', 'تناسق الألوان الطبيعي', 'لحظة صفاء'],
    captions: [
      'ارفع راسك للسما أحياناً… المنظر يستاهل 🌤️🍃 #سماء #طبيعة',
    ],
    soundBase: 'صفاء الصباح',
    tags: ['سماء', 'أوراق', 'طبيعة'],
    palette: ['#38BDF8', '#22C55E', '#09090B'],
  },
  {
    id: '1202',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['انعكاس الشجر على البحيرة', 'هدوء الماء كالمرآة', 'منظر سينمائي للبحيرة'],
    captions: [
      'الانعكاس بالماء لوحة فنية حقيقية 🪞🌿 #بحيرة #طبيعة #تصوير',
    ],
    soundBase: 'سكون البحيرة',
    tags: ['بحيرة', 'شجر', 'انعكاس', 'طبيعة'],
    palette: ['#14B8A6', '#0EA5E9', '#09090B'],
  },
  {
    id: '1187',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['زهور بيضاء رقيقة بالهواء', 'براءة الألوان الفاتحة', 'روقان صباحي'],
    captions: [
      'كل شيء بسيط يصير أجمل بالهدوء 🤍🌼 #هدوء #ورد #ريلز',
    ],
    soundBase: 'همس الصباح',
    tags: ['ورد', 'أبيض', 'هدوء'],
    palette: ['#E2E8F0', '#22C55E', '#09090B'],
  },
  {
    id: '51505',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['لقطة طبيعة عمودية ساحرة', 'تفاصيل خلابة للطبيعة', 'جمال الأرض من زاوية ثانية'],
    captions: [
      'سبحان من أبدع هذا الجمال ✨🌍 #طبيعة #تصوير #اكسبلور',
    ],
    soundBase: 'الصوت الأصلي',
    tags: ['طبيعة', 'تصوير', 'سفر'],
    palette: ['#10B981', '#06B6D4', '#09090B'],
  },
  {
    id: '1165',
    category: 'satisfying',
    categoryLabel: 'طبيعة وبحر',
    titles: ['تفاصيل الطبيعة الصامتة', 'هدوء ما بعد الظهيرة', 'استراحة قصيرة'],
    captions: [
      'دقيقة هدوء وسط زحمة اليوم 🌿🤍 #هدوء #طبيعة #ريلز',
    ],
    soundBase: 'هدوء الطبيعة',
    tags: ['طبيعة', 'هدوء', 'استرخاء'],
    palette: ['#34D399', '#38BDF8', '#09090B'],
  },
  {
    id: '49058',
    category: 'comedy',
    categoryLabel: 'قطط وضحك',
    titles: ['بسة لطيفة ومزاجها عالي', 'قطة خطفت قلبي بنظرتها', 'أجمل لقطة قطط اليوم'],
    captions: [
      'لو كنت تقدر تحضن قطة الآن كان يومك صار أحلى 🐱❤️ #قطط #كيوت #اكسبلور',
      'منشن الشخص اللي يبتسم تلقائياً أول ما يشوف قطة 😂🐾 #قطط #ريلز',
    ],
    soundBase: 'الصوت الأصلي',
    tags: ['قطط', 'حيوانات', 'كيوت', 'ضحك'],
    palette: ['#F59E0B', '#F472B6', '#09090B'],
  },
  {
    id: '9949',
    category: 'comedy',
    categoryLabel: 'قطط وضحك',
    titles: ['نظرة قطة ما تعجبها الدنيا', 'حركات القطط الغريبة والمضحكة', 'مود القطة آخر الليل'],
    captions: [
      'نفس نظرتي لما أحد يسألني ليه ما نمت 💀🐱 #قطط #ضحك #ميمز',
      'القطط فعلاً تحكم البيت واحنا ضيوف عندهم 😂 #بسة #اكسبلور',
    ],
    soundBase: 'مياو · الصوت الأصلي',
    tags: ['قطط', 'ضحك', 'ميمز', 'كيوت'],
    palette: ['#FB7185', '#FACC15', '#09090B'],
  },
  {
    id: '236',
    category: 'challenge',
    categoryLabel: 'قهوة وأكل',
    titles: ['كوب قهوة يعدّل المزاج', 'طقوس تحضير القهوة الهادئة', 'أفضل لحظة بالصباح'],
    captions: [
      'القهوة مو مشروب… القهوة علاج للنفسية ☕❤️ #قهوة #صباح #كافيه',
      'كم كوب قهوة شربت اليوم بصراحة؟ 😅 #قهوة #ريلز',
    ],
    soundBase: 'صوت القهوة · ASMR',
    tags: ['قهوة', 'صباح', 'كافيه', 'مزاج'],
    palette: ['#D97706', '#FDE68A', '#09090B'],
  },
  {
    id: '4992',
    category: 'challenge',
    categoryLabel: 'قهوة وأكل',
    titles: ['روّق بالك بفنجان قهوة', 'لمسة باريستا متقنة', 'كافيه ومزاج عالي'],
    captions: [
      'يا سلام على رائحة القهوة الطازة أول الصبح ☕✨ #قهوة #باريستا',
    ],
    soundBase: 'إيقاع الكافيه',
    tags: ['قهوة', 'باريستا', 'كافيه'],
    palette: ['#B45309', '#F59E0B', '#09090B'],
  },
  {
    id: '10434',
    category: 'challenge',
    categoryLabel: 'قهوة وأكل',
    titles: ['أكلة سريعة ولذيذة جداً', 'جوع منتصف الليل يبدأ هنا', 'منظر أكل يخليك تبتسم'],
    captions: [
      'مستحيل تمر على هذا المقطع بدون ما تجوع 😭🍕 #أكل #مطعم #اكسبلور',
      'تعترف وش آخر وجبة طلبتها بالليل؟ 😂 #طبخ #أكل',
    ],
    soundBase: 'الصوت الأصلي',
    tags: ['أكل', 'طبخ', 'جوع', 'مطعم'],
    palette: ['#F97316', '#EF4444', '#09090B'],
  },
  {
    id: '43925',
    category: 'challenge',
    categoryLabel: 'قهوة وأكل',
    titles: ['تحضير طبق شهي باحتراف', 'ألوان وطعم يفتح النفس', 'لقطة أكل سينمائية'],
    captions: [
      'لو معك عشاء مفتوح الآن، شو بتختار؟ 🍔🔥 #أكل #وصفات #ريلز',
    ],
    soundBase: 'صوت المطبخ',
    tags: ['أكل', 'وصفات', 'شهي', 'طبخ'],
    palette: ['#EF4444', '#FACC15', '#09090B'],
  },
  {
    id: '18312',
    category: 'optical',
    categoryLabel: 'ليل ومطر',
    titles: ['زخات مطر ليلية هادئة', 'صوت المطر وأضواء الليل', 'أجواء شتاء ولا أروع'],
    captions: [
      'ما في أجمل من ليلة ماطرة وكوب شاي دافئ 🌧️☕ #مطر #شتاء #ليل',
      'اكتب اسم مدينتك، هل عندكم مطر اليوم؟ 🌦️ #اكسبلور',
    ],
    soundBase: 'قطرات المطر',
    tags: ['مطر', 'ليل', 'شتاء', 'هدوء'],
    palette: ['#38BDF8', '#6366F1', '#09090B'],
  },
  {
    id: '2846',
    category: 'optical',
    categoryLabel: 'ليل ومطر',
    titles: ['قطرات المطر المتتابعة', 'استراحة مطرية تريح البال', 'هدوء الشتاء الجميل'],
    captions: [
      'غمّض عينيك واسمع صوت المطر… راحة نفسية 💙🌧️ #مطر #هدوء #ريلز',
    ],
    soundBase: 'صوت الشتاء',
    tags: ['مطر', 'هدوء', 'شتاء'],
    palette: ['#0EA5E9', '#94A3B8', '#09090B'],
  },
  {
    id: '40746',
    category: 'optical',
    categoryLabel: 'ليل ومطر',
    titles: ['شوارع المدينة المضيئة ليلاً', 'حياة الليل وألوان الشارع', 'مشوار ليلي رايق'],
    captions: [
      'المدينة بالليل لها سحر مختلف تماماً 🌃✨ #مدينة #ليل #تصوير',
    ],
    soundBase: 'ليالي المدينة',
    tags: ['مدينة', 'ليل', 'أضواء', 'شارع'],
    palette: ['#6366F1', '#EC4899', '#09090B'],
  },
  {
    id: '41161',
    category: 'optical',
    categoryLabel: 'ليل ومطر',
    titles: ['أضواء ناطحات السحاب بالليل', 'إطلالة ساحرة على المدينة', 'أجواء سهر سينمائية'],
    captions: [
      'أحلى وقت لتصفية الذهن هو بعد منتصف الليل 🌌🏙️ #سهر #ليل #ريلز',
    ],
    soundBase: 'نبض الليل',
    tags: ['مدينة', 'ليل', 'سهر', 'أبراج'],
    palette: ['#8B5CF6', '#38BDF8', '#09090B'],
  },
  {
    id: '64',
    category: 'races',
    categoryLabel: 'سيارات وسرعة',
    titles: ['جولة سيارة على طريق مفتوح', 'متعة القيادة الحقيقية', 'الطريق وأغنيتك المفضلة'],
    captions: [
      'أحياناً الطريق الطويل هو أحلى مكان تفكّر فيه 🚗🌅 #سيارات #طريق #سفر',
    ],
    soundBase: 'طريق السفر',
    tags: ['سيارات', 'طريق', 'قيادة', 'سفر'],
    palette: ['#EF4444', '#F97316', '#09090B'],
  },
  {
    id: '74',
    category: 'races',
    categoryLabel: 'سيارات وسرعة',
    titles: ['سرعة وانطلاقة على الأسفلت', 'حماس القيادة والمغامرة', 'لقطة سيارات سينمائية'],
    captions: [
      'منشن صاحبك اللي يحب السفر بالسيارة 🏎️🔥 #سيارات #سرعة #اكسبلور',
    ],
    soundBase: 'سرعة الطريق',
    tags: ['سيارات', 'سرعة', 'مغامرة'],
    palette: ['#DC2626', '#F59E0B', '#09090B'],
  },
  {
    id: '52427',
    category: 'races',
    categoryLabel: 'سيارات وسرعة',
    titles: ['تفاصيل سيارة فخمة بالليل', 'أضواء السيارة في الظلام', 'فخامة الحركة بالليل'],
    captions: [
      'كم تقييمك لهذي اللقطة من ١٠؟ 🖤🚗 #سيارات #فخامة #ليل',
    ],
    soundBase: 'هدير المحرك',
    tags: ['سيارات', 'فخامة', 'ليل', 'سرعة'],
    palette: ['#F59E0B', '#EF4444', '#09090B'],
  },
  {
    id: '50438',
    category: 'games',
    categoryLabel: 'نيون وأجواء',
    titles: ['إضاءة نيون ساحرة ومبهرة', 'ألوان متدرجة في الظلام', 'جو سينمائي بالنيون'],
    captions: [
      'إضاءة النيون تعطي طاقة وإلهام رهيب 💜🔥 #نيون #تصوير #فن',
    ],
    soundBase: 'طاقة النيون',
    tags: ['نيون', 'أضواء', 'ألوان', 'تصوير'],
    palette: ['#EC4899', '#8B5CF6', '#09090B'],
  },
  {
    id: '34076',
    category: 'games',
    categoryLabel: 'نيون وأجواء',
    titles: ['لمسة نيون بألوان الليل', 'مؤثرات ضوء حديثة', 'لوحة ضوئية بالظلام'],
    captions: [
      'لو عندك غرفة جيمنج شو اللون اللي بتختاره؟ 🎮💜 #نيون #أضواء #ريلز',
    ],
    soundBase: 'نبض الضوء',
    tags: ['نيون', 'أضواء', 'جيمنج', 'ليل'],
    palette: ['#38BDF8', '#EC4899', '#09090B'],
  },
];

const CREATORS: { name: string; handle: string; color: string; verified?: boolean }[] = [
  { name: 'عدسة الحياة', handle: '@life.lens.ar', color: '#0EA5E9', verified: true },
  { name: 'موجة ريلز', handle: '@mawja.reels', color: '#FF2E5B', verified: true },
  { name: 'أجواء اليوم', handle: '@today.mood', color: '#F59E0B' },
  { name: 'لقطات حرة', handle: '@free.clips', color: '#10B981' },
  { name: 'سكون ومزاج', handle: '@sukun.ar', color: '#8B5CF6', verified: true },
  { name: 'كبسولة سعادة', handle: '@happy.reel', color: '#EC4899' },
  { name: 'رحلة لحظة', handle: '@moment.trip', color: '#F97316' },
  { name: 'ستوديو الشرق', handle: '@east.frames', color: '#14B8A6' },
];

const COMMENT_AUTHORS = [
  { author: 'يزن السالم', handle: '@yazan.s', color: '#38BDF8' },
  { author: 'شهد القحطاني', handle: '@shahad.q', color: '#F472B6' },
  { author: 'وليد الحربي', handle: '@waleed.h', color: '#10B981' },
  { author: 'مها العتيبي', handle: '@maha.o', color: '#F59E0B' },
  { author: 'فهد الشمري', handle: '@fahad.s', color: '#FF2E5B' },
  { author: 'تالا خليل', handle: '@tala.k', color: '#8B5CF6' },
  { author: 'راشد العلي', handle: '@rashed.a', color: '#0EA5E9' },
  { author: 'نوف الدوسري', handle: '@nouf.d', color: '#EC4899' },
];

const SAMPLE_COMMENTS = [
  'اللقطة خيالية ما شاء الله، استمر بهذا المحتوى 🔥',
  'أكثر ريلز رايق شفته اليوم ❤️',
  'التصوير والإضاءة كأنها من فيلم سينمائي 👏',
  'حفظته عندي بالمحفوظات برجعله دايماً ✨',
  'والله طلعلي بالوقت المناسب تماماً 🥹',
  'يعطيك العافية على هذا الذوق الرفيع',
];

const SAMPLE_REPLIES = [
  'الله يسعدك شكراً على الكلام الحلو ❤️',
  'فعلاً أتفق معك ١٠٠٪ ✨',
  'نورت التعليقات يا غالي 🙌',
  'نفس إحساسي تماماً 😂',
];

function hashStep(n: number): number {
  let x = (n + 1) * 2654435761;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519);
  x ^= x >>> 13;
  return Math.abs(x);
}

export function generateInfiniteReel(index: number): ReelItem {
  const h1 = hashStep(index * 13 + 7);
  const h2 = hashStep(index * 29 + 19);
  const h3 = hashStep(index * 47 + 3);

  const preset = REAL_VIDEO_POOL[(index * 7 + (h1 % 5)) % REAL_VIDEO_POOL.length];
  const creator = CREATORS[(index + (h3 % CREATORS.length)) % CREATORS.length];
  const title = preset.titles[h1 % preset.titles.length];
  const caption = preset.captions[h2 % preset.captions.length];
  const durationSec = 12 + (h3 % 8);
  const initialLikes = 14800 + (h1 % 210000);
  const initialShares = 1200 + (h2 % 34000);
  const a1 = COMMENT_AUTHORS[h3 % COMMENT_AUTHORS.length];
  const a2 = COMMENT_AUTHORS[(h3 + 3) % COMMENT_AUTHORS.length];
  const now = Date.now();

  const comments: ReelComment[] = [
    {
      id: `gc_${index + 1}_1`,
      author: a1.author,
      handle: a1.handle,
      avatarColor: a1.color,
      text: SAMPLE_COMMENTS[h1 % SAMPLE_COMMENTS.length],
      createdAt: now - ((h2 % 10) + 1) * 3600 * 1000,
      likes: 28 + (h3 % 640),
      ...(h1 % 2 === 0
        ? {
            replies: [
              {
                id: `gc_${index + 1}_1_r1`,
                author: creator.name,
                handle: creator.handle,
                avatarColor: creator.color,
                text: `${a1.handle} ${SAMPLE_REPLIES[h2 % SAMPLE_REPLIES.length]}`,
                createdAt: now - ((h2 % 10) + 1) * 1800 * 1000,
                likes: 9 + (h1 % 95),
              },
            ],
          }
        : {}),
    },
    {
      id: `gc_${index + 1}_2`,
      author: a2.author,
      handle: a2.handle,
      avatarColor: a2.color,
      text: SAMPLE_COMMENTS[(h1 + 2) % SAMPLE_COMMENTS.length],
      createdAt: now - ((h3 % 18) + 2) * 3600 * 1000,
      likes: 11 + (h2 % 210),
    },
  ];

  return {
    id: `gen_v_${String(index + 1).padStart(4, '0')}`,
    title,
    caption,
    creatorName: creator.name,
    creatorHandle: creator.handle,
    creatorAvatarColor: creator.color,
    verified: creator.verified,
    category: preset.category,
    categoryLabel: preset.categoryLabel,
    tags: [...preset.tags, 'ريلز', 'اكسبلور'],
    soundName: `${preset.soundBase} · ${creator.handle}`,
    durationSec,
    sceneType: 'video_url',
    palette: preset.palette,
    ...mkVid(preset.id),
    initialLikes,
    initialShares,
    seed: 2000 + index * 97 + (h1 % 53),
    comments,
    createdAt: now - index * 60000,
  };
}

export function generateInfiniteBatch(startIndex: number, count: number): {
  reels: ReelItem[];
  nextIndex: number;
} {
  const reels: ReelItem[] = [];
  for (let i = 0; i < count; i++) {
    reels.push(generateInfiniteReel(startIndex + i));
  }
  return { reels, nextIndex: startIndex + count };
}
