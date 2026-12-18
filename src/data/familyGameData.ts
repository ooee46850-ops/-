export type FamilyZoneId = 'reflex' | 'emoji_trivia' | 'memory_blitz' | 'math_rush';

export interface FamilyZoneDef {
  id: FamilyZoneId;
  title: string;
  subtitle: string;
  cost: number;
  accent: string;
  secondary: string;
  rounds: number;
  badge: string;
}

export const FAMILY_ZONES: FamilyZoneDef[] = [
  {
    id: 'reflex',
    title: 'تحدي السرعة',
    subtitle: 'المس المربع المختلف أسرع من الجميع واكسب نقاطاً إضافية.',
    cost: 0,
    accent: '#FF2E5B',
    secondary: '#FB7185',
    rounds: 5,
    badge: 'الجزء ١',
  },
  {
    id: 'emoji_trivia',
    title: 'فك شفرة الإيموجي',
    subtitle: 'خمّن المثل العربي أو الموقف الشهير من الإيموجي بأسرع وقت.',
    cost: 50,
    accent: '#FACC15',
    secondary: '#F59E0B',
    rounds: 5,
    badge: 'الجزء ٢',
  },
  {
    id: 'memory_blitz',
    title: 'ذاكرة البرق',
    subtitle: 'تذكّر الرموز التي تومض ثم حدّد مكان الرمز المطلوب فوراً.',
    cost: 100,
    accent: '#38BDF8',
    secondary: '#0EA5E9',
    rounds: 5,
    badge: 'الجزء ٣',
  },
  {
    id: 'math_rush',
    title: 'عاصفة الأرقام',
    subtitle: 'الجزء الأخير: تحديات حسابية سريعة بمضاعف سرعة مضاعف.',
    cost: 180,
    accent: '#10B981',
    secondary: '#34D399',
    rounds: 6,
    badge: 'الجزء ٤',
  },
];

export interface EmojiQuestion {
  clues: string;
  prompt: string;
  options: string[];
  answerIndex: number;
}

export const EMOJI_QUESTIONS: EmojiQuestion[] = [
  {
    clues: '🐱 + 🐭 = 🏃‍♂️💨',
    prompt: 'ما هو المسلسل الكرتوني؟',
    options: ['توم وجيري', 'الأسد الملك', 'سبونج بوب', 'كونان'],
    answerIndex: 0,
  },
  {
    clues: '⏳ = 🥇',
    prompt: 'ما هو المثل العربي الشهير؟',
    options: ['الوقت كالسيف', 'الصبر مفتاح الفرج', 'القناعة كنز', 'العلم نور'],
    answerIndex: 0,
  },
  {
    clues: '🍍 + 🏠 + 🌊',
    prompt: 'أين يعيش هذا الكرتون؟',
    options: ['بيكيني بوتوم', 'جزيرة الكنز', 'قرية السنافر', 'مدينة الألعاب'],
    answerIndex: 0,
  },
  {
    clues: '🌙 + 🏮 + 🕌',
    prompt: 'أي مناسبة تمثلها الرموز؟',
    options: ['رمضان', 'الصيف', 'المدرسة', 'السفر'],
    answerIndex: 0,
  },
  {
    clues: '🐦 + ✋ > 10 + 🌳',
    prompt: 'ما هو المثل الشعبي؟',
    options: ['عصفور باليد ولا عشرة على الشجرة', 'من جد وجد', 'الطيور على أشكالها تقع', 'لكل مجتهد نصيب'],
    answerIndex: 0,
  },
  {
    clues: '😴 + 📱 + 3:00 AM',
    prompt: 'ما هي هذه الحالة؟',
    options: ['آخر ريلز وأنام', 'مذاكرة ليلية', 'رحلة طيران', 'رياضة صباحية'],
    answerIndex: 0,
  },
  {
    clues: '☕ + 🌞 = 😊',
    prompt: 'ماذا تصف الرموز؟',
    options: ['قهوة الصباح', 'عشاء عائلي', 'مطر الشتاء', 'ليلة السفر'],
    answerIndex: 0,
  },
  {
    clues: '🧊 + 🏔️ + 🧗',
    prompt: 'ما هو المشهد؟',
    options: ['تسلق الجبال الجليدية', 'الغوص في البحر', 'سباق السيارات', 'اللعب بالرمل'],
    answerIndex: 0,
  },
  {
    clues: '👨‍👩‍👧‍👦 + 🍕 + 😂',
    prompt: 'أفضل سهرة عبارة عن؟',
    options: ['جمعة عائلية وضحك', 'امتحان مفاجئ', 'ازدحام السير', 'تنظيف الغرفة'],
    answerIndex: 0,
  },
  {
    clues: '🐜 + 🐘 = ⚖️',
    prompt: 'ما المقصود بالتشبيه؟',
    options: ['فرق بالحجم', 'أسرع سباق', 'طقس بارد', 'طعام لذيذ'],
    answerIndex: 0,
  },
  {
    clues: '🚗 + ⛽ + 🛣️',
    prompt: 'الاستعداد لماذا؟',
    options: ['رحلة طويلة بالسيارة', 'النوم المبكر', 'مشاهدة فيلم', 'طبخ الغداء'],
    answerIndex: 0,
  },
  {
    clues: '🎮 + 🎧 + 🔥',
    prompt: 'ما الذي يحصل الآن؟',
    options: ['جولة حماسية بالألعاب', 'قراءة كتاب', 'زراعة حديقة', 'درس رسم'],
    answerIndex: 0,
  },
];

export const MEMORY_SYMBOLS = ['🌟', '🔥', '💎', '🍉', '🚀', '🎯', '🦁', '❄️', '⚡', '🎈', '👑', '🍀'];

export interface FamilyRoundData {
  zoneId: FamilyZoneId;
  roundIndex: number;
  totalRounds: number;
  prompt: string;
  clues?: string;
  options: string[];
  correctIndex: number;
  /** For reflex zone */
  oddTileIndex?: number;
  baseHue?: number;
  lightDelta?: number;
  /** For memory zone */
  memoryGrid?: string[];
  memoryTargetSymbol?: string;
}

function seededNext(seed: number): [number, number] {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  s = (s * 16807) % 2147483647;
  return [s, (s - 1) / 2147483646];
}

function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let cur = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    let r = 0;
    [cur, r] = seededNext(cur);
    const j = Math.floor(r * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildFamilyRound(
  zoneId: FamilyZoneId,
  roundIndex: number,
  seed: number
): FamilyRoundData {
  const zone = FAMILY_ZONES.find((z) => z.id === zoneId) || FAMILY_ZONES[0];
  let s = Math.abs(seed + roundIndex * 7919) + 17;

  if (zoneId === 'reflex') {
    let r1 = 0;
    let r2 = 0;
    [s, r1] = seededNext(s);
    [s, r2] = seededNext(s);
    const oddTileIndex = Math.floor(r1 * 9);
    const baseHue = Math.floor(r2 * 360);
    const lightDelta = Math.max(11, 28 - roundIndex * 3);
    return {
      zoneId,
      roundIndex,
      totalRounds: zone.rounds,
      prompt: 'المس المربع المختلف بأسرع ما يمكن!',
      options: [],
      correctIndex: oddTileIndex,
      oddTileIndex,
      baseHue,
      lightDelta,
    };
  }

  if (zoneId === 'emoji_trivia') {
    const qIdx = Math.abs(seed + roundIndex * 3) % EMOJI_QUESTIONS.length;
    const base = EMOJI_QUESTIONS[qIdx];
    const correctText = base.options[base.answerIndex];
    const shuffled = shuffleWithSeed(base.options, s);
    return {
      zoneId,
      roundIndex,
      totalRounds: zone.rounds,
      prompt: base.prompt,
      clues: base.clues,
      options: shuffled,
      correctIndex: shuffled.indexOf(correctText),
    };
  }

  if (zoneId === 'memory_blitz') {
    const picked = shuffleWithSeed(MEMORY_SYMBOLS, s).slice(0, 6);
    let r = 0;
    [s, r] = seededNext(s);
    const targetIdx = Math.floor(r * picked.length);
    return {
      zoneId,
      roundIndex,
      totalRounds: zone.rounds,
      prompt: `أين كان الرمز ${picked[targetIdx]}؟`,
      options: picked,
      correctIndex: targetIdx,
      memoryGrid: picked,
      memoryTargetSymbol: picked[targetIdx],
    };
  }

  // math_rush
  let ra = 0;
  let rb = 0;
  let rop = 0;
  [s, ra] = seededNext(s);
  [s, rb] = seededNext(s);
  [s, rop] = seededNext(s);
  const op = rop < 0.4 ? '+' : rop < 0.72 ? '×' : '-';
  let a = 6 + Math.floor(ra * (14 + roundIndex * 4));
  let b = 3 + Math.floor(rb * (10 + roundIndex * 3));
  let ans = 0;
  if (op === '+') {
    ans = a + b;
  } else if (op === '-') {
    if (b > a) [a, b] = [b, a];
    ans = a - b;
  } else {
    a = 3 + Math.floor(ra * 9);
    b = 2 + Math.floor(rb * 9);
    ans = a * b;
  }
  const wrongs = new Set<number>();
  let offset = 1;
  while (wrongs.size < 3) {
    let rw = 0;
    [s, rw] = seededNext(s);
    const delta = (Math.floor(rw * 6) + 1) * (rw > 0.5 ? 1 : -1) + (offset > 6 ? offset : 0);
    const candidate = ans + delta;
    if (candidate !== ans && candidate >= 0) wrongs.add(candidate);
    offset++;
  }
  const rawOpts = [ans, ...Array.from(wrongs)].map(String);
  const shuffled = shuffleWithSeed(rawOpts, s + 13);
  return {
    zoneId,
    roundIndex,
    totalRounds: zone.rounds,
    prompt: 'ما هو الناتج الصحيح؟',
    clues: `${a} ${op} ${b} = ؟`,
    options: shuffled,
    correctIndex: shuffled.indexOf(String(ans)),
  };
}
