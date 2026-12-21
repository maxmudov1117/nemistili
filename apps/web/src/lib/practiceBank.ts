export type PracticeLevel = 'A1' | 'A2' | 'B1' | 'B2';

export interface LesenQuestion {
  id: string;
  type: 'mc' | 'tf' | 'fill';
  promptDe: string;
  options?: Array<{ id: string; label: string }>;
  correctAnswer: string;
  explanationUz: string;
}

export interface LesenSet {
  id: string;
  level: PracticeLevel;
  index: string;
  title: string;
  category: string;
  passageDe: string;
  questions: LesenQuestion[];
  isNew?: boolean;
}

export interface HorenQuestion {
  id: string;
  type: 'mc' | 'tf';
  promptDe: string;
  options: Array<{ id: string; label: string }>;
  correctAnswer: string;
  explanationUz: string;
}

export interface HorenSet {
  id: string;
  level: PracticeLevel;
  index: string;
  title: string;
  speakerNote: string;
  audioScriptDe: string;
  maxReplays: number;
  questions: HorenQuestion[];
  isNew?: boolean;
}

export const LESEN_SETS: LesenSet[] = [
  // ── A1 (01–03) ──────────────────────────────────────────────────────────
  {
    id: 'lesen-a1-01',
    level: 'A1',
    index: '01',
    title: 'Hallo aus Berlin',
    category: 'Vorstellung',
    passageDe:
      'Hallo! Ich heiße Karim und komme aus Usbekistan. Jetzt wohne ich in Berlin. Ich bin 22 Jahre alt und lerne Deutsch in einem Kurs. Der Kurs ist von Montag bis Freitag von 9 Uhr bis 12 Uhr. Am Nachmittag trinke ich gern Tee und spiele Fußball mit Freunden.',
    questions: [
      {
        id: 'l-a1-01-q1',
        type: 'mc',
        promptDe: 'Wo wohnt Karim jetzt?',
        options: [
          { id: 'a', label: 'In Berlin' },
          { id: 'b', label: 'In Hamburg' },
          { id: 'c', label: 'In Köln' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Matnda «Jetzt wohne ich in Berlin» deb yozilgan.',
      },
      {
        id: 'l-a1-01-q2',
        type: 'tf',
        promptDe: 'Der Deutschkurs beginnt um 9 Uhr.',
        correctAnswer: 'richtig',
        explanationUz: 'Kurs soat 9:00 dan 12:00 gacha davom etadi.',
      },
      {
        id: 'l-a1-01-q3',
        type: 'fill',
        promptDe: 'Ergänzen Sie: Karim ___ gern Tee.',
        correctAnswer: 'trinkt',
        explanationUz: '«er/es/sie» bilan «trinken» fe’li «trinkt» bo‘ladi.',
      },
    ],
  },
  {
    id: 'lesen-a1-02',
    level: 'A1',
    index: '02',
    title: 'Im Supermarkt',
    category: 'Einkaufen',
    passageDe:
      'Der Supermarkt „Frisch“ in der Bahnhofstraße ist von Montag bis Samstag von 8:00 bis 20:00 Uhr geöffnet. Am Sonntag ist der Laden geschlossen. Heute gibt es Äpfel und Brot im Angebot: Ein Kilo Äpfel kostet zwei Euro und ein Brot kostet ein Euro fünfzig.',
    questions: [
      {
        id: 'l-a1-02-q1',
        type: 'tf',
        promptDe: 'Man kann am Sonntag im Supermarkt einkaufen.',
        correctAnswer: 'falsch',
        explanationUz: 'Yakshanba kuni do‘kon yopiq («geschlossen»).',
      },
      {
        id: 'l-a1-02-q2',
        type: 'mc',
        promptDe: 'Wie viel kostet ein Kilo Äpfel?',
        options: [
          { id: 'a', label: '1,50 Euro' },
          { id: 'b', label: '2,00 Euro' },
          { id: 'c', label: '3,00 Euro' },
        ],
        correctAnswer: 'b',
        explanationUz: '1 kg olma 2 yevro turadi («zwei Euro»).',
      },
    ],
  },
  {
    id: 'lesen-a1-03',
    level: 'A1',
    index: '03',
    title: 'Einladung zum Geburtstag',
    category: 'Freizeit',
    passageDe:
      'Liebe Anna, am Samstag habe ich Geburtstag! Ich mache eine kleine Party zu Hause in der Bergstraße 14. Wir beginnen um 17 Uhr. Es gibt Pizza, Salat und Kuchen. Bitte ruf mich an, ob du kommen kannst! Liebe Grüße, Tim',
    questions: [
      {
        id: 'l-a1-03-q1',
        type: 'mc',
        promptDe: 'Wann beginnt die Party?',
        options: [
          { id: 'a', label: 'Um 14 Uhr' },
          { id: 'b', label: 'Um 17 Uhr' },
          { id: 'c', label: 'Um 20 Uhr' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Bayram soat 17:00 da boshlanadi.',
      },
      {
        id: 'l-a1-03-q2',
        type: 'tf',
        promptDe: 'Die Party findet in einem Restaurant statt.',
        correctAnswer: 'falsch',
        explanationUz: 'Tim bayramni uyda («zu Hause») o‘tkazadi.',
      },
    ],
  },

  // ── A2 (01–03) ──────────────────────────────────────────────────────────
  {
    id: 'lesen-a2-01',
    level: 'A2',
    index: '01',
    title: 'Mein neuer Deutschkurs',
    category: 'Lernen',
    passageDe:
      'Seit einem Monat besuche ich einen A2-Abendkurs an der Volkshochschule. Der Unterricht findet zweimal pro Woche statt, am Dienstag und am Donnerstag von 18 bis 20 Uhr. In meiner Gruppe sind zwölf Personen aus acht Ländern. Unsere Lehrerin erklärt die Grammatik sehr gut, und wir sprechen viel zusammen.',
    questions: [
      {
        id: 'l-a2-01-q1',
        type: 'mc',
        promptDe: 'Wie oft findet der Kurs pro Woche statt?',
        options: [
          { id: 'a', label: 'Einmal pro Woche' },
          { id: 'b', label: 'Zweimal pro Woche' },
          { id: 'c', label: 'Fünfmal pro Woche' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Seshanba va payshanba — haftasiga ikki marta («zweimal pro Woche»).',
      },
      {
        id: 'l-a2-01-q2',
        type: 'tf',
        promptDe: 'Alle Teilnehmenden kommen aus demselben Land.',
        correctAnswer: 'falsch',
        explanationUz: 'Guruhda 8 ta mamlakatdan («aus acht Ländern») o‘quvchilar bor.',
      },
    ],
  },
  {
    id: 'lesen-a2-02',
    level: 'A2',
    index: '02',
    title: 'Wochenendausflug mit dem Zug',
    category: 'Reisen',
    passageDe:
      'Letztes Wochenende bin ich mit meiner Schwester nach Potsdam gefahren. Wir sind früh um acht Uhr am Bahnhof losgefahren. Das Wetter war sonnig, deshalb sind wir lange im Park Sanssouci spazieren gegangen. Zu Mittag haben wir in einem kleinen Café Suppe und Kuchen gegessen.',
    questions: [
      {
        id: 'l-a2-02-q1',
        type: 'mc',
        promptDe: 'Warum sind sie lange im Park spazieren gegangen?',
        options: [
          { id: 'a', label: 'Weil das Wetter sonnig war' },
          { id: 'b', label: 'Weil der Zug kaputt war' },
          { id: 'c', label: 'Weil alle Cafés geschlossen waren' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Ob-havo quyoshli bo‘lgani uchun («Das Wetter war sonnig, deshalb...»).',
      },
      {
        id: 'l-a2-02-q2',
        type: 'fill',
        promptDe: 'Ergänzen Sie: Letztes Wochenende ___ ich nach Potsdam gefahren.',
        correctAnswer: 'bin',
        explanationUz: '«fahren» harakat fe’li Perfektda «sein» bilan tuslanadi: «bin gefahren».',
      },
    ],
  },
  {
    id: 'lesen-a2-03',
    level: 'A2',
    index: '03',
    title: 'Die neue Wohnung',
    category: 'Wohnen',
    passageDe:
      'Familie Alimov hat eine neue Drei-Zimmer-Wohnung gefunden. Sie liegt im zweiten Stock und hat einen kleinen Balkon. Die Miete beträgt 750 Euro inklusive Nebenkosten. Der Kindergarten für die Kinder ist nur fünf Minuten zu Fuß entfernt, was für die Eltern sehr praktisch ist.',
    questions: [
      {
        id: 'l-a2-03-q1',
        type: 'mc',
        promptDe: 'In welchem Stock liegt die Wohnung?',
        options: [
          { id: 'a', label: 'Im Erdgeschoss' },
          { id: 'b', label: 'Im zweiten Stock' },
          { id: 'c', label: 'Im fünften Stock' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Kvartira 2-qavatda («im zweiten Stock») joylashgan.',
      },
      {
        id: 'l-a2-03-q2',
        type: 'tf',
        promptDe: 'Der Kindergarten ist weit von der Wohnung entfernt.',
        correctAnswer: 'falsch',
        explanationUz: 'Bolalar bog‘chasi piyoda faqat 5 daqiqalik masofada.',
      },
    ],
  },

  // ── B1 (01–08) ──────────────────────────────────────────────────────────
  {
    id: 'lesen-b1-01',
    level: 'B1',
    index: '01',
    title: 'Deutschlandticket im Alltag',
    category: 'Verkehr',
    passageDe:
      'Immer mehr Berufstätige in Deutschland nutzen öffentliche Verkehrsmittel, obwohl die Fahrpreise in einigen Städten gestiegen sind. Durch das Deutschlandticket können Pendler bundesweit alle Regionalzüge, Busse und Straßenbahnen nutzen. Fernzüge wie der ICE oder IC sind darin jedoch nicht enthalten. Das Ticket gilt als monatliches Abo, das man rechtzeitig bis zum Zehnten des Monats kündigen kann, wenn man es nicht mehr braucht.',
    questions: [
      {
        id: 'l-b1-01-q1',
        type: 'mc',
        promptDe: 'Welche Verkehrsmittel sind im Deutschlandticket NICHT enthalten?',
        options: [
          { id: 'a', label: 'Regionalzüge und Straßenbahnen' },
          { id: 'b', label: 'Fernzüge wie der ICE oder IC' },
          { id: 'c', label: 'Städtische Busse' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Matnda «Fernzüge wie der ICE oder IC sind darin jedoch nicht enthalten» deb aniq yozilgan.',
      },
      {
        id: 'l-b1-01-q2',
        type: 'tf',
        promptDe: 'Man kann das Deutschlandticket nur in einer einzigen Stadt benutzen.',
        correctAnswer: 'falsch',
        explanationUz: '«bundesweit» so‘zi butun Germaniya bo‘ylab amal qilishini bildiradi.',
      },
      {
        id: 'l-b1-01-q3',
        type: 'fill',
        promptDe: 'Ergänzen Sie die Konjunktion: Sie fährt Fahrrad, ___ es heute stark regnet.',
        correctAnswer: 'obwohl',
        explanationUz: 'Qarama-qarshi ma’no beruvchi ergash gap bog‘lovchisi: «obwohl» (garchi ... bo‘lsa ham).',
      },
    ],
  },
  {
    id: 'lesen-b1-02',
    level: 'B1',
    index: '02',
    title: 'Mietvertrag & Nebenkosten',
    category: 'Wohnen',
    passageDe:
      'Wenn man in Deutschland eine Wohnung mietet, bezahlt man neben der Kaltmiete meistens auch sogenannte Nebenkosten. Dazu gehören Wasser, Müllabfuhr, Hausreinigung und oft die Heizung. Strom und Internet muss der Mieter dagegen in den meisten Fällen selbst anmelden und separat bezahlen. Einmal im Jahr erhält man eine Nebenkostenabrechnung. Wenn man zu viel vorausgezahlt hat, bekommt man Geld zurück.',
    questions: [
      {
        id: 'l-b1-02-q1',
        type: 'mc',
        promptDe: 'Was muss der Mieter meistens selbst anmelden?',
        options: [
          { id: 'a', label: 'Müllabfuhr und Hausreinigung' },
          { id: 'b', label: 'Strom und Internet' },
          { id: 'c', label: 'Kaltmiete und Wasser' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Matnda elektr (Strom) va internetni ijarachi o‘zi alohida ulashi va to‘lashi aytilgan.',
      },
      {
        id: 'l-b1-02-q2',
        type: 'tf',
        promptDe: 'Die Nebenkostenabrechnung kommt einmal pro Monat.',
        correctAnswer: 'falsch',
        explanationUz: '«Einmal im Jahr» — Nebenkosten hisob-kitobi yiliga bir marta keladi.',
      },
      {
        id: 'l-b1-02-q3',
        type: 'mc',
        promptDe: 'Was passiert, wenn man zu viele Nebenkosten vorausgezahlt hat?',
        options: [
          { id: 'a', label: 'Man bekommt das zu viel gezahlte Geld zurück.' },
          { id: 'b', label: 'Der Mietvertrag wird sofort gekündigt.' },
          { id: 'c', label: 'Die Kaltmiete wird verdoppelt.' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Ortiqcha to‘langan mablag‘ qaytarib beriladi («bekommt man Geld zurück»).',
      },
    ],
  },
  {
    id: 'lesen-b1-03',
    level: 'B1',
    index: '03',
    title: 'Arzttermin & Krankenkasse',
    category: 'Gesundheit',
    passageDe:
      'Wer in Deutschland arbeitet oder studiert, ist gesetzlich oder privat krankenversichert. Wenn man krank ist, geht man zuerst zum Hausarzt. Für Fachärzte wie Orthopäden oder Augenärzte braucht man oft eine Überweisung, aber nicht immer. Vergessen Sie beim Termin nicht Ihre Gesundheitskarte! Falls Sie einen vereinbarten Termin nicht wahrnehmen können, sollten Sie spätestens 24 Stunden vorher absagen.',
    questions: [
      {
        id: 'l-b1-03-q1',
        type: 'mc',
        promptDe: 'Was sollte man zum Arzttermin unbedingt mitbringen?',
        options: [
          { id: 'a', label: 'Den Mietvertrag' },
          { id: 'b', label: 'Die Gesundheitskarte' },
          { id: 'c', label: 'Das Deutschlandticket' },
        ],
        correctAnswer: 'b',
        explanationUz: '«Vergessen Sie beim Termin nicht Ihre Gesundheitskarte!» — tibbiy sug‘urta kartasini olish shart.',
      },
      {
        id: 'l-b1-03-q2',
        type: 'tf',
        promptDe: 'Man braucht für jeden Facharzt immer eine Überweisung.',
        correctAnswer: 'falsch',
        explanationUz: 'Matnda «oft ..., aber nicht immer» (ko‘pincha, lekin har doim emas) deyilgan.',
      },
      {
        id: 'l-b1-03-q3',
        type: 'mc',
        promptDe: 'Wann sollte man einen Termin absagen, wenn man nicht kommen kann?',
        options: [
          { id: 'a', label: 'Mindestens 24 Stunden vorher' },
          { id: 'b', label: 'Eine Stunde nach dem Termin' },
          { id: 'c', label: 'Eine Woche danach' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Uchrashuvga kela olmasangiz, kamida 24 soat oldin bekor qilish kerak.',
      },
    ],
  },
  {
    id: 'lesen-b1-04',
    level: 'B1',
    index: '04',
    title: 'Ehrenamt im Verein',
    category: 'Gesellschaft',
    passageDe:
      'In Deutschland engagieren sich viele Menschen freiwillig in einem Verein, ohne Geld dafür zu bekommen. Dieses Engagement heißt Ehrenamt. Manche helfen im Sportverein als Trainer, andere unterstützen ältere Nachbarn beim Einkaufen oder arbeiten bei der Freiwilligen Feuerwehr. Ein Ehrenamt ist auch für Neuankömmlinge eine großartige Chance, schnell neue Kontakte zu knüpfen und Deutsch im Alltag zu sprechen.',
    questions: [
      {
        id: 'l-b1-04-q1',
        type: 'tf',
        promptDe: 'Für ein Ehrenamt erhält man ein hohes monatliches Gehalt.',
        correctAnswer: 'falsch',
        explanationUz: '«ohne Geld dafür zu bekommen» — ko‘ngilli faoliyat uchun pul olinmaydi.',
      },
      {
        id: 'l-b1-04-q2',
        type: 'mc',
        promptDe: 'Warum ist ein Ehrenamt für Neuankömmlinge besonders nützlich?',
        options: [
          { id: 'a', label: 'Man bekommt sofort eine kostenlose Wohnung.' },
          { id: 'b', label: 'Man lernt neue Leute kennen und übt Deutsch.' },
          { id: 'c', label: 'Man muss keine Steuern mehr bezahlen.' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Yangi tanishlar orttirish va kundalik nemis tilini amalda qo‘llash uchun juda qulay imkoniyat.',
      },
      {
        id: 'l-b1-04-q3',
        type: 'fill',
        promptDe: 'Ergänzen Sie: Freiwillige helfen oft anderen, ___ Geld dafür zu bekommen.',
        correctAnswer: 'ohne',
        explanationUz: '«ohne ... zu + Infinitiv» — ...masdan degan ma’no beradi.',
      },
    ],
  },
  {
    id: 'lesen-b1-05',
    level: 'B1',
    index: '05',
    title: 'Sprachkurs & Bibliothek',
    category: 'Bildung',
    passageDe:
      'Die Stadtbibliothek bietet nicht nur Bücher, sondern auch ruhige Lernplätze, kostenloses WLAN und spezielle Lehrbücher für telc- und Goethe-Prüfungen. Mit einem Bibliotheksausweis können Erwachsene bis zu vier Wochen lang Medien ausleihen. Wer einen B1- oder B2-Kurs besucht, erhält den Ausweis oft zum halben Preis. Eine Verlängerung der Leihfrist ist bequem online möglich, solange niemand das Buch reserviert hat.',
    questions: [
      {
        id: 'l-b1-05-q1',
        type: 'mc',
        promptDe: 'Wie lange darf man Medien normalerweise ausleihen?',
        options: [
          { id: 'a', label: 'Bis zu zwei Tage' },
          { id: 'b', label: 'Bis zu vier Wochen' },
          { id: 'c', label: 'Ein ganzes Jahr' },
        ],
        correctAnswer: 'b',
        explanationUz: '«bis zu vier Wochen lang» — 4 haftagacha ijaraga olish mumkin.',
      },
      {
        id: 'l-b1-05-q2',
        type: 'tf',
        promptDe: 'Man kann ein Buch auch dann verlängern, wenn es jemand anderes reserviert hat.',
        correctAnswer: 'falsch',
        explanationUz: '«solange niemand das Buch reserviert hat» — faqat hech kim band qilmagan bo‘lsa uzaytirish mumkin.',
      },
      {
        id: 'l-b1-05-q3',
        type: 'mc',
        promptDe: 'Welchen Vorteil haben Kursteilnehmer auf B1/B2-Niveau?',
        options: [
          { id: 'a', label: 'Sie zahlen oft nur den halben Preis für den Ausweis.' },
          { id: 'b', label: 'Sie dürfen Bücher für immer behalten.' },
          { id: 'c', label: 'Sie bekommen kostenlose Laptops geschenkt.' },
        ],
        correctAnswer: 'a',
        explanationUz: 'B1 yoki B2 kursi o‘quvchilari kutubxona guvohnomasini ko‘pincha yarim narxda olishadi.',
      },
    ],
  },
  {
    id: 'lesen-b1-06',
    level: 'B1',
    index: '06',
    title: 'Bahnreise & Verspätung',
    category: 'Reisen',
    passageDe:
      'Letzten Freitag wollte Miriam mit dem Zug von Köln nach Hamburg fahren. Wegen einer technischen Störung hatte der Zug jedoch über eine Stunde Verspätung. Zum Glück hatte Miriam die Bahn-App auf ihrem Handy installiert. Dort sah sie sofort, dass die Zugbindung aufgehoben war und sie einen früheren Anschlusszug nehmen konnte. Bei einer Verspätung ab 60 Minuten am Zielort hat man außerdem Anspruch auf eine Teilrückerstattung.',
    questions: [
      {
        id: 'l-b1-06-q1',
        type: 'mc',
        promptDe: 'Warum war Miriams Zug verspätet?',
        options: [
          { id: 'a', label: 'Wegen starken Schneefalls' },
          { id: 'b', label: 'Wegen einer technischen Störung' },
          { id: 'c', label: 'Weil Miriam zu spät am Bahnhof war' },
        ],
        correctAnswer: 'b',
        explanationUz: '«Wegen einer technischen Störung» — texnik nosozlik tufayli kechikish bo‘lgan.',
      },
      {
        id: 'l-b1-06-q2',
        type: 'tf',
        promptDe: 'Ab 60 Minuten Verspätung kann man einen Teil des Ticketpreises zurückbekommen.',
        correctAnswer: 'richtig',
        explanationUz: 'Matnning oxirgi jumlasida bu huquq aniq ko‘rsatilgan.',
      },
      {
        id: 'l-b1-06-q3',
        type: 'fill',
        promptDe: 'Ergänzen Sie: ___ einer Störung hat der Zug heute Verspätung.',
        correctAnswer: 'Wegen',
        explanationUz: 'Sabab bildiruvchi Genitiv predlogi: «wegen» (... tufayli).',
      },
    ],
  },
  {
    id: 'lesen-b1-07',
    level: 'B1',
    index: '07',
    title: 'Nachbarschaftshilfe im Haus',
    category: 'Alltag',
    passageDe:
      'Im Mehrfamilienhaus von Familie Yilmaz hängt seit März ein neues schwarzes Brett im Flur. Dort können Nachbarn kleine Zettel anbringen, wenn sie Hilfe brauchen oder etwas anbieten möchten. Frau Schneider leiht zum Beispiel gern ihre Bohrmaschine aus, und der Student Lukas hilft abends beim Einrichten von Smartphones. So ist die Atmosphäre im Haus deutlich freundlicher geworden, und niemand fühlt sich mehr allein.',
    questions: [
      {
        id: 'l-b1-07-q1',
        type: 'mc',
        promptDe: 'Wofür ist das schwarze Brett im Flur gedacht?',
        options: [
          { id: 'a', label: 'Für Nachbarschaftsangebote und Hilfegesuche' },
          { id: 'b', label: 'Nur für Rechnungen der Hausverwaltung' },
          { id: 'c', label: 'Für Werbung aus dem Supermarkt' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Qo‘shnilar yordam so‘rash yoki o‘z xizmatini taklif qilish uchun e’lon qoldirishadi.',
      },
      {
        id: 'l-b1-07-q2',
        type: 'tf',
        promptDe: 'Seit es das schwarze Brett gibt, ist das Verhältnis im Haus kälter geworden.',
        correctAnswer: 'falsch',
        explanationUz: '«deutlich freundlicher geworden» — munosabatlar ancha samimiyroq bo‘lgan.',
      },
      {
        id: 'l-b1-07-q3',
        type: 'mc',
        promptDe: 'Wobei hilft Lukas seinen Nachbarn?',
        options: [
          { id: 'a', label: 'Beim Streichen der Wände' },
          { id: 'b', label: 'Beim Einrichten von Smartphones' },
          { id: 'c', label: 'Beim Gießen der Blumen im Urlaub' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Lukas smartfonlarni sozlashda yordam beradi.',
      },
    ],
  },
  {
    id: 'lesen-b1-08',
    level: 'B1',
    index: '08',
    title: 'Gesunde Ernährung im Büro',
    category: 'Arbeit & Gesundheit',
    passageDe:
      'Viele Angestellte essen in der Mittagspause schnell etwas vom Bäcker oder bestellen Fast Food an den Schreibtisch. Ernährungsexperten raten jedoch, sich mindestens 20 Minuten Zeit zu nehmen und abseits vom Computer zu essen. Wer sein Essen am Abend vorher selbst vorbereitet, spart nicht nur Geld, sondern kann auch besser kontrollieren, wie viel Zucker und Salz im Gericht steckt.',
    questions: [
      {
        id: 'l-b1-08-q1',
        type: 'mc',
        promptDe: 'Was empfehlen Experten für die Mittagspause?',
        options: [
          { id: 'a', label: 'Direkt während der Arbeit am Laptop zu essen' },
          { id: 'b', label: 'Sich mindestens 20 Minuten Zeit abseits vom Computer zu nehmen' },
          { id: 'c', label: 'Die Mittagspause komplett auszulassen' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Mutaxassislar kompyuterdan uzoqroqda kamida 20 daqiqa vaqt ajratib ovqatlanishni maslahat berishadi.',
      },
      {
        id: 'l-b1-08-q2',
        type: 'tf',
        promptDe: 'Selbst vorbereitetes Essen ist meistens teurer als Fast Food.',
        correctAnswer: 'falsch',
        explanationUz: '«spart nicht nur Geld» — o‘zi tayyorlangan ovqat pulni tejaydi.',
      },
      {
        id: 'l-b1-08-q3',
        type: 'mc',
        promptDe: 'Was kann man beim eigenen Essen besser kontrollieren?',
        options: [
          { id: 'a', label: 'Die Menge an Zucker und Salz' },
          { id: 'b', label: 'Die Dauer des Arbeitswegs' },
          { id: 'c', label: 'Die Temperatur im Büro' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Taomdagi shakar va tuz miqdorini yaxshiroq nazorat qilish mumkin.',
      },
    ],
  },

  // ── B2 (01–08) ──────────────────────────────────────────────────────────
  {
    id: 'lesen-b2-01',
    level: 'B2',
    index: '01',
    title: 'Homeoffice & Präsenzpflicht',
    category: 'Arbeitswelt',
    passageDe:
      'Nach dem Boom mobiler Arbeit diskutieren zahlreiche Unternehmen derzeit über eine Rückkehr zur Präsenzpflicht. Während Befürworter argumentieren, dass spontaner Austausch und Teamkultur vor Ort unverzichtbar seien, weisen Kritiker darauf hin, dass ein Großteil der Fachkräfte flexible Arbeitsmodelle mittlerweile als entscheidendes Kriterium bei der Jobwahl betrachtet. Viele Firmen setzen daher auf hybride Konzepte mit zwei bis drei Präsenztagen pro Woche.',
    questions: [
      {
        id: 'l-b2-01-q1',
        type: 'mc',
        promptDe: 'Welches Argument führen Befürworter der Präsenzpflicht an?',
        options: [
          { id: 'a', label: 'Niedrigere Mietkosten für Bürogebäude' },
          { id: 'b', label: 'Besseren spontanen Austausch und stärkere Teamkultur' },
          { id: 'c', label: 'Schnellere Bewerbungsprozesse für Praktikanten' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Ofis tarafdorlari jonli fikr almashuv va jamoa madaniyatini muhim deb hisoblashadi.',
      },
      {
        id: 'l-b2-01-q2',
        type: 'tf',
        promptDe: 'Flexible Arbeitsmodelle spielen für Fachkräfte bei der Jobwahl kaum eine Rolle.',
        correctAnswer: 'falsch',
        explanationUz: '«als entscheidendes Kriterium» — hal qiluvchi mezonlardan biri hisoblanadi.',
      },
      {
        id: 'l-b2-01-q3',
        type: 'mc',
        promptDe: 'Welchen Kompromiss wählen viele Unternehmen?',
        options: [
          { id: 'a', label: 'Hybride Modelle mit zwei bis drei Tagen im Büro' },
          { id: 'b', label: 'Komplette Abschaffung aller Computer' },
          { id: 'c', label: 'Ausschließlich Wochenendarbeit vor Ort' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Haftasiga 2–3 kun ofisda ishlashni nazarda tutuvchi gibrid model tanlanmoqda.',
      },
    ],
  },
  {
    id: 'lesen-b2-02',
    level: 'B2',
    index: '02',
    title: 'Künstliche Intelligenz im Beruf',
    category: 'Technologie',
    passageDe:
      'Künstliche Intelligenz verändert den Arbeitsmarkt grundlegend, doch Experten warnen vor pauschalen Zukunftsängsten. Zwar werden repetitive Tätigkeiten wie Dateneingabe oder einfache Textentwürfe zunehmend automatisiert, gleichzeitig entstehen jedoch neue Berufsfelder rund um Datenanalyse, Ethik und Qualitätskontrolle. Entscheidend ist laut einer aktuellen Studie, dass Beschäftigte kontinuierlich weitergebildet werden, um KI-Werkzeuge kritisch und verantwortungsvoll einzusetzen.',
    questions: [
      {
        id: 'l-b2-02-q1',
        type: 'mc',
        promptDe: 'Welche Aufgaben werden laut Text am stärksten automatisiert?',
        options: [
          { id: 'a', label: 'Ethische Bewertungen komplexer Konflikte' },
          { id: 'b', label: 'Repetitive Tätigkeiten wie Dateneingabe' },
          { id: 'c', label: 'Persönliche Beratung in Krisensituationen' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Takrorlanuvchi (repetitive) ishlar, masalan ma’lumot kiritish avtomatlashtirilmoqda.',
      },
      {
        id: 'l-b2-02-q2',
        type: 'tf',
        promptDe: 'Die Studie empfiehlt, KI-Systeme ohne jede Kontrolle einzusetzen.',
        correctAnswer: 'falsch',
        explanationUz: '«kritisch und verantwortungsvoll» — tanqidiy va mas’uliyatli yondashish zarur.',
      },
      {
        id: 'l-b2-02-q3',
        type: 'fill',
        promptDe: 'Ergänzen Sie: ___ viele Routinetätigkeiten verschwinden, entstehen zugleich neue Berufe.',
        correctAnswer: 'obwohl',
        explanationUz: 'Qarama-qarshi ma’noli B2 bog‘lovchi: «obwohl».',
      },
    ],
  },
  {
    id: 'lesen-b2-03',
    level: 'B2',
    index: '03',
    title: 'Reparaturrecht & Nachhaltigkeit',
    category: 'Umwelt',
    passageDe:
      'Immer mehr Verbraucherinnen und Verbraucher ärgern sich über Elektrogeräte, die kurz nach Ablauf der Garantie defekt sind. Mit neuen europäischen Regeln zum sogenannten Recht auf Reparatur sollen Hersteller künftig verpflichtet werden, Ersatzteile zu angemessenen Preisen bereitzustellen und Geräte leichter reparierbar zu konstruieren. Ziel ist es, Elektroschrott deutlich zu reduzieren und eine ressourcenschonende Kreislaufwirtschaft zu fördern.',
    questions: [
      {
        id: 'l-b2-03-q1',
        type: 'mc',
        promptDe: 'Wozu sollen Hersteller künftig verpflichtet werden?',
        options: [
          { id: 'a', label: 'Alle Geräte nach zwei Jahren kostenlos zu ersetzen' },
          { id: 'b', label: 'Ersatzteile zu fairen Preisen anzubieten' },
          { id: 'c', label: 'Nur noch Produkte ohne Garantie zu verkaufen' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Ehtiyot qismlarni maqbul narxlarda taqdim etish majburiyati kiritilmoqda.',
      },
      {
        id: 'l-b2-03-q2',
        type: 'tf',
        promptDe: 'Das neue Gesetz soll dazu beitragen, weniger Elektroschrott zu produzieren.',
        correctAnswer: 'richtig',
        explanationUz: '«Elektroschrott deutlich zu reduzieren» — maqsad elektron chiqindilarni kamaytirish.',
      },
      {
        id: 'l-b2-03-q3',
        type: 'mc',
        promptDe: 'Was bedeutet „Kreislaufwirtschaft“ im Kontext des Textes?',
        options: [
          { id: 'a', label: 'Ein System, das Ressourcen schont und Produkte länger nutzbar macht' },
          { id: 'b', label: 'Der tägliche Verkauf neuer Einwegprodukte' },
          { id: 'c', label: 'Ein Rabattsystem für Online-Shops' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Aylanma iqtisodiyot — resurslarni tejash va mahsulotlarni uzoqroq ishlatish tizimi.',
      },
    ],
  },
  {
    id: 'lesen-b2-04',
    level: 'B2',
    index: '04',
    title: 'Lebenslanges Lernen',
    category: 'Bildung',
    passageDe:
      'Ein abgeschlossenes Studium oder eine Berufsausbildung reicht heute selten für das gesamte Erwerbsleben aus. Durch den technologischen Wandel gewinnen modulare Zertifikate und berufsbegleitende Weiterbildungen erheblich an Bedeutung. Einige Bundesländer bieten Arbeitnehmern sogar Bildungsurlaub an – bezahlte freie Tage pro Jahr, die gezielt für anerkannte Sprach-, IT- oder Managementkurse genutzt werden dürfen.',
    questions: [
      {
        id: 'l-b2-04-q1',
        type: 'mc',
        promptDe: 'Was versteht man unter „Bildungsurlaub“?',
        options: [
          { id: 'a', label: 'Unbezahlte Pausen zwischen zwei Jobs' },
          { id: 'b', label: 'Bezahlte freie Tage für anerkannte Weiterbildungskurse' },
          { id: 'c', label: 'Pflichturlaub für Lehrkräfte im Sommer' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Tan olingan kurslarda o‘qish uchun beriladigan maoshli qo‘shimcha ta’til kunlari.',
      },
      {
        id: 'l-b2-04-q2',
        type: 'tf',
        promptDe: 'Ein einmaliger Abschluss genügt laut Text für das ganze Berufsleben.',
        correctAnswer: 'falsch',
        explanationUz: '«reicht heute selten ... aus» — bugungi kunda bitta diplom kamdan-kam hollarda yetarli bo‘ladi.',
      },
      {
        id: 'l-b2-04-q3',
        type: 'mc',
        promptDe: 'Welche Kurse werden im Text als Beispiel genannt?',
        options: [
          { id: 'a', label: 'Sprach-, IT- und Managementkurse' },
          { id: 'b', label: 'Nur Koch- und Tanzkurse' },
          { id: 'c', label: 'Ausschließlich Fahrschulkurse' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Til, IT va menejment kurslari misol sifatida keltirilgan.',
      },
    ],
  },
  {
    id: 'lesen-b2-05',
    level: 'B2',
    index: '05',
    title: 'Verkehrswende in Großstädten',
    category: 'Gesellschaft',
    passageDe:
      'In vielen europäischen Metropolen werden Parkplätze zugunsten breiterer Radwege und begrünter Aufenthaltsflächen umgewandelt. Stadtplaner versprechen sich davon weniger Lärm, sauberere Luft und eine höhere Lebensqualität. Einzelhändler reagieren jedoch gespalten: Während Cafés und Buchläden oft von der steigenden Zahl an Fußgängern profitieren, befürchten manche Geschäfte mit schweren Waren Umsatzrückgänge durch fehlende Zufahrten.',
    questions: [
      {
        id: 'l-b2-05-q1',
        type: 'mc',
        promptDe: 'Wie bewerten Einzelhändler die Umgestaltung der Innenstädte?',
        options: [
          { id: 'a', label: 'Alle sind uneingeschränkt dagegen.' },
          { id: 'b', label: 'Sie reagieren unterschiedlich, je nach Branche.' },
          { id: 'c', label: 'Es ist ihnen völlig gleichgültig.' },
        ],
        correctAnswer: 'b',
        explanationUz: '«gespalten» — turlicha munosabat: kafe/kitob do‘konlari foyda ko‘rsa, og‘ir tovar sotuvchilar xavotirda.',
      },
      {
        id: 'l-b2-05-q2',
        type: 'tf',
        promptDe: 'Cafés profitieren laut Text häufig von mehr Fußgängern.',
        correctAnswer: 'richtig',
        explanationUz: 'Matnda bu fikr to‘g‘ridan-to‘g‘ri tasdiqlangan.',
      },
      {
        id: 'l-b2-05-q3',
        type: 'mc',
        promptDe: 'Was erhoffen sich Stadtplaner von weniger Autoverkehr?',
        options: [
          { id: 'a', label: 'Weniger Lärm und bessere Luftqualität' },
          { id: 'b', label: 'Teurere Fahrradhelme' },
          { id: 'c', label: 'Mehr Parkhäuser im Zentrum' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Kamroq shovqin, tozaroq havo va yuqoriroq hayot sifati kutilmoqda.',
      },
    ],
  },
  {
    id: 'lesen-b2-06',
    level: 'B2',
    index: '06',
    title: 'Wohnungsmarkt in Metropolen',
    category: 'Wirtschaft',
    passageDe:
      'In Städten wie München, Berlin oder Frankfurt übersteigt die Nachfrage nach bezahlbarem Wohnraum das Angebot bei Weitem. Hohe Zinsen und steigende Baukosten bremsen zudem den Neubau. Als Reaktion darauf diskutiert die Politik über Mietpreisbremsen, soziale Wohnungsbauförderung und die Umwandlung leerstehender Büroflächen in kompakte Apartments. Ökonomen betonen jedoch, dass ohne langfristige Anreize für den Neubau keine dauerhafte Entspannung zu erwarten ist.',
    questions: [
      {
        id: 'l-b2-06-q1',
        type: 'mc',
        promptDe: 'Was bremst derzeit den Bau neuer Wohnungen?',
        options: [
          { id: 'a', label: 'Sinkende Nachfrage der Bevölkerung' },
          { id: 'b', label: 'Hohe Zinsen und steigende Baukosten' },
          { id: 'c', label: 'Ein generelles Bauverbot in Städten' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Yuqori foiz stavkalari va qurilish xarajatlarining oshishi yangi uylar qurilishini sekinlashtirmoqda.',
      },
      {
        id: 'l-b2-06-q2',
        type: 'tf',
        promptDe: 'Ökonomen glauben, dass Mietpreisbremsen allein das Problem dauerhaft lösen.',
        correctAnswer: 'falsch',
        explanationUz: 'Uzoq muddatli qurilish rag‘batlarisiz barqaror yengillik bo‘lmasligi ta’kidlangan.',
      },
      {
        id: 'l-b2-06-q3',
        type: 'mc',
        promptDe: 'Welche alternative Nutzung wird im Text genannt?',
        options: [
          { id: 'a', label: 'Leerstehende Büros in Apartments umzuwandeln' },
          { id: 'b', label: 'Parks in Parkplätze umzuwandeln' },
          { id: 'c', label: 'Schulen zu schließen' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Bo‘sh turgan ofis binolarini ixcham kvartiralarga aylantirish taklif qilinmoqda.',
      },
    ],
  },
  {
    id: 'lesen-b2-07',
    level: 'B2',
    index: '07',
    title: 'Digitale Verwaltung (E-Government)',
    category: 'Digitalisierung',
    passageDe:
      'Lange Wartezeiten auf dem Bürgeramt gehören zu den häufigsten Kritikpunkten an der öffentlichen Verwaltung. Durch die Digitalisierung von Anträgen sollen Bürgerinnen und Bürger künftig Wohnsitzanmeldungen, Elterngeldanträge oder Führerscheinverlängerungen rund um die Uhr online erledigen können. Datenschützer fordern jedoch, dass neben hohen Sicherheitsstandards auch analoge Anlaufstellen für ältere oder weniger technikaffine Menschen erhalten bleiben.',
    questions: [
      {
        id: 'l-b2-07-q1',
        type: 'mc',
        promptDe: 'Welchen Vorteil bringt die Digitalisierung von Behördengängen?',
        options: [
          { id: 'a', label: 'Anträge lassen sich rund um die Uhr online einreichen.' },
          { id: 'b', label: 'Man braucht keinen Ausweis mehr.' },
          { id: 'c', label: 'Alle Gebühren werden automatisch gestrichen.' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Arizalarni sutka davomida (24/7) onlayn yuborish imkoniyati yaratiladi.',
      },
      {
        id: 'l-b2-07-q2',
        type: 'tf',
        promptDe: 'Laut Text sollten alle persönlichen Ämter sofort geschlossen werden.',
        correctAnswer: 'falsch',
        explanationUz: 'Keksa yoki texnikadan kamroq foydalanuvchilar uchun oflayn qabulxonalar saqlab qolinishi kerak.',
      },
      {
        id: 'l-b2-07-q3',
        type: 'fill',
        promptDe: 'Ergänzen Sie: Online-Dienste sind praktisch, ___ Datenschützer hohe Sicherheit fordern.',
        correctAnswer: 'während',
        explanationUz: 'Solishtirish/qarama-qarshi bog‘lovchi: «während».',
      },
    ],
  },
  {
    id: 'lesen-b2-08',
    level: 'B2',
    index: '08',
    title: 'Die 4-Tage-Woche im Test',
    category: 'Arbeitswelt',
    passageDe:
      'In einem groß angelegten Pilotprojekt testeten mehrere Dutzend Unternehmen in Deutschland ein Jahr lang die 4-Tage-Woche bei vollem Gehalt. Die Zwischenbilanz fiel überraschend positiv aus: Die meisten Betriebe berichteten über eine deutlich geringere Zahl von Krankheitstagen sowie eine höhere Motivation der Belegschaft. Entscheidend für den Erfolg war jedoch nicht bloß die kürzere Arbeitszeit, sondern eine gezielte Reduzierung unnötiger Meetings und klarere Prioritäten im Arbeitsalltag.',
    questions: [
      {
        id: 'l-b2-08-q1',
        type: 'mc',
        promptDe: 'Was war laut Text ein wichtiger Grund für den Erfolg der 4-Tage-Woche?',
        options: [
          { id: 'a', label: 'Längere Mittagspausen am Freitag' },
          { id: 'b', label: 'Weniger unnötige Meetings und klarere Prioritäten' },
          { id: 'c', label: 'Eine Kürzung des Gehalts um 20 Prozent' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Keraksiz yig‘ilishlarni kamaytirish va aniq ustuvorliklar belgilash hal qiluvchi rol o‘ynagan.',
      },
      {
        id: 'l-b2-08-q2',
        type: 'tf',
        promptDe: 'Während des Pilotprojekts meldeten sich mehr Mitarbeiter krank als zuvor.',
        correctAnswer: 'falsch',
        explanationUz: '«deutlich geringere Zahl von Krankheitstagen» — kasallik kunlari sezilarli kamaygan.',
      },
      {
        id: 'l-b2-08-q3',
        type: 'mc',
        promptDe: 'Wie wurden die Teilnehmenden im Projekt bezahlt?',
        options: [
          { id: 'a', label: 'Bei vollem Gehalt' },
          { id: 'b', label: 'Nur nach Stunden auf Provisionsbasis' },
          { id: 'c', label: 'Gar nicht – es war ehrenamtlich' },
        ],
        correctAnswer: 'a',
        explanationUz: '«bei vollem Gehalt» — to‘liq oylik maosh saqlab qolingan.',
      },
    ],
  },
];

export const HOREN_SETS: HorenSet[] = [
  // ── A1 (01–03) ──────────────────────────────────────────────────────────
  {
    id: 'horen-a1-01',
    level: 'A1',
    index: '01',
    title: 'Am Fahrkartenschalter',
    speakerNote: 'Kurzer Dialog · Bahnhof',
    audioScriptDe:
      'Kunde: Guten Tag! Eine Fahrkarte nach Leipzig, bitte. Verkäuferin: Hin und zurück oder einfach? Kunde: Nur einfach, bitte. Verkäuferin: Das kostet zwanzig Euro.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-a1-01-q1',
        type: 'mc',
        promptDe: 'Was kostet die Fahrkarte nach Leipzig?',
        options: [
          { id: 'a', label: '12 Euro' },
          { id: 'b', label: '20 Euro' },
          { id: 'c', label: '30 Euro' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Chipta narxi 20 yevro («zwanzig Euro»).',
      },
      {
        id: 'h-a1-01-q2',
        type: 'tf',
        promptDe: 'Der Kunde kauft eine Rückfahrkarte.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: 'U faqat bir tomonga («Nur einfach») chipta oldi.',
      },
    ],
  },
  {
    id: 'horen-a1-02',
    level: 'A1',
    index: '02',
    title: 'Telefonnummer notieren',
    speakerNote: 'Nachricht · Anrufbeantworter',
    audioScriptDe:
      'Hallo, hier ist Lukas. Morgen treffen wir uns um fünfzehn Uhr vor dem Kino. Wenn du Fragen hast, ruf mich bitte an.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-a1-02-q1',
        type: 'mc',
        promptDe: 'Wo treffen sie sich morgen?',
        options: [
          { id: 'a', label: 'Vor dem Kino' },
          { id: 'b', label: 'Im Park' },
          { id: 'c', label: 'Im Supermarkt' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Ular kino oldida («vor dem Kino») ko‘rishishadi.',
      },
      {
        id: 'h-a1-02-q2',
        type: 'mc',
        promptDe: 'Um wie viel Uhr ist das Treffen?',
        options: [
          { id: 'a', label: 'Um 13 Uhr' },
          { id: 'b', label: 'Um 15 Uhr' },
          { id: 'c', label: 'Um 17 Uhr' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Uchrashuv soat 15:00 da («um fünfzehn Uhr»).',
      },
    ],
  },
  {
    id: 'horen-a1-03',
    level: 'A1',
    index: '03',
    title: 'Mein Zimmer',
    speakerNote: 'Kurze Aussage · Wohnen',
    audioScriptDe:
      'Mein Zimmer ist nicht groß, aber sehr hell. Es hat ein Bett, einen Tisch und einen großen Schrank. Neben dem Fenster steht ein Stuhl.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-a1-03-q1',
        type: 'tf',
        promptDe: 'Das Zimmer ist dunkel.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: 'Xona juda yorug‘ («sehr hell»).',
      },
    ],
  },

  // ── A2 (01–03) ──────────────────────────────────────────────────────────
  {
    id: 'horen-a2-01',
    level: 'A2',
    index: '01',
    title: 'Im Kleidungsgeschäft',
    speakerNote: 'Dialog · Einkaufen',
    audioScriptDe:
      'Kundin: Entschuldigung, haben Sie diese Jacke auch in Größe M? Verkäufer: Einen Moment, ich schaue nach. Ja, hier ist sie in Blau. Sie können die Umkleidekabine links benutzen.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-a2-01-q1',
        type: 'mc',
        promptDe: 'Welche Farbe hat die Jacke in Größe M?',
        options: [
          { id: 'a', label: 'Rot' },
          { id: 'b', label: 'Blau' },
          { id: 'c', label: 'Schwarz' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Kurtka ko‘k rangda («in Blau») mavjud.',
      },
      {
        id: 'h-a2-01-q2',
        type: 'mc',
        promptDe: 'Wo ist die Umkleidekabine?',
        options: [
          { id: 'a', label: 'Links' },
          { id: 'b', label: 'Rechts' },
          { id: 'c', label: 'Im zweiten Stock' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Kiyinish xonasi chap tomonda («links»).',
      },
    ],
  },
  {
    id: 'horen-a2-02',
    level: 'A2',
    index: '02',
    title: 'Wetterbericht für morgen',
    speakerNote: 'Radiodurchsage · Wetter',
    audioScriptDe:
      'Hier der Wetterbericht für morgen: Am Vormittag regnet es leicht, aber ab zwölf Uhr scheint die Sonne. Die Temperaturen steigen auf achtzehn Grad. Vergessen Sie Ihren Regenschirm nicht!',
    maxReplays: 2,
    questions: [
      {
        id: 'h-a2-02-q1',
        type: 'tf',
        promptDe: 'Ab zwölf Uhr scheint die Sonne.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'richtig',
        explanationUz: 'Soat 12:00 dan quyosh chiqadi.',
      },
      {
        id: 'h-a2-02-q2',
        type: 'mc',
        promptDe: 'Wie warm wird es morgen?',
        options: [
          { id: 'a', label: '8 Grad' },
          { id: 'b', label: '18 Grad' },
          { id: 'c', label: '28 Grad' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Harorat 18 darajagacha ko‘tariladi («achtzehn Grad»).',
      },
    ],
  },
  {
    id: 'horen-a2-03',
    level: 'A2',
    index: '03',
    title: 'Termin verschieben',
    speakerNote: 'Mailbox · Praxis',
    audioScriptDe:
      'Guten Tag, hier ist die Zahnarztpraxis Weber. Ihr Termin am Dienstag um zehn Uhr muss leider verschoben werden. Wir bieten Ihnen stattdessen Donnerstag um elf Uhr an. Bitte rufen Sie uns kurz an.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-a2-03-q1',
        type: 'mc',
        promptDe: 'Wann ist der neue Termin?',
        options: [
          { id: 'a', label: 'Dienstag um 10 Uhr' },
          { id: 'b', label: 'Mittwoch um 11 Uhr' },
          { id: 'c', label: 'Donnerstag um 11 Uhr' },
        ],
        correctAnswer: 'c',
        explanationUz: 'Yangi qabul payshanba kuni soat 11:00 ga taklif qilingan.',
      },
    ],
  },

  // ── B1 (01–08) ──────────────────────────────────────────────────────────
  {
    id: 'horen-b1-01',
    level: 'B1',
    index: '01',
    title: 'Sprachzentrum Berlin – Kursstart',
    speakerNote: 'Durchsage · Rezeption',
    audioScriptDe:
      'Willkommen im Sprachzentrum Berlin. Der Kurs B1 intensiv beginnt am Montag um neun Uhr im Raum zweihundertvier. Bitte bringen Sie Ihr Arbeitsbuch und einen Ausweis mit. Die Cafeteria im Erdgeschoss ist ab acht Uhr dreißig geöffnet.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b1-01-q1',
        type: 'mc',
        promptDe: 'In welchem Raum beginnt der B1-Intensivkurs?',
        options: [
          { id: 'a', label: 'Raum 104' },
          { id: 'b', label: 'Raum 204' },
          { id: 'c', label: 'Raum 304' },
        ],
        correctAnswer: 'b',
        explanationUz: 'E’londa «Raum zweihundertvier» (204-xona) deb aytilgan.',
      },
      {
        id: 'h-b1-01-q2',
        type: 'tf',
        promptDe: 'Die Cafeteria öffnet bereits um acht Uhr dreißig.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'richtig',
        explanationUz: '«ab acht Uhr dreißig geöffnet» — soat 08:30 dan ochiq.',
      },
    ],
  },
  {
    id: 'horen-b1-02',
    level: 'B1',
    index: '02',
    title: 'Bahnhof Ansage – Gleiswechsel',
    speakerNote: 'Durchsage · Hauptbahnhof',
    audioScriptDe:
      'Achtung an Gleis vier: Der Regionalexpress nach Frankfurt fährt heute ausnahmsweise von Gleis sieben ab. Die Abfahrt verzögert sich um fünfzehn Minuten. Bitte achten Sie auf die Anzeigetafel. Wir bitten um Ihr Verständnis.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b1-02-q1',
        type: 'mc',
        promptDe: 'Von welchem Gleis fährt der Zug nach Frankfurt heute ab?',
        options: [
          { id: 'a', label: 'Gleis 4' },
          { id: 'b', label: 'Gleis 7' },
          { id: 'c', label: 'Gleis 15' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Poyezd bugun istisno tariqasida 7-yo‘ldan (Gleis sieben) jo‘naydi.',
      },
      {
        id: 'h-b1-02-q2',
        type: 'tf',
        promptDe: 'Der Zug fährt pünktlich ab.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: 'Jo‘nash vaqti 15 daqiqaga kechikmoqda.',
      },
    ],
  },
  {
    id: 'horen-b1-03',
    level: 'B1',
    index: '03',
    title: 'Arztpraxis – Anrufbeantworter',
    speakerNote: 'Telefonansage · Praxis Dr. Klein',
    audioScriptDe:
      'Sie sind verbunden mit der Hausarztpraxis Doktor Klein. Unsere Sprechzeiten sind Montag bis Freitag von acht bis zwölf Uhr sowie dienstags und donnerstags von vierzehn bis siebzehn Uhr. In dringenden Notfällen wählen Sie bitte die einhundertzwölf.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b1-03-q1',
        type: 'mc',
        promptDe: 'Wann ist die Praxis auch am Nachmittag geöffnet?',
        options: [
          { id: 'a', label: 'Montag und Freitag' },
          { id: 'b', label: 'Dienstag und Donnerstag' },
          { id: 'c', label: 'Nur am Samstag' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Seshanba va payshanba kunlari soat 14:00–17:00 oralig‘ida ham ochiq.',
      },
      {
        id: 'h-b1-03-q2',
        type: 'mc',
        promptDe: 'Welche Nummer soll man bei einem Notfall wählen?',
        options: [
          { id: 'a', label: '110' },
          { id: 'b', label: '112' },
          { id: 'c', label: '116' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Tez yordam raqami — «einhundertzwölf» (112).',
      },
    ],
  },
  {
    id: 'horen-b1-04',
    level: 'B1',
    index: '04',
    title: 'Wetter & Verkehr im Radio',
    speakerNote: 'Radiosendung · Kurzbericht',
    audioScriptDe:
      'Guten Morgen! Auf der Autobahn A drei Richtung Würzburg gibt es nach einem Unfall derzeit sechs Kilometer Stau. Planen Sie mindestens zwanzig Minuten mehr ein. Beim Wetter bleibt es heute trocken und sonnig bei maximal neunzehn Grad.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b1-04-q1',
        type: 'mc',
        promptDe: 'Wie lang ist der Stau auf der A3?',
        options: [
          { id: 'a', label: '3 Kilometer' },
          { id: 'b', label: '6 Kilometer' },
          { id: 'c', label: '20 Kilometer' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Tirbandlik uzunligi 6 kilometrni tashkil qiladi.',
      },
      {
        id: 'h-b1-04-q2',
        type: 'tf',
        promptDe: 'Heute wird es den ganzen Tag regnen.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: '«trocken und sonnig» — havo quruq va quyoshli bo‘ladi.',
      },
    ],
  },
  {
    id: 'horen-b1-05',
    level: 'B1',
    index: '05',
    title: 'Kaufhaus – Sonderangebot',
    speakerNote: 'Durchsage · Kundenservice',
    audioScriptDe:
      'Liebe Kundinnen und Kunden, unser Kaufhaus schließt heute in zwanzig Minuten um zwanzig Uhr. In der Sportabteilung im dritten Stock erhalten Sie noch bis zum Ladenschluss dreißig Prozent Rabatt auf alle Laufschuhe. Vielen Dank für Ihren Besuch!',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b1-05-q1',
        type: 'mc',
        promptDe: 'In welchem Stock befindet sich die Sportabteilung?',
        options: [
          { id: 'a', label: 'Im Erdgeschoss' },
          { id: 'b', label: 'Im dritten Stock' },
          { id: 'c', label: 'Im vierten Stock' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Sport bo‘limi 3-qavatda («im dritten Stock») joylashgan.',
      },
      {
        id: 'h-b1-05-q2',
        type: 'mc',
        promptDe: 'Wie hoch ist der Rabatt auf Laufschuhe?',
        options: [
          { id: 'a', label: '20 Prozent' },
          { id: 'b', label: '30 Prozent' },
          { id: 'c', label: '50 Prozent' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Yugurish poyabzallariga 30% chegirma beriladi.',
      },
    ],
  },
  {
    id: 'horen-b1-06',
    level: 'B1',
    index: '06',
    title: 'Sportverein – Trainingszeiten',
    speakerNote: 'Sprachnachricht · Vereinsbüro',
    audioScriptDe:
      'Hallo, hier spricht Martin vom Sportverein Nord. Das Badmintontraining findet ab dieser Woche nicht mehr mittwochs, sondern donnerstags um achtzehn Uhr dreißig in der neuen Sporthalle statt. Bitte vergiss deine Hallenschuhe mit heller Sohle nicht!',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b1-06-q1',
        type: 'mc',
        promptDe: 'An welchem Tag findet das Training ab jetzt statt?',
        options: [
          { id: 'a', label: 'Mittwochs' },
          { id: 'b', label: 'Donnerstags' },
          { id: 'c', label: 'Sonntags' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Mashg‘ulot chorshanbadan payshanba (donnerstags) soat 18:30 ga ko‘chirilgan.',
      },
      {
        id: 'h-b1-06-q2',
        type: 'tf',
        promptDe: 'Man soll Hallenschuhe mit heller Sohle mitbringen.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'richtig',
        explanationUz: 'Tagi och rangli zal poyabzalini olib kelish so‘ralgan.',
      },
    ],
  },
  {
    id: 'horen-b1-07',
    level: 'B1',
    index: '07',
    title: 'Bibliothek – Einführung',
    speakerNote: 'Führung · Stadtbibliothek',
    audioScriptDe:
      'Herzlich willkommen bei unserer kurzen Führung. Im ersten Stock finden Sie die Romane und Zeitungen. Im zweiten Stock stehen unsere Sprachlernmaterialien und die ruhigen Einzelarbeitsplätze. Wenn Sie drucken möchten, nutzen Sie bitte den Kopierer neben dem Aufzug.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b1-07-q1',
        type: 'mc',
        promptDe: 'Wo stehen die Sprachlernmaterialien?',
        options: [
          { id: 'a', label: 'Im ersten Stock' },
          { id: 'b', label: 'Im zweiten Stock' },
          { id: 'c', label: 'Neben dem Ausgang' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Til o‘rganish materiallari 2-qavatda joylashgan.',
      },
      {
        id: 'h-b1-07-q2',
        type: 'tf',
        promptDe: 'Der Kopierer befindet sich neben dem Aufzug.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'richtig',
        explanationUz: 'Printer/kopiya apparati lift yonida turadi.',
      },
    ],
  },
  {
    id: 'horen-b1-08',
    level: 'B1',
    index: '08',
    title: 'Reisebüro – Rückruf',
    speakerNote: 'Telefonnachricht · Reisebüro',
    audioScriptDe:
      'Guten Tag, hier ist das Reisebüro Fernblick. Leider ist das gebuchte Hotel am Bodensee in der ersten Augustwoche ausgebucht. Wir können Ihnen stattdessen ein gleichwertiges Hotel mit Frühstück zum selben Preis anbieten. Bitte rufen Sie uns bis Freitag um sechzehn Uhr zurück.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b1-08-q1',
        type: 'tf',
        promptDe: 'Das Ersatzhotel ist deutlich teurer als das erste Hotel.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: '«zum selben Preis» — xuddi shu narxda taklif qilinmoqda.',
      },
      {
        id: 'h-b1-08-q2',
        type: 'mc',
        promptDe: 'Bis wann soll man das Reisebüro zurückrufen?',
        options: [
          { id: 'a', label: 'Bis Donnerstag um 12 Uhr' },
          { id: 'b', label: 'Bis Freitag um 16 Uhr' },
          { id: 'c', label: 'Bis Montagmorgen' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Juma soat 16:00 gacha qayta qo‘ng‘iroq qilish kerak.',
      },
    ],
  },

  // ── B2 (01–08) ──────────────────────────────────────────────────────────
  {
    id: 'horen-b2-01',
    level: 'B2',
    index: '01',
    title: 'Radiointerview – Mobilität',
    speakerNote: 'Radiointerview · Verkehrsforschung',
    audioScriptDe:
      'Aus unserer Sicht reicht es nicht aus, Autos einfach aus der Innenstadt zu verbannen. Entscheidend ist, dass gleichzeitig der Takt von Bussen und Bahnen erhöht wird, damit Berufspendler aus dem Umland tatsächlich eine verlässliche Alternative haben. Ohne Investitionen in Park-and-Ride-Anlagen wird die Verkehrswende kaum akzeptiert werden.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b2-01-q1',
        type: 'mc',
        promptDe: 'Was ist nach Meinung der Expertin neben Einschränkungen für Autos nötig?',
        options: [
          { id: 'a', label: 'Ein höherer Takt im öffentlichen Nahverkehr' },
          { id: 'b', label: 'Die Schließung aller Bahnhöfe im Umland' },
          { id: 'c', label: 'Kostenlose Parkplätze direkt im Zentrum' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Avtobus va poyezdlar qatnov chastotasini oshirish zarur.',
      },
      {
        id: 'h-b2-01-q2',
        type: 'tf',
        promptDe: 'Park-and-Ride-Anlagen spielen für die Akzeptanz der Verkehrswende keine Rolle.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: 'Park-and-Ride sarmoyasisiz islohot qabul qilinmasligi ta’kidlangan.',
      },
    ],
  },
  {
    id: 'horen-b2-02',
    level: 'B2',
    index: '02',
    title: 'Podcast – Digitalisierung im Mittelstand',
    speakerNote: 'Wirtschafts-Podcast',
    audioScriptDe:
      'Viele mittelständische Betriebe zögern bei der Einführung neuer Software nicht wegen fehlenden Interesses, sondern weil im Tagesgeschäft schlicht die Zeit für Schulungen fehlt. Erfolgreiche Unternehmen starten daher mit einem kleinen Pilotteam und binden die Belegschaft frühzeitig in Entscheidungen ein.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b2-02-q1',
        type: 'mc',
        promptDe: 'Warum zögern viele Betriebe bei neuer Software?',
        options: [
          { id: 'a', label: 'Wegen Zeitmangels für Schulungen im Arbeitsalltag' },
          { id: 'b', label: 'Weil sie grundsätzlich kein Interesse haben' },
          { id: 'c', label: 'Weil es in Deutschland keine Softwareanbieter gibt' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Kundalik ishda o‘qitish/trening uchun vaqt yetishmasligi asosiy sabab.',
      },
      {
        id: 'h-b2-02-q2',
        type: 'tf',
        promptDe: 'Ein kleines Pilotteam wird als guter Einstieg empfohlen.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'richtig',
        explanationUz: 'Muvaffaqiyatli kompaniyalar kichik pilot jamoa bilan boshlashadi.',
      },
    ],
  },
  {
    id: 'horen-b2-03',
    level: 'B2',
    index: '03',
    title: 'Unternehmens-Podcast – Führung auf Distanz',
    speakerNote: 'Management-Gespräch',
    audioScriptDe:
      'Wenn Teams teilweise im Homeoffice arbeiten, verändern sich die Anforderungen an Führungskräfte deutlich. Statt ständiger Kontrolle sind klare Zielvereinbarungen und regelmäßige Einzelgespräche gefragt. Nur so entsteht Vertrauen, ohne dass sich Mitarbeitende überfordert oder isoliert fühlen.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b2-03-q1',
        type: 'mc',
        promptDe: 'Was empfiehlt der Sprecher statt ständiger Kontrolle?',
        options: [
          { id: 'a', label: 'Klare Ziele und regelmäßige Einzelgespräche' },
          { id: 'b', label: 'Tägliche Videoüberwachung im Homeoffice' },
          { id: 'c', label: 'Abschaffung aller Teammeetings' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Aniq maqsadlar va muntazam yakkama-yakka suhbatlar ishonch uyg‘otadi.',
      },
      {
        id: 'h-b2-03-q2',
        type: 'tf',
        promptDe: 'Mitarbeitende im Homeoffice brauchen niemals persönliches Feedback.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: 'Muntazam suhbatlar yolg‘izlik hissining oldini olish uchun muhim.',
      },
    ],
  },
  {
    id: 'horen-b2-04',
    level: 'B2',
    index: '04',
    title: 'Verbrauchermagazin – Energie sparen',
    speakerNote: 'Radiobeitrag · Haushalt',
    audioScriptDe:
      'Schon einfache Gewohnheiten senken die Heizkosten spürbar. Wer die Raumtemperatur um nur ein Grad reduziert, spart rund sechs Prozent Energie. Außerdem sollte man im Winter nicht dauerhaft kippen, sondern mehrmals täglich fünf Minuten kräftig stoßlüften.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b2-04-q1',
        type: 'mc',
        promptDe: 'Wie viel Energie spart man etwa, wenn man ein Grad weniger heizt?',
        options: [
          { id: 'a', label: 'Rund sechs Prozent' },
          { id: 'b', label: 'Rund zwanzig Prozent' },
          { id: 'c', label: 'Rund fünfzig Prozent' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Haroratni 1 darajaga tushirish taxminan 6% energiya tejaydi.',
      },
      {
        id: 'h-b2-04-q2',
        type: 'tf',
        promptDe: 'Im Winter sollte man Fenster den ganzen Tag leicht gekippt lassen.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: 'Kuniga bir necha marta 5 daqiqadan tez shamollatish (stoßlüften) tavsiya etiladi.',
      },
    ],
  },
  {
    id: 'horen-b2-05',
    level: 'B2',
    index: '05',
    title: 'Kulturradio – Buchmesse',
    speakerNote: 'Kulturbericht · Live-Schalte',
    audioScriptDe:
      'Auf der diesjährigen Buchmesse fällt besonders auf, wie stark junge Leserinnen und Leser über soziale Medien zu neuen Romanen finden. Verlage reagieren darauf mit eigenen Literaturkanälen und interaktiven Lesungen, die auch live ins Internet übertragen werden.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b2-05-q1',
        type: 'mc',
        promptDe: 'Wie entdecken viele junge Menschen laut Bericht neue Bücher?',
        options: [
          { id: 'a', label: 'Über soziale Medien' },
          { id: 'b', label: 'Nur über gedruckte Tageszeitungen' },
          { id: 'c', label: 'Ausschließlich über Telefonwerbung' },
        ],
        correctAnswer: 'a',
        explanationUz: 'Yosh kitobxonlar ijtimoiy tarmoqlar orqali yangi romanlarni topishmoqda.',
      },
      {
        id: 'h-b2-05-q2',
        type: 'tf',
        promptDe: 'Einige Lesungen werden inzwischen auch online übertragen.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'richtig',
        explanationUz: '«auch live ins Internet übertragen werden» — jonli efirda uzatilmoqda.',
      },
    ],
  },
  {
    id: 'horen-b2-06',
    level: 'B2',
    index: '06',
    title: 'Uni-Info – Auslandssemester',
    speakerNote: 'Infoveranstaltung · Hochschule',
    audioScriptDe:
      'Wenn Sie ein Auslandssemester planen, sollten Sie Ihre Bewerbung mindestens neun Monate vor Abreise einreichen. Klären Sie vorab mit dem Prüfungsamt, welche Kurse später anerkannt werden. Außerdem stehen über das Stipendienprogramm monatliche Zuschüsse für Reise- und Wohnkosten bereit.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b2-06-q1',
        type: 'mc',
        promptDe: 'Wie früh sollte man sich für ein Auslandssemester bewerben?',
        options: [
          { id: 'a', label: 'Einen Monat vorher' },
          { id: 'b', label: 'Mindestens neun Monate vorher' },
          { id: 'c', label: 'Erst nach der Ankunft im Ausland' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Kamida 9 oy oldin ariza topshirish kerak.',
      },
      {
        id: 'h-b2-06-q2',
        type: 'tf',
        promptDe: 'Für Reise- und Wohnkosten gibt es keine finanzielle Unterstützung.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: 'Stipendiya dasturi orqali oylik moliyaviy yordam (Zuschüsse) mavjud.',
      },
    ],
  },
  {
    id: 'horen-b2-07',
    level: 'B2',
    index: '07',
    title: 'Gesundheitsmagazin – Schlaf & Lernen',
    speakerNote: 'Wissenschaftsbeitrag',
    audioScriptDe:
      'Forschungsergebnisse belegen eindeutig, dass Vokabeln und komplexe Grammatikstrukturen vor allem im Schlaf gefestigt werden. Wer die Nacht vor einer Prüfung durchlernt, erinnert sich am nächsten Tag oft deutlich schlechter an die Inhalte als jemand, der rechtzeitig ins Bett geht.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b2-07-q1',
        type: 'mc',
        promptDe: 'Wann werden neu gelernte Inhalte laut Forschung besonders gut gefestigt?',
        options: [
          { id: 'a', label: 'Während des Schlafs' },
          { id: 'b', label: 'Beim ständigen Wechseln zwischen Apps' },
          { id: 'c', label: 'Wenn man gar keine Pausen macht' },
        ],
        correctAnswer: 'a',
        explanationUz: 'So‘zlar va grammatika aynan uyqu paytida xotirada mustahkamlanadi.',
      },
      {
        id: 'h-b2-07-q2',
        type: 'tf',
        promptDe: 'Die Nacht vor der Prüfung durchzulernen führt laut Beitrag zu besseren Ergebnissen.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: 'Tun bo‘yi uxlamasdan o‘qiganlar ertasi kuni yomonroq eslab qolishadi.',
      },
    ],
  },
  {
    id: 'horen-b2-08',
    level: 'B2',
    index: '08',
    title: 'Wirtschaftsnews – Grüne Start-ups',
    speakerNote: 'Nachrichtenbericht',
    audioScriptDe:
      'Trotz schwieriger Finanzierungsbedingungen ziehen Start-ups aus dem Bereich erneuerbare Energien weiterhin hohe Investitionen an. Anleger setzen vor allem auf Speichertechnologien, die Solar- und Windstrom zuverlässig für bewölkte oder windstille Tage verfügbar machen.',
    maxReplays: 2,
    questions: [
      {
        id: 'h-b2-08-q1',
        type: 'mc',
        promptDe: 'Worauf setzen Investoren laut Nachrichten besonders?',
        options: [
          { id: 'a', label: 'Auf neue Kohlekraftwerke' },
          { id: 'b', label: 'Auf Speichertechnologien für Solar- und Windstrom' },
          { id: 'c', label: 'Auf gedruckte Energiezeitungen' },
        ],
        correctAnswer: 'b',
        explanationUz: 'Investorlar quyosh va shamol energiyasini saqlovchi texnologiyalarga sarmoya kiritmoqda.',
      },
      {
        id: 'h-b2-08-q2',
        type: 'tf',
        promptDe: 'Start-ups für erneuerbare Energien bekommen aktuell überhaupt keine Investitionen mehr.',
        options: [
          { id: 'richtig', label: 'Richtig' },
          { id: 'falsch', label: 'Falsch' },
        ],
        correctAnswer: 'falsch',
        explanationUz: '«ziehen weiterhin hohe Investitionen an» — yuqori sarmoyalarni jalb qilishda davom etmoqda.',
      },
    ],
  },
];
