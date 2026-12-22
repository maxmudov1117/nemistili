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

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

export type HeroPersona = 'teen' | 'migrant';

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
    previewLabel: string;
    previewState: string;
    previewQuoteDe: string;
    previewQuoteTag: string;
    previewFeedback: string;
    cefrLabel: string;
    cefrDisclaimer: string;
  };
  how: {
    kicker: string;
    heading: string;
    steps: { title: string; detail: string }[];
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
  pricing: {
    kicker: string;
    heading: string;
    subtitle: string;
    paymentLabel: string;
    refundPolicyTitle: string;
    refundPolicyBody: string;
  };
  faq: {
    kicker: string;
    heading: string;
    subtitle: string;
    items: FaqEntry[];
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
          'Quruq qoida va lug‘at yodlash o‘tmishda qoldi. 10 ta nemis AI personasi bilan istalgan vaqtda jonli gaplash, xatolaringni kartochkalarda mustahkamla va Goethe / telc / CEFR A1–B2 formatidagi imtihonga tayyorlan.',
        ctaPrimary: '2 daqiqalik bepul mini-test',
        ctaSecondary: 'Qanday ishlashini ko‘r',
        trustItems: [
          'Bepul',
          'Ro‘yxatdan o‘tmasdan',
          '2 daqiqa',
          'Taxminiy baho (rasmiy sertifikat emas)',
        ],
      },
      migrant: {
        pillLabel: 'Ish / Viza (Siz)',
        kicker: 'Germaniya viza va Ausbildung tayyorgarligi',
        headline: 'Elchixona yoki imtihon sanasi yaqin, Sprechen’ga esa vaqt yetmayaptimi?',
        subtitle:
          'Quruq qoidalar va vaqt yetishmasligi o‘tmishda qoldi. 10 ta nemis AI personasi bilan 24/7 telefondan jonli gaplashing, xatolaringizni flashcard’larda mustahkamlang va viza yoki Goethe / telc / CEFR A1–B2 imtihoniga tayyorlaning.',
        ctaPrimary: '2 daqiqalik bepul mini-test',
        ctaSecondary: 'Jonli namunani ko‘rish',
        trustItems: [
          'Ro‘yxatdan o‘tmasdan',
          '2 daqiqa',
          'O‘zbek va rus tilida izoh',
          'Taxminiy baho (rasmiy imtihon emas)',
        ],
      },
    },
    mobileAccordions: {
      formatsToggle: 'B1 / B2 imtihon qismlari va daqiqalar',
      methodologyToggle: 'Qanday baholaymiz va 30 kunlik maxfiylik',
      faqShowMore: 'Yana {n} ta savolni ko‘rish',
      faqShowLess: 'Savollarni qisqartirish',
    },
    hero: {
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
    how: {
      kicker: 'QANDAY ISHLAYDI',
      heading: 'Nutqdan tuzatishgacha to‘rt qadam',
      steps: [
        { title: 'Gapiring', detail: 'Imtihon formatidagi savolga ovoz bilan yoki yozib javob bering.' },
        { title: 'Matnga aylanadi', detail: 'Javobingiz vaqt belgilari bilan matn ko‘rinishida chiqadi.' },
        { title: 'Baho oling', detail: 'Taxminiy CEFR darajasi va mezonlar bo‘yicha ball ko‘rasiz.' },
        { title: 'Tuzating', detail: 'Har bir xato yonida to‘g‘ri shakl va qisqa izoh turadi.' },
      ],
    },
    demo: {
      kicker: 'INTERAKTIV NAMUNA',
      heading: 'B1 Sprechen javobi qanday tahlil qilinadi?',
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
        { label: 'Kohärenz & Flüssigkeit (Bog‘liqlik va ravonlik)', score: 77 },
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
      kicker: 'IMTIHON FORMATLARI',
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
      kicker: 'BAHOLASH VA MAXFIYLIK',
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
          code: '02 · OCHIQ ANIQLIK',
          title: 'Baho beta bosqichida va taxminiy',
          body: 'Baho har doim ishonchlilik oralig‘i (masalan, ±4 ball) bilan ko‘rsatiladi. U imtihon natijasini kafolatlamaydi, xatolaringizni topishga yordam beradi. Talaffuz hozircha baholanmaydi.',
        },
        {
          code: '03 · 30 KUNLIK AUDIO SAQLASH',
          title: 'Ovoz yozuvlari 30 kundan keyin avtomatik o‘chiriladi',
          body: 'Saqlangan nutq yozuvlari faqat tahlil uchun kerak va 30 kundan so‘ng avtomatik o‘chiriladi.',
        },
        {
          code: '04 · TO‘LIQ NAZORAT',
          title: 'Hisob va audio yozuvlarni o‘chirish',
          body: 'Audio yozuvlaringizni ham, hisobingizni ham istalgan payt profil sahifasidan o‘chira olasiz.',
        },
      ],
    },
    pricing: {
      kicker: 'NARXLAR',
      heading: 'Oddiy va shaffof tariflar',
      subtitle: 'Avval bepul sinab ko‘ring, kerak bo‘lsa pullik tarifni tanlang.',
      paymentLabel: 'To‘lov: kartaga o‘tkazma va chek',
      refundPolicyTitle: '7 kunlik pulni qaytarish siyosati',
      refundPolicyBody:
        'Agar pullik tarif sizga mos kelmasa, to‘lovdan keyin 7 kun ichida murojaat qiling — hech qanday murakkab shartlarsiz mablag‘ingizni to‘liq qaytarib beramiz.',
    },
    faq: {
      kicker: 'KO‘P SO‘RALADIGAN SAVOLLAR',
      heading: 'Tez-tez beriladigan savollar',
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
            'AI nutqingizni matnga aylantiradi va CEFR mezonlari bo‘yicha baholaydi. Talaffuz baholanmaydi. Baho hozircha beta bosqichida va taxminiy, shuning uchun ishonchlilik oralig‘i (masalan, ±4 ball) bilan ko‘rsatiladi.',
        },
        {
          id: 'faq-3',
          question: 'Ro‘yxatdan o‘tmasdan boshlash mumkinmi?',
          answer:
            'Shu sahifadagi qisqa mini-test va interaktiv namuna ro‘yxatdan o‘tmasdan ishlaydi. To‘liq daraja testi (taxminan 15 daqiqa) uchun Google yoki Telegram orqali kirish kerak.',
        },
        {
          id: 'faq-4',
          question: 'Qaysi CEFR darajalari mavjud?',
          answer:
            'Platformada A1 dan C1 gacha bo‘lgan darajalar qo‘llab-quvvatlanadi. Asosiy chuqurlashtirilgan imtihon mashqlari eng ko‘p talab qilinadigan B1 va B2 formatlari uchun tuzilgan.',
        },
        {
          id: 'faq-5',
          question: 'Oddiy Android telefonda ishlaydimi?',
          answer:
            'Ha. Platforma telefon brauzerida ishlaydi, ilova o‘rnatish shart emas. Mikrofon ishlamasa, Sprechen javobini yozib ham yuborish mumkin.',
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
            'Saqlangan audio yozuvlar 30 kundan keyin avtomatik o‘chiriladi. Xohlasangiz, ularni istalgan payt profil sahifasidan o‘zingiz ham o‘chira olasiz.',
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
            'Uzcard yoki Humo kartaga o‘tkazma qilasiz (istalgan bank yoki to‘lov ilovasidan) va chekni yuklaysiz. Chek tasdiqlangach, tarif yoqiladi. 1 oylik va 3 oylik tariflar bor.',
        },
        {
          id: 'faq-11',
          question: 'Agar platforma yoqmasa, pulimni qaytarib olsam bo‘ladimi?',
          answer:
            'Ha. 7 kunlik pulni qaytarish siyosati amal qiladi: to‘lovdan keyin 7 kun ichida qo‘llab-quvvatlash xizmatiga yozsangiz, mablag‘ingiz to‘liq qaytariladi.',
        },
      ],
    },
    finalCta: {
      kicker: 'HOZIROQ BOSHLANG',
      heading: '15 daqiqada hozirgi nemis tili darajangizni bilib oling',
      ctaLabel: 'Bepul daraja testini boshlash',
      note: 'Google yoki Telegram orqali kirish · Taxminiy baho, rasmiy imtihon natijasi emas',
    },
    stickyMobileCta: '2 daqiqalik bepul mini-test →',
  },

  ru: {
    personaSwitcherLabel: 'Для кого?',
    heroVariants: {
      teen: {
        pillLabel: 'Школьник (Ты)',
        kicker: 'Формат Goethe / telc / CEFR A1–B2 · Живая практика',
        headline: 'Боишься Sprechen? Потренируйся с ИИ до встречи с экзаменатором.',
        subtitle:
          'Сухая зубрёжка правил и слов в прошлом. Общайся голосом в любое время с 10 немецкими ИИ-персонами, закрепляй ошибки в карточках и готовься к экзаменам в формате Goethe / telc / CEFR A1–B2.',
        ctaPrimary: 'Бесплатный мини-тест за 2 минуты',
        ctaSecondary: 'Посмотреть пример',
        trustItems: [
          'Бесплатно',
          'Без регистрации',
          '2 минуты',
          'Ориентировочная оценка (не сертификат)',
        ],
      },
      migrant: {
        pillLabel: 'Работа / Виза (Вы)',
        kicker: 'Подготовка к визе, работе и Ausbildung в Германии',
        headline: 'Дата экзамена или посольства близко, а времени на Sprechen не хватает?',
        subtitle:
          'Сухая зубрёжка и нехватка времени в прошлом. Практикуйте живую речь 24/7 с 10 немецкими ИИ-персонами со смартфона, закрепляйте ошибки в карточках и готовьтесь к визе и Goethe / telc / CEFR A1–B2.',
        ctaPrimary: 'Бесплатный мини-тест за 2 минуты',
        ctaSecondary: 'Смотреть живой пример',
        trustItems: [
          'Без регистрации',
          '2 минуты',
          'Разбор на русском и узбекском',
          'Ориентировочная оценка (не официальный экзамен)',
        ],
      },
    },
    mobileAccordions: {
      formatsToggle: 'Части экзамена B1 / B2 и время',
      methodologyToggle: 'Как мы оцениваем и удаление аудио за 30 дней',
      faqShowMore: 'Показать ещё {n} вопросов',
      faqShowLess: 'Свернуть вопросы',
    },
    hero: {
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
    how: {
      kicker: 'КАК ЭТО РАБОТАЕТ',
      heading: 'Четыре шага от речи до исправления',
      steps: [
        { title: 'Говорите', detail: 'Ответьте на задание в формате экзамена голосом или текстом.' },
        { title: 'Получите текст', detail: 'Ответ появится в виде текста с таймкодами.' },
        { title: 'Узнайте оценку', detail: 'Вы увидите ориентировочный уровень CEFR и баллы по критериям.' },
        { title: 'Исправьте', detail: 'Рядом с каждой ошибкой — правильный вариант и короткое объяснение.' },
      ],
    },
    demo: {
      kicker: 'ИНТЕРАКТИВНЫЙ ПРИМЕР',
      heading: 'Как выглядит разбор ответа B1 Sprechen?',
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
        { label: 'Kohärenz & Flüssigkeit (Связность и беглость)', score: 77 },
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
      kicker: 'ФОРМАТЫ ЭКЗАМЕНОВ',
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
      kicker: 'МЕТОДИКА И ПРИВАТНОСТЬ',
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
          code: '02 · ЧЕСТНАЯ ТОЧНОСТЬ',
          title: 'Оценка в бета-версии и ориентировочная',
          body: 'Оценка всегда показывается с доверительным интервалом (например, ±4 балла). Она не гарантирует результат экзамена, а помогает найти ошибки. Произношение пока не оценивается.',
        },
        {
          code: '03 · ХРАНЕНИЕ АУДИО 30 ДНЕЙ',
          title: 'Автоматическое удаление аудио через 30 дней',
          body: 'Сохранённые записи речи нужны только для анализа и автоматически удаляются через 30 дней.',
        },
        {
          code: '04 · ПОЛНЫЙ КОНТРОЛЬ',
          title: 'Удаление аккаунта и аудиозаписей',
          body: 'Аудиозаписи и сам аккаунт можно в любой момент удалить на странице профиля.',
        },
      ],
    },
    pricing: {
      kicker: 'ТАРИФЫ',
      heading: 'Простые и прозрачные тарифы',
      subtitle: 'Сначала попробуйте бесплатно, платный тариф выберите, если понадобится.',
      paymentLabel: 'Оплата: перевод на карту и чек',
      refundPolicyTitle: 'Возврат средств в течение 7 дней',
      refundPolicyBody:
        'Если Premium не подойдёт, напишите нам в течение 7 дней после оплаты — мы вернём полную сумму без лишних вопросов.',
    },
    faq: {
      kicker: 'ЧАСТЫЕ ВОПРОСЫ',
      heading: 'Главные вопросы о платформе',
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
            'ИИ переводит речь в текст и оценивает её по критериям CEFR. Произношение не оценивается. Оценка пока в бета-версии и ориентировочная, поэтому показывается с доверительным интервалом (например, ±4 балла).',
        },
        {
          id: 'faq-3',
          question: 'Можно ли начать без регистрации?',
          answer:
            'Короткий мини-тест и интерактивный пример на этой странице работают без регистрации. Для полного теста уровня (около 15 минут) нужно войти через Google или Telegram.',
        },
        {
          id: 'faq-4',
          question: 'Какие уровни CEFR поддерживаются?',
          answer:
            'Платформа охватывает уровни от A1 до C1. Наиболее детальные экзаменационные задания подготовлены для самых востребованных уровней B1 и B2.',
        },
        {
          id: 'faq-5',
          question: 'Работает ли платформа на обычном Android?',
          answer:
            'Да. Платформа работает в браузере телефона, устанавливать приложение не нужно. Если микрофон не работает, ответ для Sprechen можно напечатать.',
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
            'Сохранённые аудиозаписи автоматически удаляются через 30 дней. Вы также можете в любой момент удалить их сами на странице профиля.',
        },
        {
          id: 'faq-9',
          question: 'Есть ли на платформе Schreiben, Lesen и Hören?',
          answer:
            'Да, доступны все четыре экзаменационных модуля: голосовой ИИ Sprechen, проверка писем Schreiben с исправленной версией, а также тесты Lesen и Hören с экзаменационным лимитом прослушиваний.',
        },
        {
          id: 'faq-10',
          question: 'Как оплатить?',
          answer:
            'Вы переводите сумму на карту Uzcard или Humo (из любого банковского или платёжного приложения) и загружаете чек. После проверки чека тариф включается. Есть тарифы на 1 и на 3 месяца.',
        },
        {
          id: 'faq-11',
          question: 'Как работает возврат денег?',
          answer:
            'Действует правило возврата в течение 7 дней: если Premium вам не подошёл, напишите в поддержку в течение 7 дней с момента оплаты, и мы вернём полную сумму.',
        },
      ],
    },
    finalCta: {
      kicker: 'НАЧНИТЕ СЕЙЧАС',
      heading: 'Узнайте свой ориентировочный уровень немецкого за 15 минут',
      ctaLabel: 'Начать бесплатный тест уровня',
      note: 'Вход через Google или Telegram · Ориентировочная оценка, не официальный результат экзамена',
    },
    stickyMobileCta: 'Бесплатный мини-тест за 2 минуты →',
  },

  de: {
    personaSwitcherLabel: 'Für wen?',
    heroVariants: {
      teen: {
        pillLabel: 'Schüler (Du)',
        kicker: 'Goethe / telc / CEFR A1–B2 Format · Live-Training',
        headline: 'Angst vor Sprechen? Sprich dich erst mit der KI warm.',
        subtitle:
          'Trockenes Auswendiglernen war gestern. Sprich 24/7 live per Stimme mit 10 deutschen KI-Charakteren, festige Fehler mit Lernkarten und bereite dich auf Prüfungen im Format Goethe / telc / CEFR A1–B2 vor.',
        ctaPrimary: 'Gratis Mini-Test in 2 Minuten',
        ctaSecondary: 'Beispiel anhören',
        trustItems: [
          'Kostenlos',
          'Ohne Registrierung',
          '2 Minuten',
          'Richtwert, kein Zertifikat',
        ],
      },
      migrant: {
        pillLabel: 'Beruf / Visum (Sie)',
        kicker: 'Prüfungsvorbereitung für Visum & Ausbildung',
        headline: 'Der Prüfungstermin rückt näher, aber für Sprechen fehlt die Zeit?',
        subtitle:
          'Trockenes Pauken und Zeitmangel waren gestern. Trainieren Sie jederzeit per Stimme mit 10 deutschen KI-Charakteren am Smartphone, wiederholen Sie Fehler mit Lernkarten und bereiten Sie sich auf Prüfungen im Format Goethe / telc / CEFR A1–B2 vor.',
        ctaPrimary: 'Gratis Mini-Test in 2 Minuten',
        ctaSecondary: 'Live-Beispiel ansehen',
        trustItems: [
          'Ohne Registrierung',
          '2 Minuten',
          'Erklärungen auf Usbekisch & Russisch',
          'Richtwert, keine offizielle Prüfung',
        ],
      },
    },
    mobileAccordions: {
      formatsToggle: 'Prüfungsteile B1 / B2 & Dauer',
      methodologyToggle: 'Bewertung & 30-Tage-Datenschutz',
      faqShowMore: 'Weitere {n} Fragen anzeigen',
      faqShowLess: 'Weniger Fragen',
    },
    hero: {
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
    how: {
      kicker: 'SO FUNKTIONIERT ES',
      heading: 'In vier Schritten von der Antwort zur Korrektur',
      steps: [
        { title: 'Sprechen', detail: 'Beantworten Sie eine Aufgabe im Prüfungsformat per Stimme oder Text.' },
        { title: 'Text erhalten', detail: 'Ihre Antwort erscheint als Text mit Zeitstempeln.' },
        { title: 'Bewertung sehen', detail: 'Sie sehen ein geschätztes CEFR-Niveau und Punkte je Kriterium.' },
        { title: 'Verbessern', detail: 'Neben jedem Fehler stehen die richtige Form und eine kurze Erklärung.' },
      ],
    },
    demo: {
      kicker: 'INTERAKTIVES BEISPIEL',
      heading: 'So wird eine B1-Sprechen-Antwort analysiert',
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
        { label: 'Kohärenz & Flüssigkeit', score: 77 },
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
      kicker: 'PRÜFUNGSFORMATE',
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
      kicker: 'BEWERTUNG & DATENSCHUTZ',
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
          code: '02 · OFFENE GENAUIGKEIT',
          title: 'Beta-Version und Richtwert',
          body: 'Die Bewertung erscheint immer mit Konfidenzintervall (z. B. ±4 Punkte). Sie garantiert kein Prüfungsergebnis, sondern hilft, Fehler zu finden. Die Aussprache wird noch nicht bewertet.',
        },
        {
          code: '03 · 30-TAGE-LÖSCHFRIST',
          title: 'Automatische Löschung von Audio nach 30 Tagen',
          body: 'Gespeicherte Sprachaufnahmen dienen nur der Analyse und werden nach 30 Tagen automatisch gelöscht.',
        },
        {
          code: '04 · VOLLE KONTROLLE',
          title: 'Konto und Aufnahmen löschen',
          body: 'Aufnahmen und Konto können Sie jederzeit auf der Profilseite löschen.',
        },
      ],
    },
    pricing: {
      kicker: 'PREISE',
      heading: 'Klare und transparente Tarife',
      subtitle: 'Testen Sie zuerst kostenlos und wählen Sie bei Bedarf einen bezahlten Tarif.',
      paymentLabel: 'Zahlung: Überweisung auf Karte mit Beleg',
      refundPolicyTitle: '7 Tage Geld-zurück-Regelung',
      refundPolicyBody:
        'Falls der bezahlte Tarif nicht zu Ihnen passt, kontaktieren Sie uns innerhalb von 7 Tagen nach Zahlung — Sie erhalten den vollen Betrag zurück.',
    },
    faq: {
      kicker: 'HÄUFIGE FRAGEN',
      heading: 'Antworten auf die wichtigsten Fragen',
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
            'Die KI wandelt Ihre Sprache in Text um und bewertet nach CEFR-Kriterien. Die Aussprache wird nicht bewertet. Die Bewertung ist noch eine Beta-Version und ein Richtwert, deshalb wird sie mit Konfidenzintervall (z. B. ±4 Punkte) angezeigt.',
        },
        {
          id: 'faq-3',
          question: 'Kann ich ohne Registrierung starten?',
          answer:
            'Der kurze Mini-Test und das interaktive Beispiel auf dieser Seite funktionieren ohne Konto. Für den vollständigen Einstufungstest (ca. 15 Minuten) ist ein Login über Google oder Telegram nötig.',
        },
        {
          id: 'faq-4',
          question: 'Welche CEFR-Niveaus werden unterstützt?',
          answer:
            'Die Plattform unterstützt A1 bis C1, mit besonders tief ausgearbeiteten Prüfungsformaten für B1 und B2.',
        },
        {
          id: 'faq-5',
          question: 'Funktioniert die Plattform auf einfachen Android-Smartphones?',
          answer:
            'Ja. Die Plattform läuft im Browser des Smartphones, eine App ist nicht nötig. Falls das Mikrofon nicht funktioniert, können Sie die Sprechen-Antwort auch eintippen.',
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
            'Gespeicherte Audioaufnahmen werden nach 30 Tagen automatisch gelöscht. Sie können sie auch jederzeit selbst auf der Profilseite löschen.',
        },
        {
          id: 'faq-9',
          question: 'Gibt es neben Sprechen auch Schreiben, Lesen und Hören?',
          answer:
            'Ja, alle vier Module sind enthalten: KI-Sprechen, KI-Schreiben mit Korrekturfassung sowie Lesen- und Hören-Tests nach Prüfungsregeln.',
        },
        {
          id: 'faq-10',
          question: 'Wie kann ich bezahlen?',
          answer:
            'Sie überweisen den Betrag auf eine Uzcard- oder Humo-Karte (aus jeder Bank- oder Zahlungs-App) und laden den Beleg hoch. Nach der Prüfung wird der Tarif aktiviert. Es gibt Tarife für 1 und für 3 Monate.',
        },
        {
          id: 'faq-11',
          question: 'Wie funktioniert die Rückerstattung?',
          answer:
            'Innerhalb von 7 Tagen nach Zahlung können Sie eine vollständige Rückerstattung beim Support anfordern.',
        },
      ],
    },
    finalCta: {
      kicker: 'JETZT STARTEN',
      heading: 'Finden Sie in 15 Minuten Ihr geschätztes Deutschniveau heraus',
      ctaLabel: 'Kostenlosen Einstufungstest starten',
      note: 'Login über Google oder Telegram · Richtwert, kein offizielles Prüfungsergebnis',
    },
    stickyMobileCta: 'Gratis Mini-Test in 2 Minuten →',
  },
};
