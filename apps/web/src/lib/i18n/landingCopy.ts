import type { Locale } from './types';

export interface DemoQuote {
  id: string;
  timeRange: string;
  tStartSec: number;
  tEndSec: number;
  originalDe: string;
  errorHighlightDe: string;
  correctedDe: string;
  category: string;
  explanation: string;
}

export interface ExamModuleRow {
  module: string;
  partsAndDuration: string;
  taskSummary: string;
  assessedCriteria: string;
}

export interface AudienceTabContent {
  id: 'adults' | 'students' | 'parents' | 'b2b';
  label: string;
  heading: string;
  lead: string;
  points: { title: string; detail: string }[];
  ctaLabel?: string;
  ctaHref?: string;
}

export interface PricingTier {
  id: 'free' | 'premium' | 'b2b';
  name: string;
  price: string;
  cadence: string;
  summary: string;
  features: string[];
  ctaLabel: string;
  ctaHref: string;
  highlighted?: boolean;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

export type HeroPersona = 'teen' | 'parent' | 'migrant';

export interface HeroVariant {
  pillLabel: string;
  kicker: string;
  headline: string;
  subtitle: string;
  ctaPrimary: string;
  ctaSecondary: string;
  trustItems: string[];
}

export interface LandingCopy {
  personaSwitcherLabel: string;
  heroVariants: Record<HeroPersona, HeroVariant>;
  mobileAccordions: {
    formatsToggle: string;
    methodologyToggle: string;
    faqShowMore: string;
    faqShowLess: string;
  };
  hero: {
    kicker: string;
    headline: string;
    subtitle: string;
    ctaPrimary: string;
    ctaSecondary: string;
    trustItems: string[];
    previewLabel: string;
    previewState: string;
    previewQuoteDe: string;
    previewQuoteTag: string;
    previewFeedback: string;
    cefrLabel: string;
    cefrDisclaimer: string;
  };
  problem: {
    kicker: string;
    heading: string;
    lead: string;
    items: { num: string; title: string; detail: string }[];
  };
  demo: {
    kicker: string;
    heading: string;
    subtitle: string;
    sampleTitle: string;
    sampleMeta: string;
    playBtn: string;
    pauseBtn: string;
    playingStatus: string;
    pausedStatus: string;
    quotesHeading: string;
    quotesHint: string;
    originalLabel: string;
    correctedLabel: string;
    explanationLabel: string;
    cefrHeading: string;
    cefrNote: string;
    criteria: { label: string; score: number }[];
    quotes: DemoQuote[];
  };
  formats: {
    kicker: string;
    heading: string;
    subtitle: string;
    colModule: string;
    colDuration: string;
    colTasks: string;
    colCriteria: string;
    b1Tab: string;
    b2Tab: string;
    b1Rows: ExamModuleRow[];
    b2Rows: ExamModuleRow[];
  };
  methodology: {
    kicker: string;
    heading: string;
    lead: string;
    disclaimerTitle: string;
    disclaimerBody: string;
    pillars: { code: string; title: string; body: string }[];
  };
  audience: {
    kicker: string;
    heading: string;
    subtitle: string;
    tabs: AudienceTabContent[];
    b2bForm: {
      title: string;
      subtitle: string;
      nameLabel: string;
      namePlaceholder: string;
      orgLabel: string;
      orgPlaceholder: string;
      phoneLabel: string;
      phonePlaceholder: string;
      studentsLabel: string;
      studentsOptions: string[];
      submitBtn: string;
      errorRequired: string;
      errorPhone: string;
      successTitle: string;
      successBody: string;
      resetBtn: string;
    };
  };
  pricing: {
    kicker: string;
    heading: string;
    subtitle: string;
    paymentLabel: string;
    refundPolicyTitle: string;
    refundPolicyBody: string;
    tiers: PricingTier[];
  };
  faq: {
    kicker: string;
    heading: string;
    subtitle: string;
    items: FaqEntry[];
  };
  leadMagnet: {
    kicker: string;
    title: string;
    description: string;
    ctaLabel: string;
  };
  finalCta: {
    kicker: string;
    heading: string;
    ctaLabel: string;
    note: string;
  };
  stickyMobileCta: string;
}

export const LANDING_COPY: Record<Locale, LandingCopy> = {
  'uz-Latn': {
    personaSwitcherLabel: 'Kimga kerak?',
    heroVariants: {
      teen: {
        pillLabel: 'O‘quvchi (Sen)',
        kicker: 'Goethe / telc / CEFR A1–B2 formati · Jonli mashq',
        headline: 'Sprechen’dan qo‘rqasanmi? Imtihonchidan oldin AI bilan gaplashib ol.',
        subtitle:
          'Quruq qoidalar va lug‘at yodlash o‘tmishda qoldi. 10 ta nemis AI personasi bilan 24/7 jonli ovozda gaplashing, xatolaringizni flashcard’larda mustahkamlang va Goethe / telc / CEFR A1–B2 imtihoniga ishonch bilan tayyorlaning.',
        ctaPrimary: '15 daqiqada darajangni bilib ol',
        ctaSecondary: 'Qanday ishlashini ko‘r',
        trustItems: [
          'Bepul boshlash',
          '15 daqiqa',
          'Qo‘rquvsiz va hayajonsiz',
          'Taxminiy baho (rasmiy sertifikat emas)',
        ],
      },
      parent: {
        pillLabel: 'Ota-ona (Siz)',
        kicker: '16 yoshgacha ota-ona nazorati · Xavfsiz muhit',
        headline: 'Farzandingiz nemis tili imtihoniga rostdan ham tayyormi? Bugunoq tekshirib ko‘ring.',
        subtitle:
          'Repetitor uchun oylab sarflamasdan farzandingizning haqiqiy gapirish va yozish darajasini ko‘ring. 16 yoshgacha ota-ona roziligi majburiy, ovoz yozuvlari 30 kundan keyin avtomatik o‘chiriladi.',
        ctaPrimary: 'Farzandim darajasini tekshirish',
        ctaSecondary: 'Ota-onalar uchun shartlar',
        trustItems: [
          '<16 ota-ona roziligi',
          '30 kunda audio o‘chiriladi',
          'Payme · Click · Uzum',
          '7 kunlik pul qaytarish kafolati',
        ],
      },
      migrant: {
        pillLabel: 'Ish / Viza (Siz)',
        kicker: 'Germaniya viza va Ausbildung tayyorgarligi',
        headline: 'Elchixona yoki imtihon sanasi yaqin, Sprechen’ga esa vaqt yetmayaptimi?',
        subtitle:
          'Quruq qoidalar va vaqt yetishmasligi o‘tmishda qoldi. 10 ta nemis AI personasi bilan 24/7 telefondan jonli gaplashing, xatolaringizni flashcard’larda mustahkamlang va viza yoki Goethe / telc / CEFR A1–B2 imtihoniga tayyorlaning.',
        ctaPrimary: 'Bepul daraja testini boshlash',
        ctaSecondary: 'Jonli namunani ko‘rish',
        trustItems: [
          '24/7 tungi mashqlar',
          '15 daqiqa',
          'O‘zbek va rus tilida izoh',
          'Taxminiy baho (rasmiy imtihon emas)',
        ],
      },
    },
    mobileAccordions: {
      formatsToggle: 'B1 / B2 imtihon qismlari va daqiqalar',
      methodologyToggle: 'Qanday baholaymiz va 30 kunlik maxfiylik',
      faqShowMore: 'Yana 7 ta savolni ko‘rish',
      faqShowLess: 'Savollarni qisqartirish',
    },
    hero: {
      kicker: 'Goethe / telc / CEFR formati bo‘yicha tayyorgarlik',
      headline: 'Sprechen’dan qo‘rqasizmi? Imtihondan oldin AI bilan gaplashib oling',
      subtitle:
        'Imtihon formatida gapiring, AI 30 soniyada aniq izoh beradi: nimani xato qildingiz va qanday tuzatish kerak.',
      ctaPrimary: 'Bepul daraja testini boshlash',
      ctaSecondary: 'Namunani ko‘rish',
      trustItems: [
        'Bepul',
        '15 daqiqa',
        'Google yoki Telegram bilan 10 soniyada kirish',
        'Rasmiy imtihon emas, taxminiy baho',
      ],
      previewLabel: 'AI SPRECHEN TAHLILI · NAMUNA',
      previewState: 'B1 TEIL 2',
      previewQuoteDe:
        '„Ich habe gestern nach Samarkand gefahren, weil meine Familie wohnt dort.“',
      previewQuoteTag: '00:14 – 00:23 · Perfekt + weil',
      previewFeedback:
        '„fahren“ harakat fe’li Perfektda „bin gefahren“ bo‘ladi; „weil“dan keyin fe’l gap oxiriga o‘tadi: „dort wohnt“.',
      cefrLabel: 'Taxminiy CEFR shkalasi',
      cefrDisclaimer: 'Taxminiy baho — rasmiy imtihon natijasi emas.',
    },
    problem: {
      kicker: '01 · MUAMMO',
      heading: 'Sprechen’da nega hamma bir xil joyda to‘xtaydi?',
      lead: 'Test yechishga kelganda zo‘rsiz-u, og‘zaki imtihonda «Ähm...» dan nariga o‘tolmayapsizmi? Siz yolg‘iz emassiz — bunga uchta oddiy sabab bor:',
      items: [
        {
          num: '01',
          title: 'Darslik bilan gapirishni o‘rganib bo‘lmaydi',
          detail:
            'Uyda o‘zingiz bilan nemischa gaplashish g‘alati tuyuladi, repetitor esa har kuni kechqurun yoningizda o‘tirmaydi.',
        },
        {
          num: '02',
          title: 'Xatoni kimdir darhol aytmasa, o‘sha xato qolib ketadi',
          detail:
            'Gapirayotganda «habe gefahren» dedingizmi yoki «bin gefahren» — o‘zingiz sezmasligingiz tabiiy. Biz esa aynan o‘sha soniyani tutib beramiz.',
        },
        {
          num: '03',
          title: 'Imtihon xonasida taymer va jimjitlik bosimi',
          detail:
            'Hakam jiddiy qarab turganda oddiy so‘z ham esdan chiqadi. Oldindan 5–6 marta xotirjam mashq qilsangiz, qo‘rquv o‘z-o‘zidan ketadi.',
        },
      ],
    },
    demo: {
      kicker: '03 · INTERAKTIV NAMUNA',
      heading: 'Haqiqiy B1 Sprechen javobi qanday tahlil qilinadi?',
      subtitle:
        'Yozuvni tinglang va quyidagi uchta vaqt belgisini bosing — AI aynan qaysi jumlada xato borligini va to‘g‘ri shaklini ko‘rsatadi.',
      sampleTitle: 'B1 imtihon formati · Sprechen 2-qism (Mavzu: Sayohat)',
      sampleMeta: 'Davomiyligi: 02:10 · Taxminiy natija: B1.2 (74/100 ±4)',
      playBtn: 'Namunani eshitish',
      pauseBtn: 'To‘xtatish',
      playingStatus: 'Namuna ijro etilmoqda...',
      pausedStatus: 'Tinglash uchun bosing yoki jumlani tanlang',
      quotesHeading: 'Nutqdan 3 ta tahlil qilingan gap',
      quotesHint: 'Batafsil grammatik izohni ko‘rish uchun jumlani bosing',
      originalLabel: 'Aytilgan jumla (asl)',
      correctedLabel: 'To‘g‘ri nemischa shakl',
      explanationLabel: 'Nima uchun bunday? (O‘zbekcha izoh)',
      cefrHeading: 'CEFR «zina» shkalasi va mezonlar',
      cefrNote: 'Taxminiy baho — rasmiy Goethe / telc / CEFR natijasi emas.',
      criteria: [
        { label: 'Aufgabenerfüllung (Mavzuni ochish)', score: 78 },
        { label: 'Grammatik (Struktura va zamonlar)', score: 66 },
        { label: 'Wortschatz (Lug‘at boyligi)', score: 76 },
        { label: 'Aussprache & Flüssigkeit (Ravonlik)', score: 77 },
      ],
      quotes: [
        {
          id: 'q1',
          timeRange: '00:14 – 00:23',
          tStartSec: 14,
          tEndSec: 23,
          originalDe:
            'Ich habe gestern nach Samarkand gefahren, weil meine Familie wohnt dort.',
          errorHighlightDe: 'habe ... gefahren / wohnt dort',
          correctedDe:
            'Ich bin gestern nach Samarkand gefahren, weil meine Familie dort wohnt.',
          category: 'Grammatik · Perfekt & Nebensatz',
          explanation:
            '«fahren» harakat fe’li Perfekt zamonida «sein» bilan tuslanadi («bin gefahren»). «weil» bog‘lovchisidan keyin fe’l gap oxiriga o‘tadi («dort wohnt»).',
        },
        {
          id: 'q2',
          timeRange: '00:58 – 01:09',
          tStartSec: 58,
          tEndSec: 69,
          originalDe:
            'Wir haben viel Fotos gemacht und dann wir sind ins Restaurant gegangen.',
          errorHighlightDe: 'viel Fotos / dann wir sind',
          correctedDe:
            'Wir haben viele Fotos gemacht und dann sind wir ins Restaurant gegangen.',
          category: 'Grammatik · Inversion & Plural',
          explanation:
            'Sanaladigan ko‘plikdagi otlar oldidan «viele» ishlatiladi («viele Fotos»). «dann» gap boshida kelsa, kesim 2-o‘rinda qoladi: «dann sind wir».',
        },
        {
          id: 'q3',
          timeRange: '01:52 – 02:04',
          tStartSec: 112,
          tEndSec: 124,
          originalDe:
            'Diese Reise hat mir sehr gefallen, obwohl das Wetter war ein bisschen kalt.',
          errorHighlightDe: 'obwohl das Wetter war',
          correctedDe:
            'Diese Reise hat mir sehr gefallen, obwohl das Wetter ein bisschen kalt war.',
          category: 'Grammatik · Nebensatz (obwohl)',
          explanation:
            '«obwohl» ergash gap bog‘lovchisi hisoblanadi, shuning uchun «war» kesimi ergash gapning eng oxiriga o‘tishi shart.',
        },
      ],
    },
    formats: {
      kicker: '04 · IMTIHON FORMATLARI',
      heading: 'Goethe va telc B1 / B2 tuzilmasi bo‘yicha aniq mashqlar',
      subtitle:
        'Har bir modul haqiqiy imtihon qismlari va vaqt me’yorlariga moslashtirilgan.',
      colModule: 'Modul',
      colDuration: 'Qismlar va vaqt',
      colTasks: 'Topshiriq formati',
      colCriteria: 'Nima baholanadi',
      b1Tab: 'B1 daraja (Goethe / telc / CEFR)',
      b2Tab: 'B2 daraja (Goethe / telc / CEFR)',
      b1Rows: [
        {
          module: 'Sprechen',
          partsAndDuration: 'Goethe: 3 qism · 15 daq | telc: 3 qism · 15 daq (+20 daq tayyorgarlik)',
          taskSummary:
            'Goethe: Gemeinsam planen, taqdimot va savol-javob. telc: Kontaktaufnahme, mavzu bo‘yicha suhbat va rejalashtirish.',
          assessedCriteria: 'Muloqot, mavzuni ochish, grammatika, talaffuz va ravonlik.',
        },
        {
          module: 'Schreiben',
          partsAndDuration: 'Goethe: 3 qism · 60 daq | telc: 1 xat · 30 daq',
          taskSummary:
            'Goethe: norasmiy xat, forum fikri va rasmiy qisqa xabar. telc: 1 ta shaxsiy yoki yarim rasmiy xat (4 punkt).',
          assessedCriteria: 'Barcha punktlarni yoritish, bog‘liqlik, lug‘at va to‘g‘rilik.',
        },
        {
          module: 'Lesen',
          partsAndDuration: 'Goethe: 5 qism · 65 daq | telc: Lesen + Sprachbausteine · 90 daq',
          taskSummary:
            'Goethe: blog, maqola, e’lon, sharh va qoidalar. telc: 3 qism Lesen + 2 qism Sprachbausteine (grammatika/lug‘at).',
          assessedCriteria: 'Asosiy g‘oya va aniq tafsilotlarni tez topish.',
        },
        {
          module: 'Hören',
          partsAndDuration: 'Goethe: 4 qism · 40 daq | telc: 3 qism · ~30 daq',
          taskSummary:
            'Goethe: 1–2 marta tinglash (e’lon, ekskursiya, suhbat, munozara). telc: global, detal va qisqa e’lonlar.',
          assessedCriteria: 'Imtihon qoidasidagi qayta tinglash cheklovi bilan tushunish.',
        },
      ],
      b2Rows: [
        {
          module: 'Sprechen',
          partsAndDuration: 'Goethe: 2 qism · 15 daq | telc: 3 qism · 15 daq (+20 daq tayyorgarlik)',
          taskSummary:
            'Goethe: Vortrag va Diskussion. telc: Präsentation, Diskussion va Problemlösung.',
          assessedCriteria: 'Argumentatsiya, murakkab tuzilmalar, tabiiy ohang va reaksiya.',
        },
        {
          module: 'Schreiben',
          partsAndDuration: 'Goethe: 2 qism · 75 daq | telc: 1 xat · 30 daq',
          taskSummary:
            'Goethe: Forumsbeitrag (50 daq) va rasmiy xat (25 daq). telc: ariza, ma’lumot so‘rash yoki shikoyat xati.',
          assessedCriteria: 'Rasmiy uslub, mantiqiy o‘tishlar, B2 lug‘at va grammatik aniqlik.',
        },
        {
          module: 'Lesen',
          partsAndDuration: 'Goethe: 5 qism · 65 daq | telc: Lesen + Sprachbausteine · 90 daq',
          taskSummary:
            'Goethe: tahliliy matnlar va nuqtayi nazarlar. telc: 3 qism Lesen + 2 qism Sprachbausteine.',
          assessedCriteria: 'Bilvosita ma’no, muallif pozitsiyasi va murakkab matn tuzilmasi.',
        },
        {
          module: 'Hören',
          partsAndDuration: 'Goethe: 4 qism · 40 daq | telc: 3 qism · ~20 daq (Beruf: ~40 daq)',
          taskSummary:
            'Goethe: podkast, intervyu, ma’ruza va munozara. telc: global, detal va selektiv tushunish (Beruf formati uzoqroq).',
          assessedCriteria: 'Fikrlar farqini ajratish va tez nutqdan asosiy ma’lumotni olish.',
        },
      ],
    },
    methodology: {
      kicker: '05 · BAHOLASH VA MAXFIYLIK',
      heading: 'Shaffof baholash mezonlari va ma’lumotlaringiz xavfsizligi',
      lead: 'Biz natija va’da qilmaymiz — sizga imtihongacha kamchiliklarni ko‘rish va tuzatish uchun aniq vosita beramiz.',
      disclaimerTitle: 'MUHIM ESLATMA',
      disclaimerBody:
        'Taxminiy baho — rasmiy imtihon natijasi emas. doycha mustaqil tayyorgarlik platformasi bo‘lib, Goethe-Institut yoki telc GmbH bilan rasman bog‘liq emas.',
      pillars: [
        {
          code: '01 · CEFR MEZONLARI',
          title: 'To‘rtta asosiy mezon bo‘yicha tahlil',
          body: 'Har bir Sprechen va Schreiben javobi vazifani bajarish, matn bog‘liqligi, lug‘at boyligi va grammatik aniqlik bo‘yicha alohida baholanadi.',
        },
        {
          code: '02 · O‘QITUVCHI KALIBROVKASI',
          title: 'Nemis tili o‘qituvchilari bilan tekshirilgan shkalalar',
          body: 'AI baholash shkalasi real B1/B2 namunaviy javoblar asosida nemis tili o‘qituvchilari tomonidan kalibrovka qilinadi va ishonchlilik oralig‘i (±4 ball) bilan ko‘rsatiladi.',
        },
        {
          code: '03 · 30 KUNLIK AUDIO SAQLASH',
          title: 'Ovoz yozuvlari 30 kundan keyin avtomatik o‘chiriladi',
          body: 'Sizning nutqingiz faqat tahlil va qayta tinglash uchun vaqtincha saqlanadi. 30 kundan so‘ng audio fayllar avtomatik tarzda butunlay o‘chiriladi.',
        },
        {
          code: '04 · TO‘LIQ NAZORAT',
          title: 'Hisob va yozuvlarni istalgan payt o‘chirish huquqi',
          body: 'Foydalanuvchi istalgan vaqtda alohida audio yozuvni yoki butun hisobini barcha ma’lumotlari bilan birga bir tugma orqali o‘chirishi mumkin.',
        },
      ],
    },
    audience: {
      kicker: '06 · KIMLAR UCHUN',
      heading: 'Har bir maqsad uchun alohida yo‘l',
      subtitle: 'O‘zingizga mos bo‘limni tanlang — o‘quvchilar, talabalar hamda Germaniyada ish, viza yoki o‘qishga tayyorlanayotgan kattalar uchun aniq yo‘nalishlar.',
      tabs: [
        {
          id: 'adults',
          label: 'Kattalar (Ish / Viza / Oila)',
          heading: 'Germaniyada ish, Ausbildung yoki oila birlashuvi uchun B1/B2',
          lead: 'Ishdan keyin kuniga 20–30 daqiqa telefon orqali mashq qiling — alohida repetitor vaqtiga bog‘lanmasdan.',
          points: [
            {
              title: '24/7 og‘zaki mashq',
              detail: 'Kechqurun yoki dam olish kunlarida istalgan payt Sprechen mashqini boshlang.',
            },
            {
              title: 'Aniq o‘zbekcha va ruscha izohlar',
              detail: 'Murakkab grammatik atamalarsiz, aynan qayerda xato qilganingiz tushuntiriladi.',
            },
            {
              title: 'Haftalik o‘quv rejasi',
              detail: 'Zaif ko‘nikmalaringizga qarab keyingi 7 kunlik qisqa mashqlar tuzib beriladi.',
            },
          ],
          ctaLabel: 'Bepul daraja testini boshlash',
          ctaHref: '/auth?next=/placement',
        },
        {
          id: 'students',
          label: 'Maktab o‘quvchisi (B1/B2)',
          heading: 'Maktab va universitetga kirish imtihonlariga tizimli tayyorgarlik',
          lead: 'Imtihon hayajonini yengish uchun avval mashq rejimida, so‘ng to‘liq taymerli imtihon rejimida sinab ko‘ring.',
          points: [
            {
              title: 'Ikki rejim: Mashq va Imtihon',
              detail: 'Mashq rejimida yordamchi maslahatlar bor; Imtihon rejimida haqiqiy taymer ishlaydi.',
            },
            {
              title: 'O‘z-o‘zi bilan solishtirish',
              detail: 'Boshqalar bilan reyting emas — faqat o‘zingizning oldingi natijangizga nisbatan o‘sish ko‘rsatiladi.',
            },
            {
              title: 'Mobil tarmoqqa mos',
              detail: 'Oddiy Android telefon va 3G/4G internetda ham yengil ishlaydi.',
            },
          ],
          ctaLabel: 'Bepul daraja testini boshlash',
          ctaHref: '/auth?next=/placement',
        },
        {
          id: 'parents',
          label: 'Ota-onalar («Farzandim uchun»)',
          heading: 'Farzandingiz uchun xavfsiz, nazoratli va shaffof tayyorgarlik',
          lead: '16 yoshgacha bo‘lgan o‘quvchilar uchun maxsus maxfiylik qoidalari va ota-ona roziligi mexanizmi joriy etilgan.',
          points: [
            {
              title: '16 yoshgacha ota-ona roziligi',
              detail: 'Ro‘yxatdan o‘tishda yosh tekshiriladi va 16 yoshdan kichik o‘quvchilar uchun ota-ona tasdig‘i so‘raladi.',
            },
            {
              title: '30 kunda audio avtomatik o‘chiriladi',
              detail: 'Farzandingiz ovoz yozuvlari uchinchi shaxslarga berilmaydi va 30 kundan keyin tizimdan o‘chiriladi.',
            },
            {
              title: 'Tushunarli progress hisoboti',
              detail: 'Haftalik mashqlar soni va har bir ko‘nikma bo‘yicha aniq o‘zgarishlarni ko‘rib borasiz.',
            },
            {
              title: 'Shaffof narx va 7 kunlik qaytarish',
              detail: 'Yashirin to‘lovlar yo‘q. Payme, Click, Uzum orqali to‘lov va 7 kun ichida pulni qaytarish imkoniyati.',
            },
          ],
          ctaLabel: 'Tariflar va shartlarni ko‘rish',
          ctaHref: '#pricing',
        },
        {
          id: 'b2b',
          label: 'O‘qituvchi / Markaz (B2B)',
          heading: 'O‘quv markazlari va maktablar uchun guruh boshqaruvi',
          lead: 'Har bir o‘quvchining Sprechen va Schreiben ishlarini avtomatik dastlabki tekshiruvdan o‘tkazing, yakuniy bahoni esa o‘zingiz tasdiqlang.',
          points: [
            {
              title: 'Guruhlar va taklif kodlari',
              detail: 'Bir necha soniyada sinf yarating va o‘quvchilarni kod orqali ulang.',
            },
            {
              title: 'AI bahosini tahrirlash (Override)',
              detail: 'O‘qituvchi AI qo‘ygan taxminiy ballni ko‘rib chiqib, o‘z izohi bilan o‘zgartira oladi.',
            },
            {
              title: 'CSV hisobot va topshiriqlar',
              detail: 'Butun guruh natijalarini bitta jadvalda ko‘ring va CSV shaklida yuklab oling.',
            },
          ],
        },
      ],
      b2bForm: {
        title: 'Markaz yoki maktab uchun demo so‘rovi',
        subtitle: 'Ma’lumotlaringizni qoldiring — 1 ish kuni ichida bog‘lanib, o‘qituvchi panelini ko‘rsatib beramiz.',
        nameLabel: 'Ismingiz',
        namePlaceholder: 'Masalan, Dilshod Karimov',
        orgLabel: 'O‘quv markazi yoki maktab nomi',
        orgPlaceholder: 'Masalan, Deutsch Zentrum Toshkent',
        phoneLabel: 'Telefon raqamingiz',
        phonePlaceholder: '+998 90 123 45 67',
        studentsLabel: 'O‘quvchilar soni',
        studentsOptions: ['10 – 30 nafar', '31 – 100 nafar', '101 – 300 nafar', '300+ nafar'],
        submitBtn: 'Demo so‘rovini yuborish',
        errorRequired: 'Iltimos, barcha majburiy maydonlarni to‘ldiring.',
        errorPhone: 'Iltimos, to‘g‘ri telefon raqamini kiriting.',
        successTitle: 'So‘rovingiz qabul qilindi',
        successBody: 'Rahmat! Jamoamiz 1 ish kuni ichida siz ko‘rsatgan telefon raqami orqali bog‘lanadi.',
        resetBtn: 'Yangi so‘rov yuborish',
      },
    },
    pricing: {
      kicker: '07 · NARXLAR',
      heading: 'Oddiy va shaffof tariflar',
      subtitle: 'Avval bepul daraja testidan o‘ting — keyin kerak bo‘lsa Premium tarifini tanlang.',
      paymentLabel: 'Qabul qilinadigan to‘lov tizimlari:',
      refundPolicyTitle: '7 kunlik pulni qaytarish siyosati',
      refundPolicyBody:
        'Agar Premium tarifi sizga mos kelmasa, to‘lovdan keyin 7 kun ichida murojaat qiling — hech qanday murakkab shartlarsiz mablag‘ingizni to‘liq qaytarib beramiz.',
      tiers: [
        {
          id: 'free',
          name: 'Bepul',
          price: '0 UZS',
          cadence: 'doimiy bepul kirish',
          summary: 'Darajangizni bilish va platforma bilan tanishish uchun.',
          features: [
            '1 ta to‘liq daraja testi (Lesen + Hören + Sprechen)',
            '2 ta qisqa AI Sprechen mashqi',
            '1 ta Schreiben matn tekshiruvi',
            'Haftalik asosiy o‘quv rejasi',
          ],
          ctaLabel: 'Bepul boshlash',
          ctaHref: '/auth?next=/placement',
        },
        {
          id: 'premium',
          name: 'Premium',
          price: '119 000 UZS',
          cadence: 'oyiga · yillik to‘lovda 20% chegirma',
          summary: 'B1/B2 imtihoniga jiddiy tayyorlanayotgan mustaqil nomzodlar uchun.',
          features: [
            'Cheksiz AI Sprechen mashqlari (Haqiqiy imtihon va Yordamchi tartibi)',
            'Cheksiz Schreiben tekshiruvi va to‘g‘ri variant',
            'Barcha Lesen va Hören to‘liq sinov testlari',
            'Vaqt belgili nutq matni, audio qayta tinglash va shaxsiy reja',
          ],
          ctaLabel: 'Premium tanlash',
          ctaHref: '/auth?next=/pricing',
          highlighted: true,
        },
        {
          id: 'b2b',
          name: 'Maktab va markaz',
          price: 'Kelishilgan',
          cadence: 'o‘quvchi soniga qarab',
          summary: 'Til markazlari, maktablar va nemis tili o‘qituvchilari uchun.',
          features: [
            'O‘qituvchi boshqaruv paneli va guruh taklif kodlari',
            'Topshiriq berish va CSV hisobot eksporti',
            'AI bahosini ko‘rib chiqish va o‘qituvchi tasdig‘i (Override)',
            '16 yoshgacha o‘quvchilar uchun ota-ona roziligi nazorati',
          ],
          ctaLabel: 'Demo so‘rash',
          ctaHref: '#audience',
        },
      ],
    },
    faq: {
      kicker: '08 · KO‘P SO‘RALADIGAN SAVOLLAR',
      heading: 'Tez-tez beriladigan 12 ta savol',
      subtitle: 'Imtihon formati, AI aniqligi, mikrofon, maxfiylik va to‘lovlar haqida aniq javoblar.',
      items: [
        {
          id: 'faq-1',
          question: 'Bu rasmiy Goethe-Institut yoki telc imtihonimi?',
          answer:
            'Yo‘q. doycha — mustaqil tayyorgarlik platformasi. Biz Goethe va telc formatlari hamda CEFR mezonlari asosida mashq qildiramiz, ammo berilgan natija taxminiy baho hisoblanadi va rasmiy sertifikat o‘rnini bosmaydi.',
        },
        {
          id: 'faq-2',
          question: 'AI Sprechen bahosi qanchalik aniq?',
          answer:
            'AI sizning nutqingizni so‘zma-so‘z matnga aylantiradi va 4 ta CEFR mezoni bo‘yicha baholaydi. Shkalalar nemis tili o‘qituvchilari bilan kalibrovka qilingan va har doim ishonchlilik oralig‘i (masalan, ±4 ball) bilan ko‘rsatiladi.',
        },
        {
          id: 'faq-3',
          question: 'Ro‘yxatdan o‘tmasdan boshlash mumkinmi?',
          answer:
            'Ha. Bepul daraja testini va interaktiv namunani ro‘yxatdan o‘tmasdan ham sinab ko‘rishingiz mumkin. Natijalarni saqlash va haftalik rejani davom ettirish uchun Google yoki Telegram orqali kirish kifoya.',
        },
        {
          id: 'faq-4',
          question: 'Qaysi CEFR darajalari mavjud?',
          answer:
            'Platformada A1 dan C1 gacha bo‘lgan darajalar qo‘llab-quvvatlanadi. Asosiy chuqurlashtirilgan imtihon mashqlari eng ko‘p talab qilinadigan B1 va B2 formatlari uchun tuzilgan.',
        },
        {
          id: 'faq-5',
          question: '3G/4G mobil internet va oddiy Android telefonda ishlaydimi?',
          answer:
            'Ha. Platforma O‘zbekiston mobil tarmoqlari uchun yengil PWA shaklida ishlab chiqilgan. Aloqa qisqa uzilib qolsa, 30 soniyalik qayta ulanish rejimi ishlaydi va matnli muqobil javob ham mavjud.',
        },
        {
          id: 'faq-6',
          question: 'Telegram yoki Instagram ichidan kirganda mikrofon ishlamasa nima qilaman?',
          answer:
            'Telegram va Instagram ichki brauzerlari ba’zan mikrofonga ruxsat bermaydi. Yuqoridagi «⋯» menyusidan «Chrome’da ochish» yoki «Safari’da ochish» bandini tanlasangiz, mikrofon muammosiz ishlaydi.',
        },
        {
          id: 'faq-7',
          question: 'Ovoz yozuvlarim qancha vaqt saqlanadi?',
          answer:
            'Audio yozuvlar faqat sizga tahlil berish va qayta tinglash uchun saqlanadi hamda 30 kundan keyin avtomatik ravishda o‘chiriladi. Xohlasangiz, istalgan payt o‘zingiz ham o‘chirib tashlashingiz mumkin.',
        },
        {
          id: 'faq-8',
          question: '16 yoshdan kichik maktab o‘quvchilari foydalansa bo‘ladimi?',
          answer:
            'Ha, lekin ro‘yxatdan o‘tishda yosh tekshiriladi va 16 yoshgacha bo‘lgan o‘quvchilar uchun ota-ona yoki qonuniy vakil roziligi talab qilinadi.',
        },
        {
          id: 'faq-9',
          question: 'Faqat Sprechen bormi yoki Schreiben, Lesen, Hören ham bormi?',
          answer:
            'To‘rtta ko‘nikmaning barchasi mavjud: AI Sprechen (ovozli suhbat), AI Schreiben (baholash mezonlari va tuzatilgan matn), Lesen va Hören (imtihon qayta tinglash qoidalari bilan).',
        },
        {
          id: 'faq-10',
          question: 'To‘lovni qanday amalga oshirish mumkin?',
          answer:
            'O‘zbekiston bo‘ylab Payme, Click va Uzum to‘lov tizimlari orqali xavfsiz to‘lash mumkin. Oylik yoki chegirmali yillik rejalarni tanlash imkoniyati bor.',
        },
        {
          id: 'faq-11',
          question: 'Agar platforma yoqmasa, pulimni qaytarib olsam bo‘ladimi?',
          answer:
            'Ha. 7 kunlik pulni qaytarish siyosati amal qiladi: to‘lovdan keyin 7 kun ichida qo‘llab-quvvatlash xizmatiga yozsangiz, mablag‘ingiz to‘liq qaytariladi.',
        },
        {
          id: 'faq-12',
          question: 'O‘quv markazlari va o‘qituvchilar uchun qanday imkoniyatlar bor?',
          answer:
            'B2B o‘qituvchi panelida guruhlar ochish, taklif kodi ulashish, topshiriq berish, CSV hisobot yuklab olish va AI qo‘ygan bahoni o‘qituvchi tomonidan tasdiqlash yoki o‘zgartirish imkoniyati mavjud.',
        },
      ],
    },
    leadMagnet: {
      kicker: 'BEPUL QO‘LLANMA · TELEGRAM',
      title: 'B1 Sprechen tayyorgarlik cheklisti (PDF)',
      description:
        'Imtihonning 3 ta qismi bo‘yicha tayyor iboralar (Redemittel), vaqt taqsimoti va eng ko‘p uchraydigan 15 ta xato ro‘yxati — Telegram botimizda bepul oling.',
      ctaLabel: 'Telegramda PDF olish',
    },
    finalCta: {
      kicker: 'HOZIROQ BOSHLANG',
      heading: '15 daqiqada hozirgi nemis tili darajangizni bilib oling',
      ctaLabel: 'Bepul daraja testini boshlash',
      note: 'Google yoki Telegram orqali kirish · Taxminiy baho, rasmiy imtihon natijasi emas',
    },
    stickyMobileCta: 'Bepul daraja testini boshlash →',
  },

  ru: {
    personaSwitcherLabel: 'Для кого?',
    heroVariants: {
      teen: {
        pillLabel: 'Школьник (Ты)',
        kicker: 'Формат Goethe / telc / CEFR A1–B2 · Живая практика',
        headline: 'Боишься Sprechen? Потренируйся с ИИ до встречи с экзаменатором.',
        subtitle:
          'Сухая зубрёжка правил и слов в прошлом. Общайтесь голосом 24/7 с 10 немецкими ИИ-персонами, закрепляйте ошибки во флеш-карточках и уверенно готовьтесь к Goethe / telc / CEFR A1–B2.',
        ctaPrimary: 'Узнать свой уровень за 15 минут',
        ctaSecondary: 'Посмотреть пример',
        trustItems: [
          'Бесплатный старт',
          '15 минут',
          'Без стресса и строгих взглядов',
          'Ориентировочная оценка (не сертификат)',
        ],
      },
      parent: {
        pillLabel: 'Родитель (Вы)',
        kicker: 'Контроль для детей до 16 лет · Безопасная среда',
        headline: 'Ребёнок действительно готов к экзамену по немецкому? Проверьте сегодня.',
        subtitle:
          'Узнайте реальный уровень устной и письменной речи без месяцев ожидания. Для учеников до 16 лет обязательно согласие родителя, а аудиозаписи удаляются через 30 дней.',
        ctaPrimary: 'Проверить уровень ребёнка',
        ctaSecondary: 'Условия для родителей',
        trustItems: [
          'Согласие родителя <16',
          'Автоудаление аудио через 30 дней',
          'Payme · Click · Uzum',
          'Возврат средств 7 дней',
        ],
      },
      migrant: {
        pillLabel: 'Работа / Виза (Вы)',
        kicker: 'Подготовка к визе, работе и Ausbildung в Германии',
        headline: 'Дата экзамена или посольства близко, а времени на Sprechen не хватает?',
        subtitle:
          'Сухая зубрёжка и нехватка времени в прошлом. Практикуйте живую речь 24/7 с 10 немецкими ИИ-персонами со смартфона, закрепляйте ошибки в карточках и готовьтесь к визе и Goethe / telc / CEFR A1–B2.',
        ctaPrimary: 'Начать бесплатный тест уровня',
        ctaSecondary: 'Смотреть живой пример',
        trustItems: [
          'Тренировки 24/7',
          '15 минут',
          'Разбор на русском и узбекском',
          'Ориентировочная оценка (не официальный экзамен)',
        ],
      },
    },
    mobileAccordions: {
      formatsToggle: 'Части экзамена B1 / B2 и время',
      methodologyToggle: 'Как мы оцениваем и удаление аудио за 30 дней',
      faqShowMore: 'Показать ещё 7 вопросов',
      faqShowLess: 'Свернуть вопросы',
    },
    hero: {
      kicker: 'Подготовка в формате Goethe / telc / CEFR',
      headline: 'Боитесь Sprechen? Потренируйтесь с ИИ до экзамена',
      subtitle:
        'Говорите в формате экзамена — ИИ за 30 секунд даст точный разбор: где ошибка и как сказать правильно.',
      ctaPrimary: 'Начать бесплатный тест уровня',
      ctaSecondary: 'Смотреть пример',
      trustItems: [
        'Бесплатно',
        '15 минут',
        'Вход за 10 секунд через Google или Telegram',
        'Ориентировочная оценка, не официальный экзамен',
      ],
      previewLabel: 'ИИ-РАЗБОР SPRECHEN · ПРИМЕР',
      previewState: 'B1 TEIL 2',
      previewQuoteDe:
        '„Ich habe gestern nach Samarkand gefahren, weil meine Familie wohnt dort.“',
      previewQuoteTag: '00:14 – 00:23 · Perfekt + weil',
      previewFeedback:
        'Глагол движения «fahren» образует Perfekt с «sein» («bin gefahren»); после «weil» глагол уходит в конец: «dort wohnt».',
      cefrLabel: 'Ориентировочная шкала CEFR',
      cefrDisclaimer: 'Ориентировочная оценка — не является официальным результатом экзамена.',
    },
    problem: {
      kicker: '01 · ПРОБЛЕМА',
      heading: 'Почему на Sprechen все спотыкаются в одном месте?',
      lead: 'В тестах вы решаете всё уверенно, но вслух получается «Ähm...»? Вы не одни — обычно мешают три простые вещи:',
      items: [
        {
          num: '01',
          title: 'По учебнику нельзя научиться спонтанно говорить',
          detail:
            'Разговаривать с самим собой дома неловко, а репетитор не сидит рядом в десять вечера, когда у вас есть 15 минут.',
        },
        {
          num: '02',
          title: 'Без мгновенного разбора ошибка закрепляется',
          detail:
            'В потоке речи легко не заметить, что сказали «habe gefahren» вместо «bin gefahren». Мы показываем точную секунду и правило.',
        },
        {
          num: '03',
          title: 'Таймер и тишина в аудитории сбивают с толку',
          detail:
            'Под строгим взглядом экзаменатора забываются даже базовые слова. Пара спокойных тренировок заранее снимают этот ступор.',
        },
      ],
    },
    demo: {
      kicker: '03 · ИНТЕРАКТИВНЫЙ ПРИМЕР',
      heading: 'Как выглядит разбор реального ответа B1 Sprechen?',
      subtitle:
        'Включите запись и нажмите на любую из трёх цитат с таймкодами — ИИ покажет точную ошибку, корректный вариант и объяснение правила.',
      sampleTitle: 'Формат экзамена B1 · Sprechen, часть 2 (Тема: Путешествие)',
      sampleMeta: 'Длительность: 02:10 · Ориентировочно: B1.2 (74/100 ±4)',
      playBtn: 'Прослушать пример',
      pauseBtn: 'Пауза',
      playingStatus: 'Воспроизведение примера...',
      pausedStatus: 'Нажмите «Прослушать» или выберите фразу ниже',
      quotesHeading: '3 разобранные фразы из речи',
      quotesHint: 'Нажмите на цитату, чтобы увидеть исправление и правило',
      originalLabel: 'Оригинальная фраза',
      correctedLabel: 'Правильный вариант на немецком',
      explanationLabel: 'Объяснение правила',
      cefrHeading: 'Шкала CEFR и критерии оценки',
      cefrNote: 'Ориентировочная оценка — не является официальным результатом Goethe / telc / CEFR.',
      criteria: [
        { label: 'Aufgabenerfüllung (Выполнение задания)', score: 78 },
        { label: 'Grammatik (Грамматика и порядок слов)', score: 66 },
        { label: 'Wortschatz (Словарный запас)', score: 76 },
        { label: 'Aussprache & Flüssigkeit (Беглость)', score: 77 },
      ],
      quotes: [
        {
          id: 'q1',
          timeRange: '00:14 – 00:23',
          tStartSec: 14,
          tEndSec: 23,
          originalDe:
            'Ich habe gestern nach Samarkand gefahren, weil meine Familie wohnt dort.',
          errorHighlightDe: 'habe ... gefahren / wohnt dort',
          correctedDe:
            'Ich bin gestern nach Samarkand gefahren, weil meine Familie dort wohnt.',
          category: 'Grammatik · Perfekt & Nebensatz',
          explanation:
            'Глагол движения «fahren» образует Perfekt с «sein» («bin gefahren»). После союза «weil» спрягаемый глагол ставится в конец придаточного («dort wohnt»).',
        },
        {
          id: 'q2',
          timeRange: '00:58 – 01:09',
          tStartSec: 58,
          tEndSec: 69,
          originalDe:
            'Wir haben viel Fotos gemacht und dann wir sind ins Restaurant gegangen.',
          errorHighlightDe: 'viel Fotos / dann wir sind',
          correctedDe:
            'Wir haben viele Fotos gemacht und dann sind wir ins Restaurant gegangen.',
          category: 'Grammatik · Инверсия и мн. число',
          explanation:
            'С исчисляемыми существительными во множественном числе используется «viele» («viele Fotos»). Если фраза начинается с «dann», глагол остаётся на втором месте: «dann sind wir».',
        },
        {
          id: 'q3',
          timeRange: '01:52 – 02:04',
          tStartSec: 112,
          tEndSec: 124,
          originalDe:
            'Diese Reise hat mir sehr gefallen, obwohl das Wetter war ein bisschen kalt.',
          errorHighlightDe: 'obwohl das Wetter war',
          correctedDe:
            'Diese Reise hat mir sehr gefallen, obwohl das Wetter ein bisschen kalt war.',
          category: 'Grammatik · Придаточное с obwohl',
          explanation:
            'После подчинительного союза «obwohl» глагол «war» обязательно уходит в самый конец придаточного предложения.',
        },
      ],
    },
    formats: {
      kicker: '04 · ФОРМАТЫ ЭКЗАМЕНОВ',
      heading: 'Структура заданий по стандартам Goethe и telc B1 / B2',
      subtitle:
        'Каждый модуль повторяет реальное количество частей, тайминг и экзаменационные ограничения.',
      colModule: 'Модуль',
      colDuration: 'Части и время',
      colTasks: 'Формат заданий',
      colCriteria: 'Что оценивается',
      b1Tab: 'Уровень B1 (Goethe / telc / CEFR)',
      b2Tab: 'Уровень B2 (Goethe / telc / CEFR)',
      b1Rows: [
        {
          module: 'Sprechen',
          partsAndDuration: 'Goethe: 3 части · 15 мин | telc: 3 части · 15 мин (+20 мин подготовка)',
          taskSummary:
            'Goethe: совместное планирование, презентация и вопросы. telc: знакомство, обсуждение темы и планирование.',
          assessedCriteria: 'Интеракция, раскрытие темы, грамматика, произношение и беглость.',
        },
        {
          module: 'Schreiben',
          partsAndDuration: 'Goethe: 3 части · 60 мин | telc: 1 письмо · 30 мин',
          taskSummary:
            'Goethe: личное письмо, форум и официальное сообщение. telc: 1 личное или полуофициальное письмо (4 пункта).',
          assessedCriteria: 'Полнота раскрытия пунктов, связность, лексика и точность.',
        },
        {
          module: 'Lesen',
          partsAndDuration: 'Goethe: 5 частей · 65 мин | telc: Lesen + Sprachbausteine · 90 мин',
          taskSummary:
            'Goethe: блог, статьи, объявления, мнения и правила. telc: 3 части Lesen + 2 части Sprachbausteine.',
          assessedCriteria: 'Понимание главной идеи и точных деталей за ограниченное время.',
        },
        {
          module: 'Hören',
          partsAndDuration: 'Goethe: 4 части · 40 мин | telc: 3 части · ~30 мин',
          taskSummary:
            'Goethe: 1–2 прослушивания (объявления, экскурсия, диалог, дискуссия). telc: глобальное, детальное и селективное.',
          assessedCriteria: 'Восприятие на слух с соблюдением лимита повторов.',
        },
      ],
      b2Rows: [
        {
          module: 'Sprechen',
          partsAndDuration: 'Goethe: 2 части · 15 мин | telc: 3 части · 15 мин (+20 мин подготовка)',
          taskSummary:
            'Goethe: доклад (Vortrag) и дискуссия. telc: презентация, дискуссия и решение проблемы.',
          assessedCriteria: 'Аргументация, сложные конструкции, регистр и реакция на партнёра.',
        },
        {
          module: 'Schreiben',
          partsAndDuration: 'Goethe: 2 части · 75 мин | telc: 1 письмо · 30 мин',
          taskSummary:
            'Goethe: пост на форуме (50 мин) и официальное письмо (25 мин). telc: запрос информации или жалоба.',
          assessedCriteria: 'Стиль, логические связки, лексика B2 и грамматическая точность.',
        },
        {
          module: 'Lesen',
          partsAndDuration: 'Goethe: 5 частей · 65 мин | telc: Lesen + Sprachbausteine · 90 мин',
          taskSummary:
            'Goethe: аналитические тексты и точки зрения. telc: 3 части Lesen + 2 части Sprachbausteine.',
          assessedCriteria: 'Понимание подтекста, позиции автора и сложных структур.',
        },
        {
          module: 'Hören',
          partsAndDuration: 'Goethe: 4 части · 40 мин | telc: 3 части · ~20 мин (Beruf: ~40 мин)',
          taskSummary:
            'Goethe: подкаст, интервью, лекция и дискуссия. telc: глобальное, детальное и селективное понимание (Beruf длиннее).',
          assessedCriteria: 'Различение мнений и извлечение деталей из быстрой речи.',
        },
      ],
    },
    methodology: {
      kicker: '05 · МЕТОДИКА И ПРИВАТНОСТЬ',
      heading: 'Честная оценка по CEFR и защита ваших записей',
      lead: 'Мы не обещаем «сдачу со 100% вероятностью» — мы даём точный инструмент, чтобы увидеть слабые места до экзамена.',
      disclaimerTitle: 'ВАЖНОЕ УТОЧНЕНИЕ',
      disclaimerBody:
        'Ориентировочная оценка — не является официальным результатом экзамена. doycha — независимая платформа подготовки и не аффилирована с Goethe-Institut или telc GmbH.',
      pillars: [
        {
          code: '01 · КРИТЕРИИ CEFR',
          title: 'Разбор по четырём экзаменационным критериям',
          body: 'Каждый ответ Sprechen и Schreiben оценивается по выполнению задания, связности, словарному запасу и грамматической точности.',
        },
        {
          code: '02 · КАЛИБРОВКА С ПРЕПОДАВАТЕЛЯМИ',
          title: 'Шкалы сверены с преподавателями немецкого',
          body: 'Оценка калибруется на реальных образцах B1/B2 с участием преподавателей и всегда показывается с доверительным интервалом (±4 балла).',
        },
        {
          code: '03 · ХРАНЕНИЕ АУДИО 30 ДНЕЙ',
          title: 'Автоматическое удаление аудио через 30 дней',
          body: 'Аудиозаписи хранятся временно — только для анализа и повторного прослушивания, а затем автоматически удаляются через 30 дней.',
        },
        {
          code: '04 · ПОЛНЫЙ КОНТРОЛЬ',
          title: 'Удаление аккаунта и записей в любой момент',
          body: 'Вы можете в любой момент удалить отдельную аудиозапись или полностью удалить аккаунт вместе со всеми данными.',
        },
      ],
    },
    audience: {
      kicker: '06 · ДЛЯ КОГО',
      heading: 'Отдельный сценарий для каждой задачи',
      subtitle: 'Выберите свой профиль — отдельные сценарии для школьников, студентов и взрослых, готовящихся к работе, визе или учёбе в Германии.',
      tabs: [
        {
          id: 'adults',
          label: 'Взрослые (Работа / Виза / Семья)',
          heading: 'B1/B2 для работы в Германии, Ausbildung и воссоединения семьи',
          lead: 'Занимайтесь 20–30 минут в день со смартфона в удобное время — без привязки к расписанию репетитора.',
          points: [
            {
              title: 'Устная практика 24/7',
              detail: 'Запускайте тренировку Sprechen вечером после работы или в выходные.',
            },
            {
              title: 'Понятные разборы на русском и узбекском',
              detail: 'Без перегруженной терминологии — сразу видно, что исправить.',
            },
            {
              title: 'Еженедельный план подготовки',
              detail: 'Система подбирает короткие задания под ваши слабые навыки.',
            },
          ],
          ctaLabel: 'Начать бесплатный тест уровня',
          ctaHref: '/auth?next=/placement',
        },
        {
          id: 'students',
          label: 'Школьники (B1/B2)',
          heading: 'Системная подготовка к школьным и международным экзаменам',
          lead: 'Сначала тренируйтесь в спокойном режиме с подсказками, затем переходите к экзаменационному режиму с таймером.',
          points: [
            {
              title: 'Два режима: Практика и Экзамен',
              detail: 'Режим практики помогает набрать уверенность, режим экзамена тренирует тайминг.',
            },
            {
              title: 'Сравнение только с самим собой',
              detail: 'Никаких стрессовых рейтингов — виден только ваш личный прогресс.',
            },
            {
              title: 'Работает на обычном смартфоне',
              detail: 'Оптимизировано для мобильных браузеров и сетей 3G/4G.',
            },
          ],
          ctaLabel: 'Начать бесплатный тест уровня',
          ctaHref: '/auth?next=/placement',
        },
        {
          id: 'parents',
          label: 'Родители («Для моего ребёнка»)',
          heading: 'Безопасная, прозрачная и контролируемая подготовка для подростков',
          lead: 'Для учеников младше 16 лет предусмотрена проверка возраста, согласие родителя и строгие правила приватности.',
          points: [
            {
              title: 'Согласие родителя для <16 лет',
              detail: 'При регистрации проверяется год рождения; для учеников до 16 лет требуется подтверждение родителя.',
            },
            {
              title: 'Автоудаление аудио через 30 дней',
              detail: 'Голосовые записи не передаются третьим лицам и автоматически удаляются спустя 30 дней.',
            },
            {
              title: 'Понятный отчёт о прогрессе',
              detail: 'Видно регулярность занятий и динамику по каждому навыку без догадок.',
            },
            {
              title: 'Прозрачная оплата и возврат 7 дней',
              detail: 'Оплата через Payme, Click и Uzum. Возврат средств в течение 7 дней без скрытых условий.',
            },
          ],
          ctaLabel: 'Смотреть тарифы и условия',
          ctaHref: '#pricing',
        },
        {
          id: 'b2b',
          label: 'Преподаватель / Центр (B2B)',
          heading: 'Панель управления группами для языковых центров и школ',
          lead: 'ИИ берёт на себя первичную проверку Sprechen и Schreiben, а преподаватель экономит часы и утверждает итоговый балл.',
          points: [
            {
              title: 'Классы и коды приглашения',
              detail: 'Создавайте группы за секунды и подключайте учеников по коду.',
            },
            {
              title: 'Корректировка оценки ИИ (Override)',
              detail: 'Преподаватель может пересмотреть ориентировочный балл ИИ и добавить комментарий.',
            },
            {
              title: 'Задания и экспорт отчётов в CSV',
              detail: 'Отслеживайте прогресс всей группы в единой таблице и выгружайте CSV.',
            },
          ],
        },
      ],
      b2bForm: {
        title: 'Запрос демо для центра или школы',
        subtitle: 'Оставьте контакты — свяжемся в течение 1 рабочего дня и покажем панель преподавателя.',
        nameLabel: 'Ваше имя',
        namePlaceholder: 'Например, Дилшод Каримов',
        orgLabel: 'Название учебного центра или школы',
        orgPlaceholder: 'Например, Deutsch Zentrum Ташкент',
        phoneLabel: 'Телефон',
        phonePlaceholder: '+998 90 123 45 67',
        studentsLabel: 'Количество учеников',
        studentsOptions: ['10 – 30 учеников', '31 – 100 учеников', '101 – 300 учеников', '300+ учеников'],
        submitBtn: 'Отправить запрос на демо',
        errorRequired: 'Пожалуйста, заполните все обязательные поля.',
        errorPhone: 'Пожалуйста, введите корректный номер телефона.',
        successTitle: 'Заявка отправлена',
        successBody: 'Спасибо! Мы свяжемся с вами по указанному номеру в течение 1 рабочего дня.',
        resetBtn: 'Отправить ещё один запрос',
      },
    },
    pricing: {
      kicker: '07 · ТАРИФЫ',
      heading: 'Простые и прозрачные тарифы',
      subtitle: 'Начните с бесплатного теста уровня — переходите на Premium, когда почувствуете пользу.',
      paymentLabel: 'Способы оплаты в Узбекистане:',
      refundPolicyTitle: 'Возврат средств в течение 7 дней',
      refundPolicyBody:
        'Если Premium не подойдёт, напишите нам в течение 7 дней после оплаты — мы вернём полную сумму без лишних вопросов.',
      tiers: [
        {
          id: 'free',
          name: 'Бесплатно',
          price: '0 UZS',
          cadence: 'бессрочный базовый доступ',
          summary: 'Чтобы узнать свой уровень и попробовать формат.',
          features: [
            '1 полный тест уровня (Lesen + Hören + Sprechen)',
            '2 короткие тренировки ИИ Sprechen',
            '1 проверка эссе Schreiben по критериям',
            'Базовый недельный план занятий',
          ],
          ctaLabel: 'Начать бесплатно',
          ctaHref: '/auth?next=/placement',
        },
        {
          id: 'premium',
          name: 'Premium',
          price: '119 000 UZS',
          cadence: 'в месяц · скидка 20% при оплате за год',
          summary: 'Для системной подготовки к экзаменам B1 и B2.',
          features: [
            'Безлимитная практика ИИ Sprechen (Экзамен и Практика)',
            'Безлимитная проверка Schreiben с исправленным текстом',
            'Полный доступ к тестам Lesen и Hören',
            'Текст вашей речи с таймкодами, аудио и персональный план',
          ],
          ctaLabel: 'Выбрать Premium',
          ctaHref: '/auth?next=/pricing',
          highlighted: true,
        },
        {
          id: 'b2b',
          name: 'Школа и центр',
          price: 'По запросу',
          cadence: 'зависит от числа учеников',
          summary: 'Для языковых центров, школ и преподавателей немецкого.',
          features: [
            'Панель преподавателя, классы и коды приглашения',
            'Назначение заданий и экспорт отчётов в CSV',
            'Ручная корректировка оценок ИИ (Override)',
            'Контроль родительского согласия для учеников до 16 лет',
          ],
          ctaLabel: 'Запросить демо',
          ctaHref: '#audience',
        },
      ],
    },
    faq: {
      kicker: '08 · ЧАСТЫЕ ВОПРОСЫ',
      heading: '12 главных вопросов о платформе',
      subtitle: 'Формат экзаменов, точность ИИ, работа на мобильных, приватность и оплата.',
      items: [
        {
          id: 'faq-1',
          question: 'Это официальный экзамен Goethe-Institut или telc?',
          answer:
            'Нет. doycha — независимая платформа для подготовки. Задания и критерии соответствуют форматам Goethe/telc и шкале CEFR, но результат является ориентировочной оценкой и не заменяет официальный сертификат.',
        },
        {
          id: 'faq-2',
          question: 'Насколько точна оценка ИИ в Sprechen?',
          answer:
            'ИИ дословно расшифровывает вашу речь и оценивает её по 4 критериям CEFR. Шкалы калибруются с преподавателями немецкого и всегда отображаются с доверительным интервалом (например, ±4 балла).',
        },
        {
          id: 'faq-3',
          question: 'Можно ли начать без регистрации?',
          answer:
            'Да. Бесплатный тест уровня и интерактивный пример доступны сразу без регистрации. Для сохранения истории и плана занятий достаточно войти через Google или Telegram.',
        },
        {
          id: 'faq-4',
          question: 'Какие уровни CEFR поддерживаются?',
          answer:
            'Платформа охватывает уровни от A1 до C1. Наиболее детальные экзаменационные задания подготовлены для самых востребованных уровней B1 и B2.',
        },
        {
          id: 'faq-5',
          question: 'Работает ли платформа на обычном Android и мобильном 3G/4G?',
          answer:
            'Да. doycha создан как лёгкое мобильное веб-приложение (PWA) для сетей Узбекистана. При кратковременном обрыве связи срабатывает 30-секундное восстановление сессии, а также доступен текстовый запасной ввод.',
        },
        {
          id: 'faq-6',
          question: 'Что делать, если не работает микрофон внутри Telegram или Instagram?',
          answer:
            'Встроенные браузеры Telegram и Instagram часто ограничивают доступ к микрофону. Нажмите меню «⋯» в правом верхнем углу и выберите «Открыть в Chrome» или «Открыть в Safari».',
        },
        {
          id: 'faq-7',
          question: 'Сколько хранятся мои голосовые записи?',
          answer:
            'Аудиозаписи хранятся только для разбора и повторного прослушивания и автоматически удаляются через 30 дней. Вы также можете удалить любую запись или весь аккаунт в любой момент.',
        },
        {
          id: 'faq-8',
          question: 'Подходит ли платформа для школьников младше 16 лет?',
          answer:
            'Да. При регистрации выполняется проверка возраста, и для учеников младше 16 лет требуется согласие родителя или законного представителя.',
        },
        {
          id: 'faq-9',
          question: 'Есть ли на платформе Schreiben, Lesen и Hören?',
          answer:
            'Да, доступны все четыре экзаменационных модуля: голосовой ИИ Sprechen, проверка писем Schreiben с исправленной версией, а также тесты Lesen и Hören с экзаменационным лимитом прослушиваний.',
        },
        {
          id: 'faq-10',
          question: 'Какие способы оплаты поддерживаются?',
          answer:
            'Поддерживаются локальные платёжные системы Узбекистана: Payme, Click и Uzum. Доступны помесячная оплата и годовой тариф со скидкой 20%.',
        },
        {
          id: 'faq-11',
          question: 'Как работает возврат денег?',
          answer:
            'Действует правило возврата в течение 7 дней: если Premium вам не подошёл, напишите в поддержку в течение 7 дней с момента оплаты, и мы вернём полную сумму.',
        },
        {
          id: 'faq-12',
          question: 'Что доступно для языковых центров и преподавателей?',
          answer:
            'B2B-панель включает создание групп, коды приглашения, выдачу заданий, экспорт отчётов в CSV и возможность вручную скорректировать ориентировочный балл ИИ.',
        },
      ],
    },
    leadMagnet: {
      kicker: 'БЕСПЛАТНЫЙ ЧЕКЛИСТ · TELEGRAM',
      title: 'Чеклист подготовки к B1 Sprechen (PDF)',
      description:
        'Готовые речевые клише (Redemittel) для всех 3 частей, распределение времени и список 15 частых ошибок — получите бесплатно в нашем Telegram-боте.',
      ctaLabel: 'Получить PDF в Telegram',
    },
    finalCta: {
      kicker: 'НАЧНИТЕ СЕЙЧАС',
      heading: 'Узнайте свой ориентировочный уровень немецкого за 15 минут',
      ctaLabel: 'Начать бесплатный тест уровня',
      note: 'Без регистрации · Ориентировочная оценка, не официальный результат экзамена',
    },
    stickyMobileCta: 'Начать бесплатный тест уровня →',
  },

  de: {
    personaSwitcherLabel: 'Für wen?',
    heroVariants: {
      teen: {
        pillLabel: 'Schüler (Du)',
        kicker: 'Goethe / telc / CEFR A1–B2 Format · Live-Training',
        headline: 'Angst vor Sprechen? Sprich dich erst mit der KI warm.',
        subtitle:
          'Trockenes Auswendiglernen war gestern. Sprich 24/7 live per Stimme mit 10 deutschen KI-Charakteren, festige Fehler mit Lernkarten und bereite dich sicher auf Goethe / telc / CEFR A1–B2 vor.',
        ctaPrimary: 'In 15 Min. Niveau testen',
        ctaSecondary: 'Beispiel anhören',
        trustItems: [
          'Kostenlos starten',
          '15 Minuten',
          'Ohne Prüfungsdruck',
          'Richtwert, kein Zertifikat',
        ],
      },
      parent: {
        pillLabel: 'Eltern (Sie)',
        kicker: 'Elterneinwilligung <16 Jahre · Geschützter Rahmen',
        headline: 'Ist Ihr Kind wirklich bereit für die Deutschprüfung? Prüfen Sie es heute.',
        subtitle:
          'Erhalten Sie eine klare Einschätzung von Sprechen und Schreiben — mit Altersprüfung, Elterneinwilligung unter 16 Jahren und automatischer Audio-Löschung nach 30 Tagen.',
        ctaPrimary: 'Niveau des Kindes testen',
        ctaSecondary: 'Infos für Eltern',
        trustItems: [
          'Elterneinwilligung <16',
          'Audio-Löschung nach 30 Tagen',
          'Payme · Click · Uzum',
          '7 Tage Geld-zurück-Regel',
        ],
      },
      migrant: {
        pillLabel: 'Beruf / Visum (Sie)',
        kicker: 'Prüfungsvorbereitung für Visum & Ausbildung',
        headline: 'Der Prüfungstermin rückt näher, aber für Sprechen fehlt die Zeit?',
        subtitle:
          'Trockenes Pauken und Zeitmangel waren gestern. Trainiere 24/7 live per Stimme mit 10 deutschen KI-Charakteren am Smartphone, wiederhole Fehler mit Lernkarten und besteh Goethe / telc / CEFR A1–B2 sicher.',
        ctaPrimary: 'Kostenlosen Einstufungstest starten',
        ctaSecondary: 'Live-Beispiel ansehen',
        trustItems: [
          'Training 24/7',
          '15 Minuten',
          'Erklärungen auf Usbekisch & Russisch',
          'Richtwert, keine offizielle Prüfung',
        ],
      },
    },
    mobileAccordions: {
      formatsToggle: 'Prüfungsteile B1 / B2 & Dauer',
      methodologyToggle: 'Bewertung & 30-Tage-Datenschutz',
      faqShowMore: 'Weitere 7 Fragen anzeigen',
      faqShowLess: 'Weniger Fragen',
    },
    hero: {
      kicker: 'Vorbereitung im Goethe- / telc- / CEFR-Format',
      headline: 'Angst vor Sprechen? Üben Sie vor der Prüfung mit KI',
      subtitle:
        'Sprechen Sie im Prüfungsformat — die KI liefert in 30 Sekunden präzises Feedback: was fehlerhaft war und wie die korrekte Form lautet.',
      ctaPrimary: 'Kostenlosen Einstufungstest starten',
      ctaSecondary: 'Beispiel ansehen',
      trustItems: [
        'Kostenlos',
        '15 Minuten',
        'In 10 Sek. per Google oder Telegram anmelden',
        'Richtwert, keine offizielle Prüfung',
      ],
      previewLabel: 'KI-SPRECHEN-ANALYSE · BEISPIEL',
      previewState: 'B1 TEIL 2',
      previewQuoteDe:
        '„Ich habe gestern nach Samarkand gefahren, weil meine Familie wohnt dort.“',
      previewQuoteTag: '00:14 – 00:23 · Perfekt + weil',
      previewFeedback:
        'Das Bewegungsverb „fahren“ bildet das Perfekt mit „sein“ („bin gefahren“); nach „weil“ steht das Verb am Satzende („dort wohnt“).',
      cefrLabel: 'Geschätzte CEFR-Skala',
      cefrDisclaimer: 'Richtwert — kein offizielles Prüfungsergebnis.',
    },
    problem: {
      kicker: '01 · HERAUSFORDERUNG',
      heading: 'Warum hakt es beim Sprechen fast immer an derselben Stelle?',
      lead: 'Auf dem Papier klappt alles, doch im Gespräch bleibt man bei „Ähm...“ hängen? Drei ehrliche Gründe:',
      items: [
        {
          num: '01',
          title: 'Aus Lehrbüchern lernt man kein spontanes Sprechen',
          detail:
            'Allein vor dem Spiegel zu reden fühlt sich seltsam an — und um 22 Uhr abends wartet kein Tutor auf Sie.',
        },
        {
          num: '02',
          title: 'Ohne sofortiges Feedback schleichen sich Fehler ein',
          detail:
            'Beim Reden merkt man kaum selbst, ob „habe“ statt „bin“ gefallen ist. Wir markieren genau diese Sekunde.',
        },
        {
          num: '03',
          title: 'Timer und Stille im Prüfungsraum kosten Nerven',
          detail:
            'Wer Ablauf und Rückfragen vorab ein paar Mal durchspielt, verliert vor den Prüfern deutlich weniger Punkte.',
        },
      ],
    },
    demo: {
      kicker: '03 · INTERAKTIVES BEISPIEL',
      heading: 'So wird eine reale B1-Sprechen-Antwort analysiert',
      subtitle:
        'Spielen Sie das Beispiel ab und klicken Sie auf die drei Zeitstempel — die KI markiert den exakten Fehler und erklärt die Regel.',
      sampleTitle: 'Prüfungsformat B1 · Sprechen Teil 2 (Thema: Eine Reise)',
      sampleMeta: 'Dauer: 02:10 · Richtwert: B1.2 (74/100 ±4)',
      playBtn: 'Beispiel abspielen',
      pauseBtn: 'Pause',
      playingStatus: 'Beispiel wird abgespielt...',
      pausedStatus: 'Abspielen oder Zitat unten auswählen',
      quotesHeading: '3 analysierte Sätze aus Ihrer Antwort',
      quotesHint: 'Zitat anklicken für Korrektur und Grammatikerklärung',
      originalLabel: 'Originaläußerung',
      correctedLabel: 'Korrigierte Form',
      explanationLabel: 'Grammatikerklärung',
      cefrHeading: 'CEFR-Stufenskala & Kriterien',
      cefrNote: 'Richtwert — kein offizielles Goethe-, telc- oder CEFR-Ergebnis.',
      criteria: [
        { label: 'Aufgabenerfüllung', score: 78 },
        { label: 'Grammatik & Satzbau', score: 66 },
        { label: 'Wortschatz', score: 76 },
        { label: 'Aussprache & Flüssigkeit', score: 77 },
      ],
      quotes: [
        {
          id: 'q1',
          timeRange: '00:14 – 00:23',
          tStartSec: 14,
          tEndSec: 23,
          originalDe:
            'Ich habe gestern nach Samarkand gefahren, weil meine Familie wohnt dort.',
          errorHighlightDe: 'habe ... gefahren / wohnt dort',
          correctedDe:
            'Ich bin gestern nach Samarkand gefahren, weil meine Familie dort wohnt.',
          category: 'Grammatik · Perfekt & Nebensatz',
          explanation:
            'Das Bewegungsverb „fahren“ bildet das Perfekt mit „sein“ („bin gefahren“). Nach der Subjunktion „weil“ steht das konjugierte Verb am Ende („dort wohnt“).',
        },
        {
          id: 'q2',
          timeRange: '00:58 – 01:09',
          tStartSec: 58,
          tEndSec: 69,
          originalDe:
            'Wir haben viel Fotos gemacht und dann wir sind ins Restaurant gegangen.',
          errorHighlightDe: 'viel Fotos / dann wir sind',
          correctedDe:
            'Wir haben viele Fotos gemacht und dann sind wir ins Restaurant gegangen.',
          category: 'Grammatik · Inversion & Plural',
          explanation:
            'Vor zählbaren Nomen im Plural steht „viele“ („viele Fotos“). Steht „dann“ auf Position 1, folgt das Verb direkt auf Position 2: „dann sind wir“.',
        },
        {
          id: 'q3',
          timeRange: '01:52 – 02:04',
          tStartSec: 112,
          tEndSec: 124,
          originalDe:
            'Diese Reise hat mir sehr gefallen, obwohl das Wetter war ein bisschen kalt.',
          errorHighlightDe: 'obwohl das Wetter war',
          correctedDe:
            'Diese Reise hat mir sehr gefallen, obwohl das Wetter ein bisschen kalt war.',
          category: 'Grammatik · Nebensatz (obwohl)',
          explanation:
            'Die Subjunktion „obwohl“ leitet einen Nebensatz ein; das konjugierte Verb „war“ steht am Satzende.',
        },
      ],
    },
    formats: {
      kicker: '04 · PRÜFUNGSFORMATE',
      heading: 'Strukturierte Übungen im Goethe- und telc-Format B1 / B2',
      subtitle:
        'Jedes Modul entspricht der realen Aufgabenstruktur, Dauer und Prüfungslogik.',
      colModule: 'Modul',
      colDuration: 'Teile & Dauer',
      colTasks: 'Aufgabenformat',
      colCriteria: 'Bewertungskriterien',
      b1Tab: 'Niveau B1 (Goethe / telc / CEFR)',
      b2Tab: 'Niveau B2 (Goethe / telc / CEFR)',
      b1Rows: [
        {
          module: 'Sprechen',
          partsAndDuration: 'Goethe: 3 Teile · 15 Min. | telc: 3 Teile · 15 Min. (+20 Min. Vorbereitung)',
          taskSummary:
            'Goethe: Gemeinsam planen, Präsentation und Rückfragen. telc: Kontaktaufnahme, Thema und gemeinsam planen.',
          assessedCriteria: 'Interaktion, Aufgabenerfüllung, Grammatik, Aussprache und Flüssigkeit.',
        },
        {
          module: 'Schreiben',
          partsAndDuration: 'Goethe: 3 Teile · 60 Min. | telc: 1 Brief · 30 Min.',
          taskSummary:
            'Goethe: persönliche Nachricht, Forumsbeitrag, formelle Mitteilung. telc: 1 Brief (4 Leitpunkte).',
          assessedCriteria: 'Leitpunkte, Kohärenz, Wortschatz und sprachliche Korrektheit.',
        },
        {
          module: 'Lesen',
          partsAndDuration: 'Goethe: 5 Teile · 65 Min. | telc: Lesen + Sprachbausteine · 90 Min.',
          taskSummary:
            'Goethe: Blog, Artikel, Anzeigen, Meinungen und Hinweise. telc: 3 Teile Lesen + 2 Teile Sprachbausteine.',
          assessedCriteria: 'Globales und detailliertes Leseverstehen unter Zeitdruck.',
        },
        {
          module: 'Hören',
          partsAndDuration: 'Goethe: 4 Teile · 40 Min. | telc: 3 Teile · ca. 30 Min.',
          taskSummary:
            'Goethe: 1–2 Durchgänge (Ansagen, Führung, Gespräch, Diskussion). telc: Global-, Detail- und Selektivverstehen.',
          assessedCriteria: 'Hörverstehen mit verbindlicher Wiederholungsbegrenzung.',
        },
      ],
      b2Rows: [
        {
          module: 'Sprechen',
          partsAndDuration: 'Goethe: 2 Teile · 15 Min. | telc: 3 Teile · 15 Min. (+20 Min. Vorbereitung)',
          taskSummary:
            'Goethe: Vortrag und Diskussion. telc: Präsentation, Diskussion und Problemlösung.',
          assessedCriteria: 'Argumentation, komplexe Strukturen, Register und Interaktion.',
        },
        {
          module: 'Schreiben',
          partsAndDuration: 'Goethe: 2 Teile · 75 Min. | telc: 1 Brief · 30 Min.',
          taskSummary:
            'Goethe: Forumsbeitrag (50 Min.) und formeller Brief (25 Min.). telc: Informationsbitte oder Beschwerde.',
          assessedCriteria: 'Register, Textaufbau, B2-Wortschatz und Korrektheit.',
        },
        {
          module: 'Lesen',
          partsAndDuration: 'Goethe: 5 Teile · 65 Min. | telc: Lesen + Sprachbausteine · 90 Min.',
          taskSummary:
            'Goethe: Sachtexte und Standpunkte. telc: 3 Teile Lesen + 2 Teile Sprachbausteine.',
          assessedCriteria: 'Implizite Aussagen, Autorenposition und komplexe Textstrukturen.',
        },
        {
          module: 'Hören',
          partsAndDuration: 'Goethe: 4 Teile · 40 Min. | telc: 3 Teile · ca. 20 Min. (Beruf: ca. 40 Min.)',
          taskSummary:
            'Goethe: Podcast, Interview, Vortrag und Diskussion. telc: Global-, Detail- und Selektivverstehen (Beruf länger).',
          assessedCriteria: 'Meinungsunterschiede erkennen und Details sicher erfassen.',
        },
      ],
    },
    methodology: {
      kicker: '05 · BEWERTUNG & DATENSCHUTZ',
      heading: 'Transparente CEFR-Kriterien und Schutz Ihrer Aufnahmen',
      lead: 'Wir geben keine Bestehensgarantien — sondern ein präzises Werkzeug, um Schwachstellen vor der Prüfung zu erkennen.',
      disclaimerTitle: 'WICHTIGER HINWEIS',
      disclaimerBody:
        'Richtwert — kein offizielles Prüfungsergebnis. doycha ist eine unabhängige Trainingsplattform ohne offizielle Verbindung zum Goethe-Institut oder zur telc GmbH.',
      pillars: [
        {
          code: '01 · CEFR-KRITERIEN',
          title: 'Bewertung nach vier klaren Rubriken',
          body: 'Jede Sprechen- und Schreiben-Antwort wird nach Aufgabenerfüllung, Kohärenz, Wortschatz und Grammatik aufgeschlüsselt.',
        },
        {
          code: '02 · LEHRKRÄFTE-KALIBRIERUNG',
          title: 'Mit DaF-Lehrkräften kalibrierte Skalen',
          body: 'Die Bewertung wird anhand realer B1-/B2-Muster kalibriert und stets mit Konfidenzintervall (±4 Punkte) ausgegeben.',
        },
        {
          code: '03 · 30-TAGE-LÖSCHFRIST',
          title: 'Automatische Löschung von Audio nach 30 Tagen',
          body: 'Sprachaufnahmen werden ausschließlich zur Analyse und Wiedergabe gespeichert und nach 30 Tagen automatisch gelöscht.',
        },
        {
          code: '04 · VOLLE KONTROLLE',
          title: 'Konto und Aufnahmen jederzeit löschbar',
          body: 'Sie können einzelne Aufnahmen oder Ihr gesamtes Konto jederzeit vollständig entfernen.',
        },
      ],
    },
    audience: {
      kicker: '06 · ZIELGRUPPEN',
      heading: 'Passende Wege für jedes Lernziel',
      subtitle: 'Wählen Sie Ihren Bereich — klare Lernwege für Schüler, Studierende sowie Erwachsene mit Ziel Beruf, Visum oder Studium in Deutschland.',
      tabs: [
        {
          id: 'adults',
          label: 'Erwachsene (Beruf / Visum / Familie)',
          heading: 'B1/B2 für Arbeit in Deutschland, Ausbildung oder Familiennachzug',
          lead: 'Üben Sie täglich 20–30 Minuten flexibel per Smartphone — unabhängig von festen Unterrichtszeiten.',
          points: [
            {
              title: 'Mündliches Training 24/7',
              detail: 'Starten Sie ein Sprechen-Training abends oder am Wochenende.',
            },
            {
              title: 'Klare Erklärungen auf Usbekisch & Russisch',
              detail: 'Direkte Korrektur ohne akademischen Ballast.',
            },
            {
              title: 'Wöchentlicher Lernplan',
              detail: 'Kompakte Übungen orientiert an Ihren schwächsten Teilfertigkeiten.',
            },
          ],
          ctaLabel: 'Kostenlosen Einstufungstest starten',
          ctaHref: '/auth?next=/placement',
        },
        {
          id: 'students',
          label: 'Schüler (B1/B2)',
          heading: 'Strukturierte Vorbereitung auf Schul- und Sprachprüfungen',
          lead: 'Erst im Übungsmodus Sicherheit gewinnen, dann im Prüfungsmodus unter realistischem Zeitdruck trainieren.',
          points: [
            {
              title: 'Zwei Modi: Übung & Prüfung',
              detail: 'Hilfestellungen im Übungsmodus, strikter Timer im Prüfungsmodus.',
            },
            {
              title: 'Nur Selbstvergleich',
              detail: 'Kein öffentliches Ranking — Sie sehen ausschließlich Ihren eigenen Fortschritt.',
            },
            {
              title: 'Mobilfreundlich',
              detail: 'Läuft zuverlässig auch auf günstigen Android-Geräten im 3G/4G-Netz.',
            },
          ],
          ctaLabel: 'Kostenlosen Einstufungstest starten',
          ctaHref: '/auth?next=/placement',
        },
        {
          id: 'parents',
          label: 'Eltern („Für mein Kind“)',
          heading: 'Sichere, transparente Vorbereitung mit Jugendschutz',
          lead: 'Für Lernende unter 16 Jahren gelten Altersprüfung, Einwilligung der Eltern und automatische Audio-Löschung.',
          points: [
            {
              title: 'Elterneinwilligung unter 16 Jahren',
              detail: 'Bei der Registrierung wird das Geburtsjahr geprüft und für <16 die Zustimmung der Eltern eingeholt.',
            },
            {
              title: '30-Tage-Audio-Löschung',
              detail: 'Keine Weitergabe an Dritte; Aufnahmen werden nach 30 Tagen automatisch entfernt.',
            },
            {
              title: 'Nachvollziehbare Fortschrittsberichte',
              detail: 'Wöchentliche Übersicht über absolvierte Übungen und Teilkompetenzen.',
            },
            {
              title: 'Klare Preise & 7-Tage-Rückerstattung',
              detail: 'Bezahlung über Payme, Click, Uzum sowie 7 Tage Geld-zurück-Regelung.',
            },
          ],
          ctaLabel: 'Preise & Konditionen ansehen',
          ctaHref: '#pricing',
        },
        {
          id: 'b2b',
          label: 'Lehrkraft / Sprachschule (B2B)',
          heading: 'Klassenverwaltung für Sprachzentren und Schulen',
          lead: 'Die KI übernimmt die Erstauswertung von Sprechen und Schreiben — Lehrkräfte prüfen und bestätigen das Ergebnis.',
          points: [
            {
              title: 'Klassen & Einladungscodes',
              detail: 'Gruppen in Sekunden anlegen und Lernende per Code hinzufügen.',
            },
            {
              title: 'KI-Bewertung überschreiben (Override)',
              detail: 'Lehrkräfte können jeden Richtwert mit Begründung anpassen.',
            },
            {
              title: 'Aufgaben & CSV-Export',
              detail: 'Klassenberichte übersichtlich filtern und als CSV exportieren.',
            },
          ],
        },
      ],
      b2bForm: {
        title: 'Demo für Schule oder Sprachzentrum anfragen',
        subtitle: 'Hinterlassen Sie Ihre Kontaktdaten — wir melden uns innerhalb eines Werktags.',
        nameLabel: 'Ihr Name',
        namePlaceholder: 'z. B. Dilshod Karimov',
        orgLabel: 'Schule oder Sprachzentrum',
        orgPlaceholder: 'z. B. Deutsch Zentrum Taschkent',
        phoneLabel: 'Telefonnummer',
        phonePlaceholder: '+998 90 123 45 67',
        studentsLabel: 'Anzahl der Lernenden',
        studentsOptions: ['10 – 30 Lernende', '31 – 100 Lernende', '101 – 300 Lernende', '300+ Lernende'],
        submitBtn: 'Demo anfragen',
        errorRequired: 'Bitte füllen Sie alle Pflichtfelder aus.',
        errorPhone: 'Bitte geben Sie eine gültige Telefonnummer ein.',
        successTitle: 'Anfrage erhalten',
        successBody: 'Vielen Dank! Unser Team meldet sich innerhalb eines Werktags telefonisch bei Ihnen.',
        resetBtn: 'Weitere Anfrage senden',
      },
    },
    pricing: {
      kicker: '07 · PREISE',
      heading: 'Klare und transparente Tarife',
      subtitle: 'Starten Sie mit dem kostenlosen Einstufungstest — wechseln Sie erst danach zu Premium.',
      paymentLabel: 'Unterstützte Zahlungsarten:',
      refundPolicyTitle: '7 Tage Geld-zurück-Regelung',
      refundPolicyBody:
        'Falls Premium nicht zu Ihnen passt, kontaktieren Sie uns innerhalb von 7 Tagen nach Zahlung — Sie erhalten den vollen Betrag zurück.',
      tiers: [
        {
          id: 'free',
          name: 'Kostenlos',
          price: '0 UZS',
          cadence: 'dauerhaft kostenloser Einstieg',
          summary: 'Zum Kennenlernen und für die erste Einstufung.',
          features: [
            '1 kompletter Einstufungstest (Lesen + Hören + Sprechen)',
            '2 kurze KI-Sprechen-Übungen',
            '1 Schreiben-Bewertung nach Rubrik',
            'Wöchentlicher Basis-Lernplan',
          ],
          ctaLabel: 'Kostenlos starten',
          ctaHref: '/auth?next=/placement',
        },
        {
          id: 'premium',
          name: 'Premium',
          price: '119 000 UZS',
          cadence: 'pro Monat · 20 % Rabatt bei Jahreszahlung',
          summary: 'Für konsequente B1-/B2-Prüfungsvorbereitung.',
          features: [
            'Unbegrenzte KI-Sprechen-Übungen (Prüfungs- & Übungsmodus)',
            'Unbegrenzte Schreiben-Korrekturen mit Musterfassung',
            'Alle Lesen- und Hören-Modelltests',
            'Wortgetreue Textausgabe mit Zeitmarken, Audio & Lernplan',
          ],
          ctaLabel: 'Premium wählen',
          ctaHref: '/auth?next=/pricing',
          highlighted: true,
        },
        {
          id: 'b2b',
          name: 'Schule & Zentrum',
          price: 'Individuell',
          cadence: 'je nach Gruppengröße',
          summary: 'Für Sprachschulen, Bildungseinrichtungen und Lehrkräfte.',
          features: [
            'Lehrkräfte-Panel, Klassen und Einladungscodes',
            'Aufgabenverwaltung und CSV-Berichtsexport',
            'Manuelle Korrektur der KI-Bewertung (Override)',
            'Elterneinwilligungs-Workflow für Lernende unter 16',
          ],
          ctaLabel: 'Demo anfragen',
          ctaHref: '#audience',
        },
      ],
    },
    faq: {
      kicker: '08 · HÄUFIGE FRAGEN',
      heading: '12 Antworten auf die wichtigsten Fragen',
      subtitle: 'Prüfungsformat, Bewertungsgenauigkeit, Technik, Datenschutz und Zahlung.',
      items: [
        {
          id: 'faq-1',
          question: 'Ist dies eine offizielle Goethe- oder telc-Prüfung?',
          answer:
            'Nein. doycha ist eine unabhängige Trainingsplattform. Aufgaben und Kriterien orientieren sich an Goethe/telc und CEFR, das Ergebnis ist jedoch ein Richtwert und kein offizielles Zertifikat.',
        },
        {
          id: 'faq-2',
          question: 'Wie zuverlässig ist die KI-Bewertung bei Sprechen?',
          answer:
            'Die KI transkribiert Ihre Sprache wortgetreu und bewertet nach vier CEFR-Kriterien. Die Skalen werden mit Lehrkräften kalibriert und stets mit einem Konfidenzintervall (z. B. ±4 Punkte) angezeigt.',
        },
        {
          id: 'faq-3',
          question: 'Kann ich ohne Registrierung starten?',
          answer:
            'Ja. Der kostenlose Einstufungstest und das interaktive Beispiel funktionieren ohne Konto. Zum Speichern von Ergebnissen genügt ein Login via Google oder Telegram.',
        },
        {
          id: 'faq-4',
          question: 'Welche CEFR-Niveaus werden unterstützt?',
          answer:
            'Die Plattform unterstützt A1 bis C1, mit besonders tief ausgearbeiteten Prüfungsformaten für B1 und B2.',
        },
        {
          id: 'faq-5',
          question: 'Funktioniert die Plattform auf einfachen Android-Smartphones im 3G/4G-Netz?',
          answer:
            'Ja. Als schlanke PWA ist doycha auf mobile Browser optimiert. Bei kurzen Verbindungsabbrüchen greift eine 30-Sekunden-Wiederverbindung; zudem gibt es eine Text-Alternative.',
        },
        {
          id: 'faq-6',
          question: 'Was tun, wenn das Mikrofon in Telegram oder Instagram nicht funktioniert?',
          answer:
            'In-App-Browser von Telegram und Instagram blockieren häufig Mikrofonzugriffe. Öffnen Sie die Seite über das Menü „⋯“ direkt in Chrome oder Safari.',
        },
        {
          id: 'faq-7',
          question: 'Wie lange werden meine Sprachaufnahmen gespeichert?',
          answer:
            'Audioaufnahmen werden nur für Feedback und Wiedergabe gespeichert und nach 30 Tagen automatisch gelöscht. Eine manuelle Löschung ist jederzeit möglich.',
        },
        {
          id: 'faq-8',
          question: 'Können Schüler unter 16 Jahren die Plattform nutzen?',
          answer:
            'Ja, bei der Registrierung erfolgt eine Altersprüfung und für Lernende unter 16 Jahren wird die Einwilligung eines Elternteils eingeholt.',
        },
        {
          id: 'faq-9',
          question: 'Gibt es neben Sprechen auch Schreiben, Lesen und Hören?',
          answer:
            'Ja, alle vier Module sind enthalten: KI-Sprechen, KI-Schreiben mit Korrekturfassung sowie Lesen- und Hören-Tests nach Prüfungsregeln.',
        },
        {
          id: 'faq-10',
          question: 'Welche Zahlungsarten werden akzeptiert?',
          answer:
            'In Usbekistan stehen Payme, Click und Uzum zur Verfügung — monatlich oder jährlich mit 20 % Rabatt.',
        },
        {
          id: 'faq-11',
          question: 'Wie funktioniert die Rückerstattung?',
          answer:
            'Innerhalb von 7 Tagen nach Zahlung können Sie eine vollständige Rückerstattung beim Support anfordern.',
        },
        {
          id: 'faq-12',
          question: 'Welche Funktionen erhalten Sprachschulen und Lehrkräfte?',
          answer:
            'Das B2B-Panel bietet Klassenverwaltung, Einladungscodes, Aufgaben, CSV-Export und manuelle Anpassung von KI-Bewertungen.',
        },
      ],
    },
    leadMagnet: {
      kicker: 'KOSTENLOSER LEITFADEN · TELEGRAM',
      title: 'B1-Sprechen-Checkliste (PDF)',
      description:
        'Redemittel für alle 3 Teile, Zeitplan und die 15 häufigsten Fehler — kostenlos über unseren Telegram-Bot abrufbar.',
      ctaLabel: 'PDF in Telegram erhalten',
    },
    finalCta: {
      kicker: 'JETZT STARTEN',
      heading: 'Finden Sie in 15 Minuten Ihr geschätztes Deutschniveau heraus',
      ctaLabel: 'Kostenlosen Einstufungstest starten',
      note: 'Keine Registrierung erforderlich · Richtwert, kein offizielles Prüfungsergebnis',
    },
    stickyMobileCta: 'Kostenlosen Einstufungstest starten →',
  },
};
