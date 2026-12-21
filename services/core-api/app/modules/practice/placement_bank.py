"""Original two-variant adaptive German placement diagnostic content bank (A2/B1/B2).

All texts, dialogues, announcements, and prompts are 100% original Sprachwerk material
modeled after standard German exam mechanics (Globalverstehen, Detailverstehen,
Lückentext, Hörverstehen, Schreiben with 3 Leitpunkte, and Sprechen Monolog + Planen)
without copying copyrighted publications or using official trademarks.
"""

from __future__ import annotations

import copy
from typing import Any

# ---------------------------------------------------------------------------
# Stage 1 Anchor (B1 Core): Lesen (8 items) + Sprachbausteine (8 items)
# ---------------------------------------------------------------------------

STAGE1_BANK: dict[str, dict[str, Any]] = {
    "A": {
        "lesen": {
            "section_code": "lesen",
            "title_de": "Leseverstehen · B1 Einstieg",
            "time_limit_seconds": 360,
            "part1": {
                "part_label": "Teil 1 · Globalverstehen (Überschriften zuordnen)",
                "instructions_de": (
                    "Lesen Sie die vier kurzen Texte (1–4) und wählen Sie die passende Überschrift (A–F). "
                    "Zwei Überschriften bleiben übrig."
                ),
                "headings": [
                    {"key": "A", "text": "Günstige Jahreskarten für Berufstätige ab sofort digital"},
                    {"key": "B", "text": "Kostenlose Reparaturwerkstatt im Stadtteilzentrum geöffnet"},
                    {"key": "C", "text": "Neue Sicherheitsregeln für E-Scooter auf Gehwegen"},
                    {"key": "D", "text": "Abendschule bietet berufsbegleitende Sprachkurse an"},
                    {"key": "E", "text": "Wochenmarkt zieht wegen Umbaus vorübergehend um"},
                    {"key": "F", "text": "Bücherei erweitert Ausleihfristen für Prüfungslektüre"},
                ],
                "items": [
                    {
                        "id": "A_L1_1",
                        "type": "matching_choice",
                        "points": 1.0,
                        "text_de": (
                            "Text 1: Wer mit einem defekten Fahrrad, einem alten Toaster oder einer "
                            "wackeligen Lampe nicht weiterweiß, findet jeden zweiten Samstag im "
                            "Nachbarschaftshaus am Südpark fachkundige Hilfe. Ehrenamtliche Techniker "
                            "zeigen den Besucherinnen und Besuchern, wie man kleinere Schäden selbst behebt. "
                            "Bezahlt werden müssen nur benötigte Ersatzteile."
                        ),
                        "correct_answer": "B",
                        "skill_tags": ["Lesen: Globalverstehen", "Wortschatz: Alltag & Ehrenamt"],
                        "explanation_uz": "Matnda ko‘ngilli texniklar yordamida bepul ta’mirlash ustaxonasi haqida gapirilgan (B).",
                        "explanation_ru": "В тексте говорится о бесплатной ремонтной мастерской с волонтёрами (B).",
                        "explanation_de": "Ehrenamtliche Techniker helfen kostenlos beim Reparieren (Überschrift B).",
                    },
                    {
                        "id": "A_L1_2",
                        "type": "matching_choice",
                        "points": 1.0,
                        "text_de": (
                            "Text 2: Ab Montag beginnt die Neugestaltung des alten Rathausplatzes. "
                            "Aus diesem Grund bauen die Händler ihre Stände mit frischem Gemüse, Brot "
                            "und Käse für voraussichtlich vier Monate auf dem Vorplatz des alten "
                            "Güterbahnhofs auf. Die gewohnten Öffnungszeiten dienstags und freitags bleiben bestehen."
                        ),
                        "correct_answer": "E",
                        "skill_tags": ["Lesen: Globalverstehen", "Wortschatz: Stadt & Alltag"],
                        "explanation_uz": "Ta’mirlash sabab haftalik bozor vaqtincha boshqa maydonga ko‘chishi yozilgan (E).",
                        "explanation_ru": "Из-за реконструкции еженедельный рынок временно переезжает (E).",
                        "explanation_de": "Wegen der Neugestaltung zieht der Markt vorübergehend um (Überschrift E).",
                    },
                    {
                        "id": "A_L1_3",
                        "type": "matching_choice",
                        "points": 1.0,
                        "text_de": (
                            "Text 3: Viele Beschäftigte finden tagsüber kaum Zeit für Weiterbildung. "
                            "Deshalb startet das städtische Bildungsinstitut ab Oktober neue Gruppen für "
                            "Deutsch im Beruf zwischen 18:30 und 20:45 Uhr. An zwei Abenden pro Woche "
                            "werden vor allem Bewerbungsgespräche und geschäftliche E-Mails geübt."
                        ),
                        "correct_answer": "D",
                        "skill_tags": ["Lesen: Globalverstehen", "Wortschatz: Arbeit & Weiterbildung"],
                        "explanation_uz": "Ishlaydiganlar uchun kechki til kurslari ochilishi haqida (D).",
                        "explanation_ru": "Речь идёт о вечерних языковых курсах для работающих (D).",
                        "explanation_de": "Sprachkurse am Abend für Berufstätige passen zu Überschrift D.",
                    },
                    {
                        "id": "A_L1_4",
                        "type": "matching_choice",
                        "points": 1.0,
                        "text_de": (
                            "Text 4: Immer wieder kommt es in engen Straßen zu Konflikten zwischen "
                            "Fußgängern und gemieteten Elektrorollern. Die Stadtverwaltung hat daher "
                            "beschlossen, das Abstellen auf schmalen Bürgersteigen zu verbieten und in der "
                            "Fußgängerzone ein Tempolimit von sechs Stundenkilometern einzuführen."
                        ),
                        "correct_answer": "C",
                        "skill_tags": ["Lesen: Globalverstehen", "Wortschatz: Verkehr & Regeln"],
                        "explanation_uz": "Piyodalar yo‘lagida elektr skuterlar uchun yangi qoidalar joriy etilmoqda (C).",
                        "explanation_ru": "Вводятся новые правила для электросамокатов на тротуарах (C).",
                        "explanation_de": "Verbot auf schmalen Bürgersteigen und Tempolimit für E-Scooter (Überschrift C).",
                    },
                ],
            },
            "part2": {
                "part_label": "Teil 2 · Detailverstehen (Sachtext)",
                "instructions_de": "Lesen Sie den folgenden Artikel und lösen Sie die Aufgaben 5–8.",
                "title_de": "Gemeinsam kochen gegen die Lebensmittelverschwendung",
                "passage_de": (
                    "Jedes Jahr landen in privaten Haushalten und Supermärkten Millionen Tonnen "
                    "genießbarer Lebensmittel im Müll, obwohl ihr Mindesthaltbarkeitsdatum oft nur "
                    "bedeutet, dass das Produkt bis dahin seine beste Qualität behält – danach ist es "
                    "meistens noch wochenlang essbar. In mehreren Städten organisieren Studierende "
                    "deshalb sogenannte „Schnippelpartys“: Supermärkte und Bäckereien spenden Obst, "
                    "Gemüse und Backwaren, die leichte Druckstellen haben oder vom Vortag stammen. "
                    "Abends treffen sich Freiwillige in einer Gemeinschaftsküche, schneiden die Zutaten "
                    "gemeinsam klein und kochen daraus ein kostenloses Drei-Gänge-Menü für alle Gäste. "
                    "Gründerin Miriam Becker betont allerdings, dass solche Aktionen allein das Problem "
                    "nicht lösen: Wichtig sei vor allem, dass Verbraucher zu Hause besser planen, "
                    "bevor sie einkaufen."
                ),
                "items": [
                    {
                        "id": "A_L2_1",
                        "type": "true_false",
                        "points": 1.0,
                        "prompt_de": "Lebensmittel sind nach Ablauf des Mindesthaltbarkeitsdatums sofort verdorben.",
                        "options": [
                            {"value": "true", "label": "Richtig"},
                            {"value": "false", "label": "Falsch"},
                        ],
                        "correct_answer": "false",
                        "skill_tags": ["Lesen: Detailverstehen", "Wortschatz: Ernährung & Umwelt"],
                        "explanation_uz": "Matnda sana tugagandan keyin ham mahsulot odatda bir necha hafta iste’molga yaroqli ekani yozilgan (Falsch).",
                        "explanation_ru": "В тексте указано, что продукты обычно пригодны ещё недели после срока (Falsch).",
                        "explanation_de": "Laut Text sind Produkte danach meistens noch wochenlang essbar -> Falsch.",
                    },
                    {
                        "id": "A_L2_2",
                        "type": "true_false",
                        "points": 1.0,
                        "prompt_de": "Die Gäste der „Schnippelparty“ müssen für das gemeinsame Abendessen einen kleinen Beitrag zahlen.",
                        "options": [
                            {"value": "true", "label": "Richtig"},
                            {"value": "false", "label": "Falsch"},
                        ],
                        "correct_answer": "false",
                        "skill_tags": ["Lesen: Detailverstehen"],
                        "explanation_uz": "Matnda barcha mehmonlar uchun bepul ('kostenloses Drei-Gänge-Menü') ekani aytilgan (Falsch).",
                        "explanation_ru": "В тексте сказано, что ужин бесплатный ('kostenloses Drei-Gänge-Menü') (Falsch).",
                        "explanation_de": "Es wird ein kostenloses Drei-Gänge-Menü gekocht -> Falsch.",
                    },
                    {
                        "id": "A_L2_3",
                        "type": "multiple_choice",
                        "points": 1.0,
                        "prompt_de": "Welche Waren werden von den Geschäften für die Aktion gespendet?",
                        "options": [
                            {"value": "a", "label": "a) Tiefkühlprodukte mit beschädigter Verpackung"},
                            {"value": "b", "label": "b) Obst, Gemüse mit kleinen Macken und Brot vom Vortag"},
                            {"value": "c", "label": "c) Übrig gebliebene Gerichte aus großen Hotels"},
                        ],
                        "correct_answer": "b",
                        "skill_tags": ["Lesen: Detailverstehen"],
                        "explanation_uz": "Do‘konlar biroz ezilgan meva-sabzavot va kechagi non mahsulotlarini beradi (b).",
                        "explanation_ru": "Магазины жертвуют фрукты/овощи с вмятинами и вчерашнюю выпечку (b).",
                        "explanation_de": "Obst und Gemüse mit Druckstellen sowie Backwaren vom Vortag (b).",
                    },
                    {
                        "id": "A_L2_4",
                        "type": "multiple_choice",
                        "points": 1.0,
                        "prompt_de": "Was hält Miriam Becker langfristig für am wichtigsten?",
                        "options": [
                            {"value": "a", "label": "a) Supermärkte sollten abends früher schließen."},
                            {"value": "b", "label": "b) Freiwillige sollten größere Küchen mieten."},
                            {"value": "c", "label": "c) Kundinnen und Kunden sollten ihre Einkäufe zu Hause besser planen."},
                        ],
                        "correct_answer": "c",
                        "skill_tags": ["Lesen: Schlussfolgerung"],
                        "explanation_uz": "Miriam Becker xarid qilishdan oldin uyda yaxshiroq rejalashtirish eng muhimi ekanini aytadi (c).",
                        "explanation_ru": "Мириам Беккер подчёркивает важность планирования покупок дома (c).",
                        "explanation_de": "Verbraucher sollten zu Hause besser planen, bevor sie einkaufen (c).",
                    },
                ],
            },
        },
        "sprachbausteine": {
            "section_code": "sprachbausteine",
            "title_de": "Sprachbausteine · Grammatik & Wortschatz (Lückentext)",
            "time_limit_seconds": 240,
            "instructions_de": (
                "Lesen Sie die folgende Nachricht und wählen Sie für jede Lücke (1–8) "
                "das grammatisch und inhaltlich passende Wort."
            ),
            "passage_de": (
                "Liebe Nora,\n\n"
                "vielen Dank für deine Einladung zum Seminar nach Köln! Eigentlich wollte ich "
                "schon gestern antworten, [[1]] ich hatte im Büro sehr viel zu tun. "
                "Ich freue mich wirklich [[2]] das Treffen, weil wir uns seit dem Herbst "
                "nicht mehr gesehen haben. Meine Zugfahrkarte habe ich bereits gebucht, [[3]] "
                "ich am Freitag pünktlich um neun Uhr ankomme. [[4]] der hohen Hotelpreise "
                "im Zentrum habe ich ein kleines Zimmer in der Nähe des Bahnhofs reserviert.\n\n"
                "Kannst du mir noch schreiben, [[5]] wir vor Beginn der Konferenz noch "
                "gemeinsam frühstücken? Ich bringe außerdem die Präsentation mit, [[6]] wir "
                "letzte Woche vorbereitet haben. Falls sich mein Zug verspäten [[7]], rufe "
                "ich dich sofort an. Das gesamte Programm [[8]] übrigens schon gestern per "
                "E-Mail an alle Teilnehmenden verschickt.\n\n"
                "Bis Freitag!\nHerzliche Grüße\nLukas"
            ),
            "items": [
                {
                    "id": "A_SB_1",
                    "gap_number": 1,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) aber"},
                        {"value": "b", "label": "b) weil"},
                        {"value": "c", "label": "c) obwohl"},
                    ],
                    "correct_answer": "a",
                    "skill_tags": ["Grammatik: Konjunktionen (Hauptsatz)", "Nebensätze & Wortstellung"],
                    "explanation_uz": "Ikkinchi qismda fe’l 2-o‘rinda ('ich hatte'), demak to‘g‘ri bog‘lovchi 'aber' (a).",
                    "explanation_ru": "Во второй части глагол на 2-м месте ('ich hatte'), нужен союз 'aber' (a).",
                    "explanation_de": "Position 0 mit Zweitstellung des Verbs ('ich hatte'): 'aber'.",
                },
                {
                    "id": "A_SB_2",
                    "gap_number": 2,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) über"},
                        {"value": "b", "label": "b) auf"},
                        {"value": "c", "label": "c) für"},
                    ],
                    "correct_answer": "b",
                    "skill_tags": ["Grammatik: Verben mit Präpositionen"],
                    "explanation_uz": "Kelajakdagi voqeadan xursand bo‘lishda 'sich freuen auf + Akkusativ' ishlatiladi (b).",
                    "explanation_ru": "О предстоящем событии говорят 'sich freuen auf + Akk.' (b).",
                    "explanation_de": "Für ein zukünftiges Ereignis: 'sich freuen auf + Akkusativ'.",
                },
                {
                    "id": "A_SB_3",
                    "gap_number": 3,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) damit"},
                        {"value": "b", "label": "b) deshalb"},
                        {"value": "c", "label": "c) trotzdem"},
                    ],
                    "correct_answer": "a",
                    "skill_tags": ["Grammatik: Finalsätze (damit/um...zu)", "Nebensätze & Wortstellung"],
                    "explanation_uz": "'ankomme' fe’li gap oxirida turibdi — maqsad ergash gapi uchun 'damit' kerak (a).",
                    "explanation_ru": "Глагол 'ankomme' в конце придаточного цели — нужен союз 'damit' (a).",
                    "explanation_de": "Finalsatz mit Endstellung des Verbs ('ankomme'): 'damit'.",
                },
                {
                    "id": "A_SB_4",
                    "gap_number": 4,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) Wegen"},
                        {"value": "b", "label": "b) Während"},
                        {"value": "c", "label": "c) Durch"},
                    ],
                    "correct_answer": "a",
                    "skill_tags": ["Grammatik: Präpositionen mit Genitiv"],
                    "explanation_uz": "Sababni bildirish uchun Genitiv bilan 'Wegen der hohen Hotelpreise' keladi (a).",
                    "explanation_ru": "Для причины с родительным падежом используется 'Wegen' (a).",
                    "explanation_de": "Kausale Präposition mit Genitiv: 'Wegen der hohen Hotelpreise'.",
                },
                {
                    "id": "A_SB_5",
                    "gap_number": 5,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) dass"},
                        {"value": "b", "label": "b) ob"},
                        {"value": "c", "label": "c) wenn"},
                    ],
                    "correct_answer": "b",
                    "skill_tags": ["Grammatik: Indirekte Fragen (ob)"],
                    "explanation_uz": "Bilvosita ha/yo‘q savolida ('nonushta qilamizmi?') 'ob' qo‘llanadi (b).",
                    "explanation_ru": "В косвенном вопросе без вопросительного слова ставится 'ob' (b).",
                    "explanation_de": "Indirekte Ja/Nein-Frage nach 'schreiben': 'ob'.",
                },
                {
                    "id": "A_SB_6",
                    "gap_number": 6,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) den"},
                        {"value": "b", "label": "b) das"},
                        {"value": "c", "label": "c) die"},
                    ],
                    "correct_answer": "c",
                    "skill_tags": ["Grammatik: Relativpronomen"],
                    "explanation_uz": "'die Präsentation' jinsiga (feminin, Akkusativ) mos nisbiy olmosh 'die' (c).",
                    "explanation_ru": "Относительное местоимение к 'die Präsentation' (ж.р., Akk.): 'die' (c).",
                    "explanation_de": "Relativpronomen zu 'die Präsentation' (Femininum Akkusativ): 'die'.",
                },
                {
                    "id": "A_SB_7",
                    "gap_number": 7,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) sollte"},
                        {"value": "b", "label": "b) würde"},
                        {"value": "c", "label": "c) hätte"},
                    ],
                    "correct_answer": "a",
                    "skill_tags": ["Grammatik: Konjunktiv II / Bedingungssätze"],
                    "explanation_uz": "'Falls ... verspäten sollte' — ehtimoliy shart uchun Konjunktiv II modal 'sollte' ishlatiladi (a).",
                    "explanation_ru": "В условном предложении с вероятностью используется 'sollte' (a).",
                    "explanation_de": "Mögliche Bedingung mit 'falls' + Infinitiv: 'sollte'.",
                },
                {
                    "id": "A_SB_8",
                    "gap_number": 8,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) hat"},
                        {"value": "b", "label": "b) wurde"},
                        {"value": "c", "label": "c) wird"},
                    ],
                    "correct_answer": "b",
                    "skill_tags": ["Grammatik: Passiv Präteritum"],
                    "explanation_uz": "'gestern ... verschickt' — o‘tgan zamon majhul nisbati 'wurde ... verschickt' (b).",
                    "explanation_ru": "Пассив прошедшего времени ('gestern ... verschickt'): 'wurde' (b).",
                    "explanation_de": "Vorgangspassiv im Präteritum ('gestern'): 'wurde verschickt'.",
                },
            ],
        },
    },
    "B": {
        "lesen": {
            "section_code": "lesen",
            "title_de": "Leseverstehen · B1 Einstieg (Form B)",
            "time_limit_seconds": 360,
            "part1": {
                "part_label": "Teil 1 · Globalverstehen (Überschriften zuordnen)",
                "instructions_de": (
                    "Lesen Sie die vier kurzen Texte (1–4) und wählen Sie die passende Überschrift (A–F). "
                    "Zwei Überschriften bleiben übrig."
                ),
                "headings": [
                    {"key": "A", "text": "Klinikum sucht zweisprachige Freiwillige für Besuchsdienst"},
                    {"key": "B", "text": "Nachtbusse fahren am Wochenende künftig häufiger"},
                    {"key": "C", "text": "Schwimmbad wegen Dachsanierung im Sommer geschlossen"},
                    {"key": "D", "text": "App hilft beim Tauschen gebrauchter Lernmaterialien"},
                    {"key": "E", "text": "Bäckerei eröffnet inklusives Ausbildungscafé"},
                    {"key": "F", "text": "Neue Gebühren für das Parken in Wohngebieten"},
                ],
                "items": [
                    {
                        "id": "B_L1_1",
                        "type": "matching_choice",
                        "points": 1.0,
                        "text_de": (
                            "Text 1: Ab nächstem Freitag verdoppelt der Verkehrsbetrieb zwischen 23:00 und "
                            "04:00 Uhr das Angebot auf vier wichtigen Strecken in Richtung Vororte. "
                            "Damit reagieren die Planer auf den Wunsch vieler Schichtarbeiterinnen und "
                            "Studierender, auch spät abends sicher ohne Auto nach Hause zu kommen."
                        ),
                        "correct_answer": "B",
                        "skill_tags": ["Lesen: Globalverstehen", "Wortschatz: Mobilität"],
                        "explanation_uz": "Dam olish kunlari kechki avtobuslar qatnovi ko‘payishi haqida (B).",
                        "explanation_ru": "О более частом движении ночных автобусов в конце недели (B).",
                        "explanation_de": "Mehr Fahrten zwischen 23:00 und 04:00 Uhr -> Überschrift B.",
                    },
                    {
                        "id": "B_L1_2",
                        "type": "matching_choice",
                        "points": 1.0,
                        "text_de": (
                            "Text 2: Auf einer neuen lokalen Plattform können Schülerinnen und "
                            "Studierende alte Lehrbücher, Wörterbücher und Taschenrechner direkt im "
                            "Viertel weitergeben oder gegen andere Materialien tauschen. Eine "
                            "Verkaufsgebühr fällt dabei nicht an."
                        ),
                        "correct_answer": "D",
                        "skill_tags": ["Lesen: Globalverstehen", "Wortschatz: Bildung & Alltag"],
                        "explanation_uz": "Ilova/platforma orqali ishlatilgan o‘quv materiallarini almashish haqida (D).",
                        "explanation_ru": "О платформе для обмена учебными материалами (D).",
                        "explanation_de": "Plattform zum Weitergeben und Tauschen von Lernmaterialien (D).",
                    },
                    {
                        "id": "B_L1_3",
                        "type": "matching_choice",
                        "points": 1.0,
                        "text_de": (
                            "Text 3: Viele ältere Patientinnen und Patienten freuen sich über Gespräche "
                            "in ihrer Muttersprache. Das Städtische Krankenhaus sucht daher ehrenamtliche "
                            "Helfer, die zwei Stunden pro Woche Zeit für Spaziergänge im Garten oder zum "
                            "Vorlesen mitbringen."
                        ),
                        "correct_answer": "A",
                        "skill_tags": ["Lesen: Globalverstehen", "Wortschatz: Ehrenamt"],
                        "explanation_uz": "Shifoxona ikki tilda gaplashadigan ko‘ngillilarni qidirmoqda (A).",
                        "explanation_ru": "Клиника ищет двуязычных волонтёров для посещения пациентов (A).",
                        "explanation_de": "Krankenhaus sucht zweisprachige Ehrenamtliche -> Überschrift A.",
                    },
                    {
                        "id": "B_L1_4",
                        "type": "matching_choice",
                        "points": 1.0,
                        "text_de": (
                            "Text 4: Wer ab dem kommenden Monat im Viertel rund um den Nordbahnhof sein "
                            "Auto länger als zwei Stunden auf öffentlichen Straßen abstellen möchte, "
                            "benötigt einen kostenpflichtigen Bewohnerausweis. Auswärtige Gäste zahlen "
                            "einen Stundentarif am Automaten."
                        ),
                        "correct_answer": "F",
                        "skill_tags": ["Lesen: Globalverstehen", "Wortschatz: Stadt & Verwaltung"],
                        "explanation_uz": "Turar-joy hududida mashina qo‘yish uchun yangi to‘lov qoidalari (F).",
                        "explanation_ru": "О новых платных правилах парковки в жилом районе (F).",
                        "explanation_de": "Kostenpflichtiger Bewohnerausweis und Stundentarif fürs Parken (F).",
                    },
                ],
            },
            "part2": {
                "part_label": "Teil 2 · Detailverstehen (Sachtext)",
                "instructions_de": "Lesen Sie den folgenden Artikel und lösen Sie die Aufgaben 5–8.",
                "title_de": "Vier-Tage-Woche im Praxistest: Was zeigt sich nach einem Jahr?",
                "passage_de": (
                    "Immer mehr mittelständische Unternehmen testen in Deutschland neue Arbeitsmodelle, "
                    "um Fachkräfte zu gewinnen und langfristig zu halten. Ein Handwerksbetrieb in "
                    "Baden-Württemberg hat vor zwölf Monaten die Vier-Tage-Woche bei vollem Gehalt "
                    "eingeführt. Dabei arbeiten die Teams von Montag bis Donnerstag jeweils neun Stunden "
                    "statt wie früher fünf Tage lang acht Stunden. Auf den ersten Blick sinkt die "
                    "wöchentliche Arbeitszeit um vier Stunden, doch Geschäftsführer Thomas Richter "
                    "berichtet von überraschend stabilen Umsätzen: Durch kürzere Besprechungen und "
                    "bessere Routenplanung bei Kundenbesuchen verliert das Team deutlich weniger Zeit. "
                    "Auch die Zahl der Krankheitstage ist um fast ein Viertel zurückgegangen. "
                    "Allerdings funktioniert das Modell nicht in jeder Branche problemlos – etwa dann, "
                    "wenn ein Laden sechs Tage pro Woche für Laufkundschaft geöffnet bleiben muss."
                ),
                "items": [
                    {
                        "id": "B_L2_1",
                        "type": "true_false",
                        "points": 1.0,
                        "prompt_de": "Die Mitarbeitenden verdienen seit Einführung der Vier-Tage-Woche weniger Geld.",
                        "options": [
                            {"value": "true", "label": "Richtig"},
                            {"value": "false", "label": "Falsch"},
                        ],
                        "correct_answer": "false",
                        "skill_tags": ["Lesen: Detailverstehen"],
                        "explanation_uz": "Matnda 'bei vollem Gehalt' (to‘liq maosh saqlangan holda) deyilgan -> Falsch.",
                        "explanation_ru": "Указано 'bei vollem Gehalt' (при полной зарплате) -> Falsch.",
                        "explanation_de": "Die Vier-Tage-Woche gilt 'bei vollem Gehalt' -> Falsch.",
                    },
                    {
                        "id": "B_L2_2",
                        "type": "true_false",
                        "points": 1.0,
                        "prompt_de": "Die Zahl der Krankheitstage hat sich im Betrieb spürbar verringert.",
                        "options": [
                            {"value": "true", "label": "Richtig"},
                            {"value": "false", "label": "Falsch"},
                        ],
                        "correct_answer": "true",
                        "skill_tags": ["Lesen: Detailverstehen"],
                        "explanation_uz": "Kasallik kunlari deyarli chorak qismga kamaygan -> Richtig.",
                        "explanation_ru": "Количество больничных дней снизилось почти на четверть -> Richtig.",
                        "explanation_de": "Die Krankheitstage sind um fast ein Viertel zurückgegangen -> Richtig.",
                    },
                    {
                        "id": "B_L2_3",
                        "type": "multiple_choice",
                        "points": 1.0,
                        "prompt_de": "Warum bleibt der Umsatz trotz kürzerer Wochenarbeitszeit stabil?",
                        "options": [
                            {"value": "a", "label": "a) Der Betrieb hat die Preise für Kunden deutlich erhöht."},
                            {"value": "b", "label": "b) Besprechungen und Fahrten zu Kunden sind effizienter organisiert."},
                            {"value": "c", "label": "c) Die Beschäftigten erledigen Büroarbeit am Wochenende."},
                        ],
                        "correct_answer": "b",
                        "skill_tags": ["Lesen: Detailverstehen"],
                        "explanation_uz": "Yig‘ilishlar qisqarib, mijozlarga borish yo‘nalishlari yaxshilangani uchun (b).",
                        "explanation_ru": "Благодаря более коротким совещаниям и лучшему планированию маршрутов (b).",
                        "explanation_de": "Kürzere Besprechungen und bessere Routenplanung sparen Zeit (b).",
                    },
                    {
                        "id": "B_L2_4",
                        "type": "multiple_choice",
                        "points": 1.0,
                        "prompt_de": "Wo sieht der Text Grenzen für die Vier-Tage-Woche?",
                        "options": [
                            {"value": "a", "label": "a) In Geschäften mit langen, festen Öffnungszeiten für Laufkundschaft"},
                            {"value": "b", "label": "b) In kleinen Familienbetrieben außerhalb großer Städte"},
                            {"value": "c", "label": "c) Bei neuen Mitarbeitenden während der Probezeit"},
                        ],
                        "correct_answer": "a",
                        "skill_tags": ["Lesen: Schlussfolgerung"],
                        "explanation_uz": "Do‘kon haftada 6 kun ochiq turishi kerak bo‘lgan sohalarda qiyin ekani yozilgan (a).",
                        "explanation_ru": "Сложно там, где магазин должен быть открыт шесть дней в неделю (a).",
                        "explanation_de": "Wenn ein Laden sechs Tage pro Woche geöffnet bleiben muss (a).",
                    },
                ],
            },
        },
        "sprachbausteine": {
            "section_code": "sprachbausteine",
            "title_de": "Sprachbausteine · Grammatik & Wortschatz (Form B)",
            "time_limit_seconds": 240,
            "instructions_de": (
                "Lesen Sie die folgende E-Mail und wählen Sie für jede Lücke (1–8) "
                "das passende Wort aus."
            ),
            "passage_de": (
                "Sehr geehrte Frau Sommer,\n\n"
                "vielen Dank für die schnelle Rückmeldung auf meine Bewerbung. Gerne komme ich "
                "am kommenden Dienstag um 10:00 Uhr zum Vorstellungsgespräch in Ihr Haus. "
                "Ich interessiere mich besonders [[1]] die Stelle in der Projektkoordination, "
                "[[2]] ich bereits zwei Jahre lang internationale Teams unterstützt habe.\n\n"
                "[[3]] meines Praktikums in München konnte ich wertvolle Erfahrungen im "
                "Kundenkontakt sammeln. Da ich zurzeit noch in einem ungekündigten Arbeitsverhältnis "
                "stehe, möchte ich Sie bitten, meine Unterlagen vertraulich zu [[4]]. "
                "Leider weiß ich noch nicht genau, [[5]] ich vom Hauptbahnhof lieber die "
                "Straßenbahn oder das Fahrrad nehmen soll. Könnten Sie mir kurz mitteilen, "
                "[[6]] Eingang für Besucher vorgesehen ist?\n\n"
                "Falls Sie vorab weitere Zeugnisse benötigen, [[7]] ich Ihnen diese "
                "selbstverständlich sofort zusenden. Ich freue mich darauf, Sie persönlich "
                "kennenzulernen, [[8]] der Termin am Vormittag stattfindet.\n\n"
                "Mit freundlichen Grüßen\nSamir Karimov"
            ),
            "items": [
                {
                    "id": "B_SB_1",
                    "gap_number": 1,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) an"},
                        {"value": "b", "label": "b) für"},
                        {"value": "c", "label": "c) über"},
                    ],
                    "correct_answer": "b",
                    "skill_tags": ["Grammatik: Verben mit Präpositionen"],
                    "explanation_uz": "'sich interessieren für + Akkusativ' birikmasi ishlatiladi (b).",
                    "explanation_ru": "Устойчивое управление: 'sich interessieren für' (b).",
                    "explanation_de": "Festes Verb-Präposition-Paar: 'sich interessieren für'.",
                },
                {
                    "id": "B_SB_2",
                    "gap_number": 2,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) denn"},
                        {"value": "b", "label": "b) weil"},
                        {"value": "c", "label": "c) darum"},
                    ],
                    "correct_answer": "b",
                    "skill_tags": ["Grammatik: Nebensätze & Wortstellung"],
                    "explanation_uz": "Yordamchi fe’l ('habe') gap oxirida turgani uchun 'weil' ergashtiruvchi bog‘lovchisi kerak (b).",
                    "explanation_ru": "Глагол 'habe' в конце предложения — требуется подчинительный союз 'weil' (b).",
                    "explanation_de": "Nebensatz mit Verbendstellung ('habe'): 'weil'.",
                },
                {
                    "id": "B_SB_3",
                    "gap_number": 3,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) Während"},
                        {"value": "b", "label": "b) Nach"},
                        {"value": "c", "label": "c) Trotz"},
                    ],
                    "correct_answer": "a",
                    "skill_tags": ["Grammatik: Präpositionen mit Genitiv"],
                    "explanation_uz": "Genitiv ('meines Praktikums') va vaqt davomiyligi uchun 'Während' to‘g‘ri (a).",
                    "explanation_ru": "С родительным падежом времени ('meines Praktikums') используется 'Während' (a).",
                    "explanation_de": "Temporale Präposition mit Genitiv: 'Während meines Praktikums'.",
                },
                {
                    "id": "B_SB_4",
                    "gap_number": 4,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) behandeln"},
                        {"value": "b", "label": "b) bedienen"},
                        {"value": "c", "label": "c) behalten"},
                    ],
                    "correct_answer": "a",
                    "skill_tags": ["Wortschatz: Beruf & Formelle E-Mail"],
                    "explanation_uz": "Ma’lumotni maxfiy saqlab ko‘rib chiqish — 'vertraulich behandeln' (a).",
                    "explanation_ru": "Устойчивое выражение: 'vertraulich behandeln' (рассматривать конфиденциально) (a).",
                    "explanation_de": "Feste Kollokation im Bewerbungskontext: 'vertraulich behandeln'.",
                },
                {
                    "id": "B_SB_5",
                    "gap_number": 5,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) ob"},
                        {"value": "b", "label": "b) was"},
                        {"value": "c", "label": "c) wann"},
                    ],
                    "correct_answer": "a",
                    "skill_tags": ["Grammatik: Indirekte Fragen (ob)"],
                    "explanation_uz": "Tanlovli ha/yo‘q bilvosita savoli uchun 'ob' ishlatiladi (a).",
                    "explanation_ru": "Для косвенного альтернативного вопроса используется 'ob' (a).",
                    "explanation_de": "Indirekte Entscheidungsfrage ('ob ... oder ...'): 'ob'.",
                },
                {
                    "id": "B_SB_6",
                    "gap_number": 6,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) welcher"},
                        {"value": "b", "label": "b) welchen"},
                        {"value": "c", "label": "c) welches"},
                    ],
                    "correct_answer": "a",
                    "skill_tags": ["Grammatik: Adjektiv-/Artikeldeklination"],
                    "explanation_uz": "'der Eingang' (maskulin, Nominativ — gapning egasi): 'welcher Eingang' (a).",
                    "explanation_ru": "'der Eingang' здесь подлежащее (м.р., Nominativ): 'welcher' (a).",
                    "explanation_de": "Subjekt im Maskulinum Singular Nominativ: 'welcher Eingang'.",
                },
                {
                    "id": "B_SB_7",
                    "gap_number": 7,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) kann"},
                        {"value": "b", "label": "b) werde"},
                        {"value": "c", "label": "c) möchte"},
                    ],
                    "correct_answer": "a",
                    "skill_tags": ["Grammatik: Modalverben & Satzbau"],
                    "explanation_uz": "Ergash gapdan keyin fe’l 1-o‘rinda va oxirida 'zusenden' bor: 'kann ich Ihnen ... zusenden' (a/b ham mumkin, eng tabiiy rasmiy shakl 'kann').",
                    "explanation_ru": "После придаточного на 1-м месте стоит глагол: 'kann ich Ihnen ... zusenden' (a).",
                    "explanation_de": "Verb-Erst-Stellung im Hauptsatz nach Konditionalsatz: 'kann'.",
                },
                {
                    "id": "B_SB_8",
                    "gap_number": 8,
                    "type": "multiple_choice",
                    "points": 1.0,
                    "options": [
                        {"value": "a", "label": "a) obwohl"},
                        {"value": "b", "label": "b) da"},
                        {"value": "c", "label": "c) bevor"},
                    ],
                    "correct_answer": "b",
                    "skill_tags": ["Grammatik: Nebensätze & Wortstellung"],
                    "explanation_uz": "Ertalabki vaqt qulay sabab bo‘lgani uchun 'da' (chunki) mos keladi (b).",
                    "explanation_ru": "Здесь указывается причина, логично подходящая по смыслу — 'da' (b).",
                    "explanation_de": "Kausale Begründung im Nachfeld: 'da der Termin am Vormittag stattfindet'.",
                },
            ],
        },
    },
}


# ---------------------------------------------------------------------------
# Stage 2 Tier-Adapted Bank (A2 / B1 / B2 × Variant A / B)
# ---------------------------------------------------------------------------

STAGE2_BANK: dict[str, dict[str, dict[str, Any]]] = {
    "A": {
        "A1": {
            "hoeren": {
                "section_code": "hoeren",
                "title_de": "Hörverstehen · A1 Einstieg",
                "time_limit_seconds": 240,
                "tracks": [
                    {
                        "track_id": "A_A1_H_T1",
                        "part_label": "Teil 1 · Kurze Ansage (2× hören)",
                        "title_de": "Öffnungszeiten der Bäckerei",
                        "max_replays": 2,
                        "prep_seconds": 15,
                        "audio_script_de": (
                            "Guten Tag! Die Bäckerei Sonnenschein ist von Montag bis Samstag von sieben "
                            "bis achtzehn Uhr geöffnet. Am Sonntag ist geschlossen."
                        ),
                        "questions": [
                            {
                                "id": "A_A1_H1",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Die Bäckerei ist am Sonntag geöffnet.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "false",
                                "skill_tags": ["Hören: A1 Öffnungszeiten"],
                                "explanation_uz": "Matnda yakshanba kuni yopiq ('geschlossen') ekani aytildi -> Falsch.",
                                "explanation_ru": "В воскресенье пекарня закрыта -> Falsch.",
                                "explanation_de": "Am Sonntag ist geschlossen -> Falsch.",
                            },
                            {
                                "id": "A_A1_H2",
                                "type": "multiple_choice",
                                "points": 1.0,
                                "prompt_de": "Wann öffnet die Bäckerei?",
                                "options": [
                                    {"value": "a", "label": "a) Um 7:00 Uhr"},
                                    {"value": "b", "label": "b) Um 9:00 Uhr"},
                                    {"value": "c", "label": "c) Um 18:00 Uhr"},
                                ],
                                "correct_answer": "a",
                                "skill_tags": ["Hören: A1 Uhrzeit"],
                                "explanation_uz": "Nonvoyxona soat 7:00 da ochiladi ('von sieben bis achtzehn Uhr') -> a.",
                                "explanation_ru": "Пекарня открывается в 7:00 -> a.",
                                "explanation_de": "Öffnung um sieben Uhr -> a.",
                            },
                        ],
                    },
                    {
                        "track_id": "A_A1_H_T2",
                        "part_label": "Teil 2 · Vorstellung (2× hören)",
                        "title_de": "Hallo, ich bin Sara",
                        "max_replays": 2,
                        "prep_seconds": 15,
                        "audio_script_de": (
                            "Hallo! Ich heiße Sara. Ich komme aus Taschkent und wohne jetzt in Berlin. "
                            "Ich lerne Deutsch im Kurs und trinke gern Tee."
                        ),
                        "questions": [
                            {
                                "id": "A_A1_H3",
                                "type": "multiple_choice",
                                "points": 1.0,
                                "prompt_de": "Wo wohnt Sara jetzt?",
                                "options": [
                                    {"value": "a", "label": "a) In Hamburg"},
                                    {"value": "b", "label": "b) In Berlin"},
                                    {"value": "c", "label": "c) In München"},
                                ],
                                "correct_answer": "b",
                                "skill_tags": ["Hören: A1 Vorstellung"],
                                "explanation_uz": "Sara hozir Berlinda yashaydi -> b.",
                                "explanation_ru": "Сара сейчас живёт в Берлине -> b.",
                                "explanation_de": "Sara wohnt jetzt in Berlin -> b.",
                            },
                        ],
                    },
                ],
            },
            "schreiben": {
                "section_code": "schreiben",
                "title_de": "Schreiben · A1 Kurze Nachricht",
                "time_limit_seconds": 300,
                "min_words": 20,
                "max_words": 60,
                "prompt_de": (
                    "Schreiben Sie eine kurze Nachricht an Ihren neuen Freund Tim (ca. 30 Wörter):"
                ),
                "leitpunkte": [
                    "Sagen Sie Ihren Namen und woher Sie kommen.",
                    "Schreiben Sie, was Sie gern machen.",
                    "Schlagen Sie ein Treffen zum Kaffee vor.",
                ],
            },
            "sprechen": {
                "section_code": "sprechen",
                "title_de": "Sprechen · A1 Vorstellung & Einkaufen",
                "part_a": {
                    "label": "Teil 1 · Sich vorstellen (ca. 30 Sek.)",
                    "prompt_de": "Sagen Sie Ihren Namen, Ihr Land, Ihren Wohnort und Ihre Hobbys.",
                    "guiding_points": ["Name", "Land / Stadt", "Sprachen / Hobby"],
                },
                "part_b": {
                    "label": "Teil 2 · In der Bäckerei (2–3 Runden)",
                    "prompt_de": "Kaufen Sie Brot und Kaffee und fragen Sie nach dem Preis.",
                    "starter_examiner_de": "Guten Tag! Willkommen in der Bäckerei. Was möchten Sie bitte?",
                    "fallback_replies_de": [
                        "Gern! Hier sind zwei Brötchen und ein Kaffee. Das kostet vier Euro.",
                        "Vielen Dank! Auf Wiedersehen!",
                    ],
                },
            },
        },
        "A2": {
            "hoeren": {
                "section_code": "hoeren",
                "title_de": "Hörverstehen · A2 Anpassung",
                "time_limit_seconds": 300,
                "tracks": [
                    {
                        "track_id": "A_A2_H_T1",
                        "part_label": "Teil 1 · Kurze Aussagen (1× hören)",
                        "title_de": "Alltag und Einkaufen",
                        "max_replays": 1,
                        "prep_seconds": 20,
                        "audio_script_de": (
                            "Sprecher eins: Ich kaufe mein Gemüse am liebsten auf dem kleinen Markt am Samstag, "
                            "weil alles frisch ist. Im Supermarkt gehe ich nur schnell Getränke und Reis holen. "
                            "Sprecherin zwei: Nach der Arbeit habe ich meistens keine Lust mehr zu kochen. "
                            "Deshalb bestelle ich dienstags und donnerstags oft eine warme Suppe nach Hause."
                        ),
                        "questions": [
                            {
                                "id": "A_A2_H1",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Der erste Sprecher kauft frisches Gemüse meistens im Supermarkt.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "false",
                                "skill_tags": ["Hören: Globalverstehen"],
                                "explanation_uz": "U sabzavotni shanba kuni kichik bozordan olishini aytdi (Falsch).",
                                "explanation_ru": "Он покупает овощи на маленьком рынке по субботам (Falsch).",
                                "explanation_de": "Er kauft Gemüse am liebsten auf dem kleinen Markt -> Falsch.",
                            },
                            {
                                "id": "A_A2_H2",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Die zweite Sprecherin kocht nach der Arbeit nicht jeden Tag selbst.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "true",
                                "skill_tags": ["Hören: Globalverstehen"],
                                "explanation_uz": "Ishdan keyin pishirishga xohishi bo‘lmagani uchun sho‘rva buyurtma qiladi (Richtig).",
                                "explanation_ru": "После работы она часто заказывает суп домой (Richtig).",
                                "explanation_de": "Sie bestellt dienstags und donnerstags oft Suppe -> Richtig.",
                            },
                        ],
                    },
                    {
                        "track_id": "A_A2_H_T2",
                        "part_label": "Teil 2 · Gespräch im Büro (2× hören)",
                        "title_de": "Terminverschiebung",
                        "max_replays": 2,
                        "prep_seconds": 25,
                        "audio_script_de": (
                            "Hallo Frau Klein, hier spricht Herr Weber aus der Praxis am Schillerplatz. "
                            "Wir hatten für morgen um zehn Uhr Ihren Kontrolltermin eingetragen. "
                            "Leider ist unsere Ärztin morgen Vormittag auf einer Fortbildung. "
                            "Könnten Sie stattdessen am Donnerstag um sechzehn Uhr dreißig kommen? "
                            "Bitte rufen Sie uns bis siebzehn Uhr zurück oder schreiben Sie eine kurze SMS."
                        ),
                        "questions": [
                            {
                                "id": "A_A2_H3",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Der ursprüngliche Termin war für zehn Uhr morgens geplant.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "true",
                                "skill_tags": ["Hören: Zahlen & Uhrzeiten"],
                                "explanation_uz": "Ertaga soat 10:00 ga belgilangan edi (Richtig).",
                                "explanation_ru": "Изначально приём был назначен на 10 утра (Richtig).",
                                "explanation_de": "Für morgen um zehn Uhr eingetragen -> Richtig.",
                            },
                            {
                                "id": "A_A2_H4",
                                "type": "multiple_choice",
                                "points": 1.0,
                                "prompt_de": "Wann schlägt die Praxis den neuen Termin vor?",
                                "options": [
                                    {"value": "a", "label": "a) Am Mittwoch um 10:00 Uhr"},
                                    {"value": "b", "label": "b) Am Donnerstag um 16:30 Uhr"},
                                    {"value": "c", "label": "c) Am Freitag um 17:00 Uhr"},
                                ],
                                "correct_answer": "b",
                                "skill_tags": ["Hören: Zahlen & Uhrzeiten"],
                                "explanation_uz": "Payshanba kuni soat 16:30 ('sechzehn Uhr dreißig') taklif qilindi (b).",
                                "explanation_ru": "Предложен четверг в 16:30 (b).",
                                "explanation_de": "Donnerstag um 16:30 Uhr -> b.",
                            },
                        ],
                    },
                    {
                        "track_id": "A_A2_H_T3",
                        "part_label": "Teil 3 · Durchsage (2× hören)",
                        "title_de": "Wetter & Freizeit",
                        "max_replays": 2,
                        "prep_seconds": 20,
                        "audio_script_de": (
                            "Und hier noch ein Hinweis für das Stadtfest am Sonntag: "
                            "Wegen der erwarteten Regenschauer am Vormittag beginnen die Konzerte nicht im Park, "
                            "sondern erst um dreizehn Uhr in der großen Markthalle. Der Eintritt bleibt für Kinder frei."
                        ),
                        "questions": [
                            {
                                "id": "A_A2_H5",
                                "type": "multiple_choice",
                                "points": 1.0,
                                "prompt_de": "Wo finden die Konzerte am Sonntag statt?",
                                "options": [
                                    {"value": "a", "label": "a) Im Stadtpark"},
                                    {"value": "b", "label": "b) In der großen Markthalle"},
                                    {"value": "c", "label": "c) Vor dem Bahnhof"},
                                ],
                                "correct_answer": "b",
                                "skill_tags": ["Hören: Selektives Verstehen"],
                                "explanation_uz": "Yomg‘ir sabab konsertlar Markthalle ichida o‘tkaziladi (b).",
                                "explanation_ru": "Из-за дождя концерты пройдут в большом крытом рынке Markthalle (b).",
                                "explanation_de": "In der großen Markthalle -> b.",
                            },
                            {
                                "id": "A_A2_H6",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Kinder müssen für das Fest eine kleine Karte kaufen.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "false",
                                "skill_tags": ["Hören: Selektives Verstehen"],
                                "explanation_uz": "Bolalar uchun kirish bepul ('Eintritt bleibt für Kinder frei') -> Falsch.",
                                "explanation_ru": "Вход для детей остаётся бесплатным -> Falsch.",
                                "explanation_de": "Der Eintritt bleibt für Kinder frei -> Falsch.",
                            },
                        ],
                    },
                ],
            },
            "schreiben": {
                "section_code": "schreiben",
                "title_de": "Schreiben · A2 Kurznachricht",
                "time_limit_seconds": 300,
                "min_words": 35,
                "max_words": 80,
                "prompt_de": (
                    "Ihr Freund Tim möchte Sie am Wochenende besuchen. Schreiben Sie ihm eine kurze E-Mail (ca. 45–60 Wörter):"
                ),
                "leitpunkte": [
                    "Sagen Sie, wann Sie Zeit haben (Tag und Uhrzeit).",
                    "Beschreiben Sie kurz, wie man zu Ihrer Wohnung kommt.",
                    "Schlagen Sie vor, was Sie zusammen machen können.",
                ],
            },
            "sprechen": {
                "section_code": "sprechen",
                "title_de": "Sprechen · A2 Alltag & Planen",
                "part_a": {
                    "label": "Teil 1 · Über sich und den Alltag sprechen (ca. 45–60 Sek.)",
                    "prompt_de": (
                        "Stellen Sie sich kurz vor und erzählen Sie über Ihren typischen Tag: "
                        "Wann stehen Sie auf? Was machen Sie vormittags? Was tun Sie am Abend zur Entspannung?"
                    ),
                    "guiding_points": ["Name & Wohnort/Beruf", "Tagesablauf (Morgen/Mittag)", "Freizeit am Abend"],
                },
                "part_b": {
                    "label": "Teil 2 · Gemeinsam etwas planen (2–3 Runden mit AI-Prüfer)",
                    "prompt_de": (
                        "Sie möchten am Samstag zusammen mit einem Freund kochen. "
                        "Besprechen Sie: Welches Gericht? Wann einkaufen? Wer kauft was?"
                    ),
                    "starter_examiner_de": (
                        "Hallo! Schön, dass wir am Samstag zusammen kochen wollen. "
                        "Was möchtest du denn am liebsten zubereiten und um wie viel Uhr treffen wir uns?"
                    ),
                    "fallback_replies_de": [
                        "Das klingt lecker! Sollen wir die Zutaten schon am Samstagvormittag zusammen auf dem Markt kaufen?",
                        "Super, dann bringe ich die Getränke und das Brot mit. Passt es dir um 11 Uhr vor dem Markt?",
                        "Alles klar, dann machen wir das genauso. Vielen Dank für das Gespräch!",
                    ],
                },
            },
        },
        "B1": {
            "hoeren": {
                "section_code": "hoeren",
                "title_de": "Hörverstehen · B1 Standard",
                "time_limit_seconds": 360,
                "tracks": [
                    {
                        "track_id": "A_B1_H_T1",
                        "part_label": "Teil 1 · Kurze Meinungen (1× hören)",
                        "title_de": "Arbeiten im Homeoffice",
                        "max_replays": 1,
                        "prep_seconds": 20,
                        "audio_script_de": (
                            "Aussage eins: Seit ich dreimal pro Woche von zu Hause arbeite, spare ich jeden "
                            "Tag fast anderthalb Stunden Fahrzeit. Trotzdem fehlt mir manchmal der kurze "
                            "Austausch in der Kaffeeküche mit den Kolleginnen. "
                            "Aussage zwei: Ich habe gemerkt, dass ich im Büro viel konzentrierter bin, weil "
                            "mein Schreibtisch zu Hause direkt neben der Küche steht und mich oft etwas ablenkt."
                        ),
                        "questions": [
                            {
                                "id": "A_B1_H1",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Die erste Person arbeitet an allen fünf Werktagen ausschließlich im Homeoffice.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "false",
                                "skill_tags": ["Hören: Globalverstehen"],
                                "explanation_uz": "U haftada uch marta ('dreimal pro Woche') uydan ishlaydi -> Falsch.",
                                "explanation_ru": "Он работает из дома три раза в неделю ('dreimal pro Woche') -> Falsch.",
                                "explanation_de": "Nur dreimal pro Woche im Homeoffice -> Falsch.",
                            },
                            {
                                "id": "A_B1_H2",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Die zweite Person kann sich am Arbeitsplatz im Büro besser konzentrieren als daheim.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "true",
                                "skill_tags": ["Hören: Globalverstehen"],
                                "explanation_uz": "Ofisda diqqatini yaxshiroq jamlashini aytdi -> Richtig.",
                                "explanation_ru": "Второй говорящий лучше концентрируется в офисе -> Richtig.",
                                "explanation_de": "Im Büro ist die Konzentration höher -> Richtig.",
                            },
                        ],
                    },
                    {
                        "track_id": "A_B1_H_T2",
                        "part_label": "Teil 2 · Radiointerview (2× hören)",
                        "title_de": "Ehrenamtliche Nachbarschaftshilfe",
                        "max_replays": 2,
                        "prep_seconds": 30,
                        "audio_script_de": (
                            "Moderator: Frau Berg, Ihr Verein vermittelt seit drei Jahren Alltagshilfe im Viertel. "
                            "Wer meldet sich bei Ihnen? "
                            "Frau Berg: Vor allem ältere Menschen, die Unterstützung beim Einkaufen oder bei "
                            "Formularen brauchen, aber auch junge Familien, die ab und zu eine Kinderbetreuung "
                            "suchen. Wichtig ist uns, dass kein Geld gezahlt wird: Wer heute jemandem hilft, "
                            "bekommt Zeitpunkte gutgeschrieben und kann später selbst Hilfe anfordern. "
                            "Zurzeit nehmen rund zweihundertvierzig Personen regelmäßig an diesem Tauschsystem teil."
                        ),
                        "questions": [
                            {
                                "id": "A_B1_H3",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Für die vermittelte Hilfe im Viertel erhalten die Helfer einen festen Stundenlohn.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "false",
                                "skill_tags": ["Hören: Detailverstehen"],
                                "explanation_uz": "Pul to‘lanmaydi, vaqt ballari ('Zeitpunkte') yoziladi -> Falsch.",
                                "explanation_ru": "Деньги не платятся, начисляются баллы времени -> Falsch.",
                                "explanation_de": "Kein Geld, sondern Zeitpunkte -> Falsch.",
                            },
                            {
                                "id": "A_B1_H4",
                                "type": "multiple_choice",
                                "points": 1.0,
                                "prompt_de": "Wie viele Menschen machen aktuell regelmäßig beim Verein mit?",
                                "options": [
                                    {"value": "a", "label": "a) Etwa 140 Personen"},
                                    {"value": "b", "label": "b) Rund 240 Personen"},
                                    {"value": "c", "label": "c) Über 420 Personen"},
                                ],
                                "correct_answer": "b",
                                "skill_tags": ["Hören: Zahlen & Uhrzeiten"],
                                "explanation_uz": "Taxminan 240 kishi ('zweihundertvierzig') qatnashmoqda (b).",
                                "explanation_ru": "Около 240 человек ('zweihundertvierzig') (b).",
                                "explanation_de": "Rund zweihundertvierzig Personen -> b.",
                            },
                        ],
                    },
                    {
                        "track_id": "A_B1_H_T3",
                        "part_label": "Teil 3 · Durchsage (2× hören)",
                        "title_de": "Verkehrsinformation & Bahn",
                        "max_replays": 2,
                        "prep_seconds": 20,
                        "audio_script_de": (
                            "Achtung, eine Information für Fahrgäste in Richtung Hannover: "
                            "Der Intercity 204 fällt heute wegen einer technischen Störung zwischen Göttingen "
                            "und Hannover aus. Bitte nutzen Sie stattdessen den Regionalexpress RE 2 um "
                            "elf Uhr fünfzehn von Gleis neun. Ihre Sitzplatzreservierungen können im "
                            "Reisezentrum kostenlos erstattet werden."
                        ),
                        "questions": [
                            {
                                "id": "A_B1_H5",
                                "type": "multiple_choice",
                                "points": 1.0,
                                "prompt_de": "Welchen Zug sollen die Reisenden nach Hannover nehmen?",
                                "options": [
                                    {"value": "a", "label": "a) Den Intercity 204 auf Gleis neun"},
                                    {"value": "b", "label": "b) Den Regionalexpress RE 2 um 11:15 Uhr"},
                                    {"value": "c", "label": "c) Einen Ersatzbus vor dem Reisezentrum"},
                                ],
                                "correct_answer": "b",
                                "skill_tags": ["Hören: Selektives Verstehen", "Hören: Zahlen & Uhrzeiten"],
                                "explanation_uz": "IC 204 bekor qilingan, 11:15 da 9-yo‘ldan ketadigan RE 2 ga chiqish kerak (b).",
                                "explanation_ru": "IC 204 отменён, следует пересесть на RE 2 в 11:15 с пути 9 (b).",
                                "explanation_de": "Regionalexpress RE 2 um 11:15 Uhr von Gleis neun -> b.",
                            },
                            {
                                "id": "A_B1_H6",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Für die Rückerstattung der Sitzplatzreservierung wird eine Gebühr verlangt.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "false",
                                "skill_tags": ["Hören: Detailverstehen"],
                                "explanation_uz": "O‘rin bronini qaytarish bepul ('kostenlos erstattet') -> Falsch.",
                                "explanation_ru": "Возврат платы за бронирование места бесплатный -> Falsch.",
                                "explanation_de": "Kostenlos erstattet -> Falsch.",
                            },
                        ],
                    },
                ],
            },
            "schreiben": {
                "section_code": "schreiben",
                "title_de": "Schreiben · B1 Persönliche E-Mail",
                "time_limit_seconds": 300,
                "min_words": 60,
                "max_words": 120,
                "prompt_de": (
                    "Sie haben vor kurzem einen neuen Deutschkurs begonnen. Schreiben Sie Ihrem "
                    "Bekannten Daniel eine E-Mail (ca. 70–90 Wörter) und gehen Sie auf alle drei Punkte ein:"
                ),
                "leitpunkte": [
                    "Berichten Sie, wie der Unterricht aufgebaut ist und was Ihnen gefällt.",
                    "Erklären Sie, welches Thema für Sie noch schwierig ist.",
                    "Laden Sie Daniel ein, nächste Woche gemeinsam für die Prüfung zu lernen.",
                ],
            },
            "sprechen": {
                "section_code": "sprechen",
                "title_de": "Sprechen · B1 Erfahrung & Gemeinsam planen",
                "part_a": {
                    "label": "Teil 1 · Über eine Erfahrung berichten (ca. 60 Sek.)",
                    "prompt_de": (
                        "Erzählen Sie von einem Kurs, einem Ausflug oder einer Veranstaltung, an der Sie "
                        "teilgenommen haben: Wann und wo war das? Was genau haben Sie dort gemacht? "
                        "Was war besonders positiv oder überraschend?"
                    ),
                    "guiding_points": ["Zeit, Ort & Anlass", "Ablauf / Aktivitäten (Perfekt)", "Persönliche Bewertung"],
                },
                "part_b": {
                    "label": "Teil 2 · Gemeinsam etwas planen (3 Runden mit AI-Prüfer)",
                    "prompt_de": (
                        "Ihre Lerngruppe möchte am nächsten Sonntag einen kleinen Lern- und "
                        "Kulturausflug in der Stadt organisieren. Planen Sie gemeinsam: "
                        "Zielort, Uhrzeit, Verkehrsmittel und Verpflegung."
                    ),
                    "starter_examiner_de": (
                        "Hallo! Wir sollen für Sonntag den gemeinsamen Lernausflug unserer Gruppe planen. "
                        "Welchen Ort würdest du vorschlagen und wann sollen wir losgehen?"
                    ),
                    "fallback_replies_de": [
                        "Ein guter Vorschlag! Allerdings könnte das Museum am Nachmittag sehr voll sein. Was hältst du davon, wenn wir uns schon um zehn Uhr treffen?",
                        "Einverstanden! Wie fahren wir am besten dorthin und wer kümmert sich um Snacks und Getränke für die Pause?",
                        "Das klingt nach einem sehr guten Plan. Ich schreibe gleich unserer Gruppe eine Nachricht. Vielen Dank!",
                    ],
                },
            },
        },
        "B2": {
            "hoeren": {
                "section_code": "hoeren",
                "title_de": "Hörverstehen · B2 Vertiefung",
                "time_limit_seconds": 360,
                "tracks": [
                    {
                        "track_id": "A_B2_H_T1",
                        "part_label": "Teil 1 · Kommentare (1× hören)",
                        "title_de": "Digitales Lernen an Hochschulen",
                        "max_replays": 1,
                        "prep_seconds": 20,
                        "audio_script_de": (
                            "Kommentar eins: Aufgezeichnete Vorlesungen sind für Studierende mit Nebenjob ein "
                            "enormer Vorteil, sofern die Seminare weiterhin in Präsenz stattfinden und Raum "
                            "für kritische Diskussionen lassen. "
                            "Kommentar zwei: Wer glaubt, reine Videoplattformen könnten echte Laborpraktika "
                            "ersetzen, unterschätzt, wie wichtig Teamarbeit und unmittelbare Rückfragen sind."
                        ),
                        "questions": [
                            {
                                "id": "A_B2_H1",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Der erste Kommentar lehnt aufgezeichnete Vorlesungen grundsätzlich ab.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "false",
                                "skill_tags": ["Hören: B2 Standpunkt erkennen"],
                                "explanation_uz": "U yozib olingan ma’ruzalarni ishlovchi talabalar uchun katta foyda deb hisoblaydi -> Falsch.",
                                "explanation_ru": "Автор считает видеолекции огромным плюсом для работающих студентов -> Falsch.",
                                "explanation_de": "Er sieht sie als enormen Vorteil, wenn Seminare in Präsenz bleiben -> Falsch.",
                            },
                            {
                                "id": "A_B2_H2",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Der zweite Sprecher hält persönliche Rückfragen und Zusammenarbeit im Labor für unersetzlich.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "true",
                                "skill_tags": ["Hören: B2 Standpunkt erkennen"],
                                "explanation_uz": "Video platformalar laboratoriya va jamoaviy ish o‘rnini bosa olmasligini aytdi -> Richtig.",
                                "explanation_ru": "Второй говорящий подчёркивает незаменимость командной работы и живых вопросов -> Richtig.",
                                "explanation_de": "Teamarbeit und unmittelbare Rückfragen sind durch Videos nicht ersetzbar -> Richtig.",
                            },
                        ],
                    },
                    {
                        "track_id": "A_B2_H_T2",
                        "part_label": "Teil 2 · Fachgespräch (2× hören)",
                        "title_de": "Stadtbegrünung und Hitzeschutz",
                        "max_replays": 2,
                        "prep_seconds": 30,
                        "audio_script_de": (
                            "Moderatorin: Frau Dr. Hoffmann, viele Städte pflanzen nicht mehr einfach dieselben "
                            "Baumarten wie vor dreißig Jahren. Weshalb findet dieses Umdenken statt? "
                            "Dr. Hoffmann: Einheimische Linden oder Buchen leiden zunehmend unter den trockenen "
                            "Sommermonaten. Deshalb kombinieren Stadtplaner nun widerstandsfähige Baumarten mit "
                            "entsiegelten Flächen, damit Regenwasser versickern kann. Entscheidend ist aber, "
                            "dass Anwohner in den ersten zwei Jahren eine Gießpatenschaft übernehmen – sonst "
                            "vertrocknen rund dreißig Prozent der jungen Setzlinge trotz guter Auswahl."
                        ),
                        "questions": [
                            {
                                "id": "A_B2_H3",
                                "type": "multiple_choice",
                                "points": 1.0,
                                "prompt_de": "Warum setzen Städte heute auf neue Baumarten?",
                                "options": [
                                    {"value": "a", "label": "a) Weil alte Bäume im Winter zu viel Laub verlieren"},
                                    {"value": "b", "label": "b) Weil traditionelle Arten trockene Sommer schlechter vertragen"},
                                    {"value": "c", "label": "c) Weil neue Sorten deutlich billiger in der Anschaffung sind"},
                                ],
                                "correct_answer": "b",
                                "skill_tags": ["Hören: Detailverstehen"],
                                "explanation_uz": "An’anaviy turlar quruq yoz oylariga bardosh berolmayapti (b).",
                                "explanation_ru": "Местные виды всё хуже переносят засушливое лето (b).",
                                "explanation_de": "Einheimische Arten leiden unter trockenen Sommern -> b.",
                            },
                            {
                                "id": "A_B2_H4",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Ohne aktive Bewässerung durch Bürger gehen fast ein Drittel der jungen Bäume ein.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "true",
                                "skill_tags": ["Hören: Detailverstehen"],
                                "explanation_uz": "Fuqarolar sug‘ormasa taxminan 30% ko‘chat qurib qoladi -> Richtig.",
                                "explanation_ru": "Без полива жителями высыхает около 30% саженцев -> Richtig.",
                                "explanation_de": "Ohne Gießpatenschaft vertrocknen rund dreißig Prozent -> Richtig.",
                            },
                        ],
                    },
                    {
                        "track_id": "A_B2_H_T3",
                        "part_label": "Teil 3 · Meldung (2× hören)",
                        "title_de": "Kundendienst & Rückrufaktion",
                        "max_replays": 2,
                        "prep_seconds": 20,
                        "audio_script_de": (
                            "Wichtige Verbraucherinformation der Firma NordWerk: Bei einigen Ladegeräten der "
                            "Serie NW-400 aus dem Produktionszeitraum März bis Mai kann sich das Kabel bei "
                            "Dauerbelastung überhitzen. Kundinnen und Kunden werden gebeten, das Gerät nicht "
                            "weiter zu verwenden und es kostenlos in jeder Filiale gegen ein geprüftes "
                            "Austauschmodell einzutauschen; der Kassenbon ist dafür nicht zwingend nötig."
                        ),
                        "questions": [
                            {
                                "id": "A_B2_H5",
                                "type": "multiple_choice",
                                "points": 1.0,
                                "prompt_de": "Was sollen Betroffene mit dem genannten Ladegerät tun?",
                                "options": [
                                    {"value": "a", "label": "a) Es nur nachts unter Aufsicht laden"},
                                    {"value": "b", "label": "b) Es mit Kassenbon per Post an das Werk schicken"},
                                    {"value": "c", "label": "c) Es nicht mehr benutzen und in einer Filiale umtauschen"},
                                ],
                                "correct_answer": "c",
                                "skill_tags": ["Hören: Selektives Verstehen"],
                                "explanation_uz": "Ishlatmaslik va filialda bepul almashtirish so‘ralmoqda (c).",
                                "explanation_ru": "Прекратить использование и обменять в любом филиале (c).",
                                "explanation_de": "Nicht weiter verwenden und in jeder Filiale eintauschen -> c.",
                            },
                            {
                                "id": "A_B2_H6",
                                "type": "true_false",
                                "points": 1.0,
                                "prompt_de": "Der Umtausch ist nur mit Vorlage des originalen Kassenbons möglich.",
                                "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                                "correct_answer": "false",
                                "skill_tags": ["Hören: Detailverstehen"],
                                "explanation_uz": "Chek majburiy emas ('nicht zwingend nötig') -> Falsch.",
                                "explanation_ru": "Чек не обязателен ('nicht zwingend nötig') -> Falsch.",
                                "explanation_de": "Der Kassenbon ist nicht zwingend nötig -> Falsch.",
                            },
                        ],
                    },
                ],
            },
            "schreiben": {
                "section_code": "schreiben",
                "title_de": "Schreiben · B2 Formelle Bitte / Beschwerde",
                "time_limit_seconds": 300,
                "min_words": 80,
                "max_words": 150,
                "prompt_de": (
                    "Sie haben einen Online-Intensivkurs gebucht, doch die versprochenen "
                    "Einzelgespräche finden ständig verspätet oder gar nicht statt. Schreiben Sie "
                    "eine sachliche, formelle Beschwerde an die Kursleitung (ca. 90–120 Wörter):"
                ),
                "leitpunkte": [
                    "Schildern Sie konkret, welche Probleme aufgetreten sind.",
                    "Begründen Sie, warum eine verlässliche Terminplanung für Sie wichtig ist.",
                    "Machen Sie einen konkreten Lösungsvorschlag (Nachholtermine oder Teilrückerstattung).",
                ],
            },
            "sprechen": {
                "section_code": "sprechen",
                "title_de": "Sprechen · B2 Argumentation & Verhandlung",
                "part_a": {
                    "label": "Teil 1 · Kurze Stellungnahme (ca. 60 Sek.)",
                    "prompt_de": (
                        "Nehmen Sie kurz Stellung zu folgendem Thema: Sollten Hochschulen und Arbeitgeber "
                        "mehr hybride Arbeits- und Lernmodelle anbieten? Nennen Sie Vorteile, mögliche "
                        "Nachteile und Ihre begründete Meinung."
                    ),
                    "guiding_points": ["Pro-Argumente", "Contra-Argumente / Risiken", "Eigenes Fazit"],
                },
                "part_b": {
                    "label": "Teil 2 · Gemeinsam ein Projekt planen (3 Runden mit AI-Prüfer)",
                    "prompt_de": (
                        "Sie organisieren an Ihrer Hochschule oder in Ihrem Betrieb einen 'Tag der offenen Tür' "
                        "für internationale Gäste. Verhandeln Sie mit Ihrem Partner über Programm, "
                        "Sprachunterstützung und Budgetaufteilung."
                    ),
                    "starter_examiner_de": (
                        "Guten Tag! Wir müssen heute das Konzept für unseren Tag der offenen Tür festlegen. "
                        "Ich würde vorschlagen, fast das gesamte Budget für einen bekannten Gastredner "
                        "auszugeben. Wie sehen Sie das?"
                    ),
                    "fallback_replies_de": [
                        "Da haben Sie teilweise recht. Anstatt alles in einen Vortrag zu investieren, könnten wir lieber interaktive Infostände einrichten – allerdings bräuchten wir dafür freiwillige Übersetzer. Wie könnten wir das lösen?",
                        "Das lässt sich gut umsetzen! Und wie stellen wir sicher, dass auch internationale Gäste mit weniger Deutschkenntnissen alle wichtigen Informationen erhalten?",
                        "Einverstanden, das ist ein überzeugender Kompromiss. Dann halten wir diese Aufgabenverteilung genau so fest. Vielen Dank!",
                    ],
                },
            },
        },
    },
}

# Build Variant B Stage 2 dynamically with fresh distinct scenarios so Variant A & B never repeat
STAGE2_BANK["B"] = {
    "A1": {
        "hoeren": {
            "section_code": "hoeren",
            "title_de": "Hörverstehen · A1 Einstieg (Form B)",
            "time_limit_seconds": 240,
            "tracks": [
                {
                    "track_id": "B_A1_H_T1",
                    "part_label": "Teil 1 · Kurze Ansage (2× hören)",
                    "title_de": "Der Bus kommt bald",
                    "max_replays": 2,
                    "prep_seconds": 15,
                    "audio_script_de": (
                        "Achtung! Der Bus Nummer zwölf zum Bahnhof fährt um zehn Uhr fünfzehn "
                        "von Haltestelle zwei ab."
                    ),
                    "questions": [
                        {
                            "id": "B_A1_H1",
                            "type": "multiple_choice",
                            "points": 1.0,
                            "prompt_de": "Welche Busnummer fährt zum Bahnhof?",
                            "options": [
                                {"value": "a", "label": "a) Nummer 2"},
                                {"value": "b", "label": "b) Nummer 12"},
                                {"value": "c", "label": "c) Nummer 15"},
                            ],
                            "correct_answer": "b",
                            "skill_tags": ["Hören: A1 Zahlen"],
                            "explanation_uz": "12-raqamli avtobus ('Nummer zwölf') vokzalga boradi -> b.",
                            "explanation_ru": "До вокзала идёт автобус номер 12 -> b.",
                            "explanation_de": "Bus Nummer zwölf -> b.",
                        },
                    ],
                },
                {
                    "track_id": "B_A1_H_T2",
                    "part_label": "Teil 2 · Im Café (2× hören)",
                    "title_de": "Bestellung im Café",
                    "max_replays": 2,
                    "prep_seconds": 15,
                    "audio_script_de": (
                        "Gast: Ich möchte einen Tee und ein Stück Kuchen, bitte. "
                        "Kellner: Gern! Das macht fünf Euro."
                    ),
                    "questions": [
                        {
                            "id": "B_A1_H2",
                            "type": "multiple_choice",
                            "points": 1.0,
                            "prompt_de": "Wie viel kostet die Bestellung?",
                            "options": [
                                {"value": "a", "label": "a) 3 Euro"},
                                {"value": "b", "label": "b) 5 Euro"},
                                {"value": "c", "label": "c) 7 Euro"},
                            ],
                            "correct_answer": "b",
                            "skill_tags": ["Hören: A1 Preise"],
                            "explanation_uz": "Narxi 5 yevro ('fünf Euro') -> b.",
                            "explanation_ru": "Заказ стоит 5 евро -> b.",
                            "explanation_de": "Das macht fünf Euro -> b.",
                        },
                    ],
                },
            ],
        },
        "schreiben": {
            "section_code": "schreiben",
            "title_de": "Schreiben · A1 Einladung (Form B)",
            "time_limit_seconds": 300,
            "min_words": 20,
            "max_words": 60,
            "prompt_de": (
                "Schreiben Sie eine kurze Nachricht an Ihre Freundin Anna (ca. 30 Wörter):"
            ),
            "leitpunkte": [
                "Laden Sie Anna zum Tee am Samstag ein.",
                "Sagen Sie die Uhrzeit.",
                "Schreiben Sie einen kurzen Gruß.",
            ],
        },
        "sprechen": {
            "section_code": "sprechen",
            "title_de": "Sprechen · A1 Alltag (Form B)",
            "part_a": {
                "label": "Teil 1 · Über den Tag sprechen (ca. 30 Sek.)",
                "prompt_de": "Wann stehen Sie auf? Was machen Sie am Tag und am Abend?",
                "guiding_points": ["Uhrzeit", "Arbeit / Kurs", "Abend"],
            },
            "part_b": {
                "label": "Teil 2 · Ein Treffen planen (2–3 Runden)",
                "prompt_de": "Planen Sie mit Tim einen Kaffee am Sonntag.",
                "starter_examiner_de": "Hallo! Hast du am Sonntag Zeit für einen Kaffee?",
                "fallback_replies_de": [
                    "Super! Passt es um vierzehn Uhr?",
                    "Sehr gut, bis Sonntag!",
                ],
            },
        },
    },
    "A2": {
        "hoeren": {
            "section_code": "hoeren",
            "title_de": "Hörverstehen · A2 Anpassung (Form B)",
            "time_limit_seconds": 300,
            "tracks": [
                {
                    "track_id": "B_A2_H_T1",
                    "part_label": "Teil 1 · Kurze Aussagen (1× hören)",
                    "title_de": "Wochenende und Sport",
                    "max_replays": 1,
                    "prep_seconds": 20,
                    "audio_script_de": (
                        "Sprecher eins: Früher bin ich jeden Morgen gejoggt, aber seit dem Herbst gehe ich "
                        "lieber zweimal pro Woche ins Hallenbad. Das tut meinem Rücken viel besser. "
                        "Sprecherin zwei: Am Sonntag besuche ich immer meine Großeltern auf dem Land. "
                        "Wir trinken zusammen Tee und backen manchmal einen Apfelkuchen."
                    ),
                    "questions": [
                        {
                            "id": "B_A2_H1",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Der erste Sprecher geht aktuell zweimal pro Woche schwimmen.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "true",
                            "skill_tags": ["Hören: Globalverstehen"],
                            "explanation_uz": "U kuzdan beri haftada ikki marta basseyn ('Hallenbad') ga boradi -> Richtig.",
                            "explanation_ru": "Он ходит два раза в неделю в бассейн -> Richtig.",
                            "explanation_de": "Zweimal pro Woche ins Hallenbad -> Richtig.",
                        },
                        {
                            "id": "B_A2_H2",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Die zweite Sprecherin bleibt sonntags immer allein in der Stadt.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "false",
                            "skill_tags": ["Hören: Globalverstehen"],
                            "explanation_uz": "Yakshanbada qishloqdagi bobo-buvisini ko‘rgani boradi -> Falsch.",
                            "explanation_ru": "По воскресеньям она навещает бабушку и дедушку за городом -> Falsch.",
                            "explanation_de": "Sie besucht am Sonntag ihre Großeltern auf dem Land -> Falsch.",
                        },
                    ],
                },
                {
                    "track_id": "B_A2_H_T2",
                    "part_label": "Teil 2 · Telefongespräch (2× hören)",
                    "title_de": "Wohnungsbesichtigung",
                    "max_replays": 2,
                    "prep_seconds": 25,
                    "audio_script_de": (
                        "Guten Tag, hier ist Frau Berger wegen der Zwei-Zimmer-Wohnung in der Gartenstraße. "
                        "Die Besichtigung findet morgen um siebzehn Uhr fünfzehn statt. "
                        "Bitte warten Sie direkt vor dem Eingang neben der Apotheke, weil die Klingel "
                        "im Moment nicht funktioniert. Bringen Sie bitte Ihren Ausweis mit."
                    ),
                    "questions": [
                        {
                            "id": "B_A2_H3",
                            "type": "multiple_choice",
                            "points": 1.0,
                            "prompt_de": "Wann sollen die Interessenten zur Wohnung kommen?",
                            "options": [
                                {"value": "a", "label": "a) Morgen um 15:17 Uhr"},
                                {"value": "b", "label": "b) Morgen um 17:15 Uhr"},
                                {"value": "c", "label": "c) Übermorgen um 17:00 Uhr"},
                            ],
                            "correct_answer": "b",
                            "skill_tags": ["Hören: Zahlen & Uhrzeiten"],
                            "explanation_uz": "Ertaga soat 17:15 ('siebzehn Uhr fünfzehn') da -> b.",
                            "explanation_ru": "Завтра в 17:15 ('siebzehn Uhr fünfzehn') -> b.",
                            "explanation_de": "Morgen um 17:15 Uhr -> b.",
                        },
                        {
                            "id": "B_A2_H4",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Die Hausklingel an der Gartenstraße ist derzeit kaputt.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "true",
                            "skill_tags": ["Hören: Detailverstehen"],
                            "explanation_uz": "Qo‘ng‘iroq hozir ishlamayapti ('funktioniert nicht') -> Richtig.",
                            "explanation_ru": "Звонок сейчас не работает -> Richtig.",
                            "explanation_de": "Die Klingel funktioniert im Moment nicht -> Richtig.",
                        },
                    ],
                },
                {
                    "track_id": "B_A2_H_T3",
                    "part_label": "Teil 3 · Durchsage (2× hören)",
                    "title_de": "Kaufhaus-Durchsage",
                    "max_replays": 2,
                    "prep_seconds": 20,
                    "audio_script_de": (
                        "Liebe Kundinnen und Kunden, unser Café im dritten Stock schließt heute ausnahmsweise "
                        "schon um achtzehn Uhr. Kalte Getränke und belegte Brötchen erhalten Sie aber "
                        "bis zwanzig Uhr an der Bäckerei im Erdgeschoss."
                    ),
                    "questions": [
                        {
                            "id": "B_A2_H5",
                            "type": "multiple_choice",
                            "points": 1.0,
                            "prompt_de": "Wo gibt es nach 18 Uhr noch Brötchen?",
                            "options": [
                                {"value": "a", "label": "a) Im Café im dritten Stock"},
                                {"value": "b", "label": "b) An der Bäckerei im Erdgeschoss"},
                                {"value": "c", "label": "c) Vor dem Ausgang im Garten"},
                            ],
                            "correct_answer": "b",
                            "skill_tags": ["Hören: Selektives Verstehen"],
                            "explanation_uz": "1-qavat ('Erdgeschoss') dagi novvoyxonadan 20:00 gacha olish mumkin (b).",
                            "explanation_ru": "В пекарне на первом этаже (Erdgeschoss) до 20:00 (b).",
                            "explanation_de": "An der Bäckerei im Erdgeschoss -> b.",
                        },
                        {
                            "id": "B_A2_H6",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Das Café im dritten Stock bleibt heute bis zwanzig Uhr geöffnet.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "false",
                            "skill_tags": ["Hören: Zahlen & Uhrzeiten"],
                            "explanation_uz": "Kafe bugun soat 18:00 da yopiladi -> Falsch.",
                            "explanation_ru": "Кафе закрывается уже в 18:00 -> Falsch.",
                            "explanation_de": "Es schließt heute schon um achtzehn Uhr -> Falsch.",
                        },
                    ],
                },
            ],
        },
        "schreiben": {
            "section_code": "schreiben",
            "title_de": "Schreiben · A2 Einladung beantworten (Form B)",
            "time_limit_seconds": 300,
            "min_words": 35,
            "max_words": 80,
            "prompt_de": (
                "Ihre Kollegin Sara feiert am Freitag ihren Geburtstag im Park. "
                "Schreiben Sie ihr eine kurze Nachricht (ca. 45–60 Wörter):"
            ),
            "leitpunkte": [
                "Bedanken Sie sich für die Einladung.",
                "Sagen Sie zu und schreiben Sie, was Sie zum Essen mitbringen.",
                "Fragen Sie nach der genauen Adresse oder Uhrzeit.",
            ],
        },
        "sprechen": {
            "section_code": "sprechen",
            "title_de": "Sprechen · A2 Reisen & Planen (Form B)",
            "part_a": {
                "label": "Teil 1 · Über Arbeit oder Studium sprechen (ca. 45–60 Sek.)",
                "prompt_de": (
                    "Erzählen Sie über Ihre Arbeit oder Ihr Studium: Was machen Sie genau? "
                    "Wie kommen Sie dorthin? Warum gefällt es Ihnen?"
                ),
                "guiding_points": ["Tätigkeit / Fach", "Arbeitsweg / Verkehrsmittel", "Was Spaß macht"],
            },
            "part_b": {
                "label": "Teil 2 · Gemeinsam einen Filmabend planen (2–3 Runden)",
                "prompt_de": (
                    "Sie möchten mit einer Bekannten einen Filmabend organisieren. "
                    "Planen Sie: Wann? Bei wem? Welcher Film und welche Snacks?"
                ),
                "starter_examiner_de": (
                    "Hallo! Wollen wir diesen Freitag einen Film zusammen ansehen? "
                    "Welcher Tag passt dir besser und sollen wir uns bei dir oder bei mir treffen?"
                ),
                "fallback_replies_de": [
                    "Sehr schön! Ich mag Komödien oder spannende Krimis. Was möchtest du lieber sehen?",
                    "Gute Idee! Ich kann Popcorn und Apfelsaft mitbringen. Passt es um 19 Uhr?",
                    "Perfekt, dann bis Freitag! Vielen Dank!",
                ],
            },
        },
    },
    "B1": {
        "hoeren": {
            "section_code": "hoeren",
            "title_de": "Hörverstehen · B1 Standard (Form B)",
            "time_limit_seconds": 360,
            "tracks": [
                {
                    "track_id": "B_B1_H_T1",
                    "part_label": "Teil 1 · Kurze Meinungen (1× hören)",
                    "title_de": "Carsharing in der Großstadt",
                    "max_replays": 1,
                    "prep_seconds": 20,
                    "audio_script_de": (
                        "Aussage eins: Ich habe mein eigenes Auto letztes Jahr verkauft, weil die Parkplatzsuche "
                        "jeden Abend zwanzig Minuten gekostet hat. Wenn ich große Einkäufe mache, miete ich "
                        "einfach stundenweise ein Fahrzeug per App. "
                        "Aussage zwei: Für meinen täglichen Weg in eine Nachbarstadt ohne guten Bahnanschluss "
                        "bleibt ein eigener Wagen leider unverzichtbar."
                    ),
                    "questions": [
                        {
                            "id": "B_B1_H1",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Die erste Person besitzt momentan kein eigenes Auto mehr.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "true",
                            "skill_tags": ["Hören: Globalverstehen"],
                            "explanation_uz": "U mashinasini o‘tgan yili sotib yuborgan -> Richtig.",
                            "explanation_ru": "Он продал свою машину в прошлом году -> Richtig.",
                            "explanation_de": "Eigenes Auto letztes Jahr verkauft -> Richtig.",
                        },
                        {
                            "id": "B_B1_H2",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Die zweite Person fährt täglich mit der Schnellbahn zur Arbeit.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "false",
                            "skill_tags": ["Hören: Globalverstehen"],
                            "explanation_uz": "Yaxshi temiryo‘l aloqasi bo‘lmagani uchun o‘z mashinasi zarur -> Falsch.",
                            "explanation_ru": "Из-за отсутствия хорошего ж/д сообщения нужен собственный автомобиль -> Falsch.",
                            "explanation_de": "Ohne guten Bahnanschluss braucht er ein eigenes Auto -> Falsch.",
                        },
                    ],
                },
                {
                    "track_id": "B_B1_H_T2",
                    "part_label": "Teil 2 · Gespräch (2× hören)",
                    "title_de": "Neuer Sprachstammtisch",
                    "max_replays": 2,
                    "prep_seconds": 30,
                    "audio_script_de": (
                        "Interviewer: Herr Akramov, Sie leiten jeden Mittwoch einen Deutsch-Stammtisch. "
                        "Müssen die Gäste dafür schon sehr gut Deutsch sprechen? "
                        "Herr Akramov: Überhaupt nicht! Viele kommen mit A2- oder B1-Kenntnissen, um einfach "
                        "ohne Prüfungsdruck frei zu reden. Wir treffen uns immer ab neunzehn Uhr im Café "
                        "Lindenhof. Eine Anmeldung ist nicht nötig, und man zahlt nur sein eigenes Getränk."
                    ),
                    "questions": [
                        {
                            "id": "B_B1_H3",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Teilnehmende müssen sich vorab online für den Stammtisch anmelden.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "false",
                            "skill_tags": ["Hören: Detailverstehen"],
                            "explanation_uz": "Ro‘yxatdan o‘tish shart emas ('Anmeldung ist nicht nötig') -> Falsch.",
                            "explanation_ru": "Предварительная регистрация не нужна -> Falsch.",
                            "explanation_de": "Eine Anmeldung ist nicht nötig -> Falsch.",
                        },
                        {
                            "id": "B_B1_H4",
                            "type": "multiple_choice",
                            "points": 1.0,
                            "prompt_de": "Was ist das Hauptziel des Treffens laut Herrn Akramov?",
                            "options": [
                                {"value": "a", "label": "a) Grammatiktests für C1-Prüfungen zu korrigieren"},
                                {"value": "b", "label": "b) Ohne Prüfungsdruck frei auf Deutsch zu sprechen"},
                                {"value": "c", "label": "c) Kostenlose Lehrbücher an Schulen zu verteilen"},
                            ],
                            "correct_answer": "b",
                            "skill_tags": ["Hören: Detailverstehen"],
                            "explanation_uz": "Imtihon bosimisiz erkin gaplashish maqsad qilingan (b).",
                            "explanation_ru": "Цель — свободно говорить на немецком без экзаменационного давления (b).",
                            "explanation_de": "Ohne Prüfungsdruck frei reden -> b.",
                        },
                    ],
                },
                {
                    "track_id": "B_B1_H_T3",
                    "part_label": "Teil 3 · Durchsage (2× hören)",
                    "title_de": "Sportzentrum Information",
                    "max_replays": 2,
                    "prep_seconds": 20,
                    "audio_script_de": (
                        "Hinweis des Sportzentrums West: Wegen der Reinigung der Umkleidekabinen bleiben die "
                        "Fitnessräume am kommenden Dienstagvormittag bis dreizehn Uhr dreißig geschlossen. "
                        "Die Outdoor-Laufbahn kann jedoch durchgehend genutzt werden."
                    ),
                    "questions": [
                        {
                            "id": "B_B1_H5",
                            "type": "multiple_choice",
                            "points": 1.0,
                            "prompt_de": "Ab wann sind die Fitnessräume am Dienstag wieder offen?",
                            "options": [
                                {"value": "a", "label": "a) Ab 12:30 Uhr"},
                                {"value": "b", "label": "b) Ab 13:30 Uhr"},
                                {"value": "c", "label": "c) Erst am Mittwochmorgen"},
                            ],
                            "correct_answer": "b",
                            "skill_tags": ["Hören: Zahlen & Uhrzeiten"],
                            "explanation_uz": "13:30 gacha ('bis dreizehn Uhr dreißig') yopiq, demak 13:30 dan ochiq (b).",
                            "explanation_ru": "Закрыто до 13:30, значит открывается с 13:30 (b).",
                            "explanation_de": "Geschlossen bis 13:30 Uhr -> offen ab 13:30 Uhr (b).",
                        },
                        {
                            "id": "B_B1_H6",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Auch die Laufbahn im Freien ist am Dienstagvormittag gesperrt.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "false",
                            "skill_tags": ["Hören: Selektives Verstehen"],
                            "explanation_uz": "Ochiq yugurish yo‘lagidan uzluksiz foydalanish mumkin -> Falsch.",
                            "explanation_ru": "Открытая беговая дорожка доступна без перерывов -> Falsch.",
                            "explanation_de": "Outdoor-Laufbahn kann durchgehend genutzt werden -> Falsch.",
                        },
                    ],
                },
            ],
        },
        "schreiben": {
            "section_code": "schreiben",
            "title_de": "Schreiben · B1 Persönliche E-Mail (Form B)",
            "time_limit_seconds": 300,
            "min_words": 60,
            "max_words": 120,
            "prompt_de": (
                "Sie sind vor zwei Wochen in eine neue Wohnung umgezogen. Schreiben Sie Ihrer "
                "Freundin Elena eine E-Mail (ca. 70–90 Wörter):"
            ),
            "leitpunkte": [
                "Beschreiben Sie die neue Wohnung und die Umgebung.",
                "Erklären Sie, warum Sie umgezogen sind.",
                "Schlagen Sie einen Termin für einen gemeinsamen Kaffee bei Ihnen vor.",
            ],
        },
        "sprechen": {
            "section_code": "sprechen",
            "title_de": "Sprechen · B1 Erfahrung & Gemeinsam planen (Form B)",
            "part_a": {
                "label": "Teil 1 · Über eine wichtige Entscheidung sprechen (ca. 60 Sek.)",
                "prompt_de": (
                    "Erzählen Sie von einer neuen Gewohnheit oder einem Ziel, das Sie im letzten Jahr "
                    "begonnen haben: Was war der Grund? Wie lief der Start? Was hat sich verbessert?"
                ),
                "guiding_points": ["Auslöser / Grund", "Erste Schritte", "Ergebnis heute"],
            },
            "part_b": {
                "label": "Teil 2 · Gemeinsam eine Überraschungsfeier planen (3 Runden)",
                "prompt_de": (
                    "Ihre Deutschlehrerin beendet bald den Kurs. Planen Sie gemeinsam mit einem "
                    "Kurskollegen eine kleine Abschiedsüberraschung: Ort, Geschenk und Programm."
                ),
                "starter_examiner_de": (
                    "Hallo! Am Freitag ist unsere letzte Kursstunde mit Frau Keller. "
                    "Hast du schon eine Idee, was wir als gemeinsame Überraschung organisieren könnten?"
                ),
                "fallback_replies_de": [
                    "Das gefällt mir sehr! Sollen wir die Feier direkt im Kursraum oder lieber in einem Café in der Nähe machen?",
                    "Einverstanden. Was sollen wir ihr als Erinnerung schenken und wie teilen wir die Kosten unter den Teilnehmenden auf?",
                    "Ausgezeichnet! Dann übernehme ich die Einladung für die Gruppe. Danke für das Gespräch!",
                ],
            },
        },
    },
    "B2": {
        "hoeren": {
            "section_code": "hoeren",
            "title_de": "Hörverstehen · B2 Vertiefung (Form B)",
            "time_limit_seconds": 360,
            "tracks": [
                {
                    "track_id": "B_B2_H_T1",
                    "part_label": "Teil 1 · Kommentare (1× hören)",
                    "title_de": "Künstliche Intelligenz im Büroalltag",
                    "max_replays": 1,
                    "prep_seconds": 20,
                    "audio_script_de": (
                        "Kommentar eins: Automatisierte Zusammenfassungen sparen uns im Projektteam viel "
                        "Routinearbeit, allerdings darf niemand blind übernehmen, was ein Programm "
                        "formuliert – die fachliche Prüfung bleibt menschliche Verantwortung. "
                        "Kommentar zwei: Viele Beschäftigte fürchten Überwachung statt Unterstützung, wenn "
                        "neue Software ohne klare Betriebsvereinbarung eingeführt wird."
                    ),
                    "questions": [
                        {
                            "id": "B_B2_H1",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Die erste Person vertraut automatischen Textzusammenfassungen ohne eigene Kontrolle.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "false",
                            "skill_tags": ["Hören: B2 Standpunkt erkennen"],
                            "explanation_uz": "U dastur yozgan matnni ko‘r-ko‘rona qabul qilib bo‘lmasligini, inson tekshiruvi shartligini aytdi -> Falsch.",
                            "explanation_ru": "Первый спикер подчёркивает необходимость профессиональной проверки человеком -> Falsch.",
                            "explanation_de": "Niemand darf blind übernehmen; fachliche Prüfung bleibt nötig -> Falsch.",
                        },
                        {
                            "id": "B_B2_H2",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Der zweite Kommentar sieht Akzeptanzprobleme, wenn neue Software ohne klare Regeln eingeführt wird.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "true",
                            "skill_tags": ["Hören: B2 Standpunkt erkennen"],
                            "explanation_uz": "Aniq kelishuvsiz joriy etilsa, xodimlar nazoratdan xavfsirashi aytildi -> Richtig.",
                            "explanation_ru": "Без чётких правил сотрудники опасаются контроля вместо поддержки -> Richtig.",
                            "explanation_de": "Ohne Betriebsvereinbarung fürchten Beschäftigte Überwachung -> Richtig.",
                        },
                    ],
                },
                {
                    "track_id": "B_B2_H_T2",
                    "part_label": "Teil 2 · Fachgespräch (2× hören)",
                    "title_de": "Nachtzüge in Europa",
                    "max_replays": 2,
                    "prep_seconds": 30,
                    "audio_script_de": (
                        "Moderator: Herr Hartmann, Nachtzüge erleben ein Comeback. Warum scheitern manche "
                        "Strecken dennoch wirtschaftlich? "
                        "Herr Hartmann: Die Nachfrage ist riesig, besonders bei jungen Reisenden und "
                        "Geschäftsleuten. Das Problem liegt vor allem an den hohen Trassengebühren in "
                        "einzelnen Ländern und daran, dass moderne Schlafwagen jahrelange Lieferzeiten "
                        "haben. Solange grenzüberschreitende Buchungssysteme nicht besser verknüpft sind, "
                        "bleibt das Flugzeug oft bequemer zu buchen."
                    ),
                    "questions": [
                        {
                            "id": "B_B2_H3",
                            "type": "multiple_choice",
                            "points": 1.0,
                            "prompt_de": "Was erschwert laut Herrn Hartmann derzeit den Ausbau von Nachtzügen?",
                            "options": [
                                {"value": "a", "label": "a) Zu geringes Interesse bei jungen Reisenden"},
                                {"value": "b", "label": "b) Hohe Streckengebühren und lange Lieferzeiten für Waggons"},
                                {"value": "c", "label": "c) Ein Verbot von Nachtfahrten auf Schnellstrecken"},
                            ],
                            "correct_answer": "b",
                            "skill_tags": ["Hören: Detailverstehen"],
                            "explanation_uz": "Yo‘l to‘lovlarining balandligi va vagonlarni yetkazib berish muddati uzoqligi aytildi (b).",
                            "explanation_ru": "Упомянуты высокие сборы за инфраструктуру и долгие сроки поставки вагонов (b).",
                            "explanation_de": "Hohe Trassengebühren und jahrelange Lieferzeiten -> b.",
                        },
                        {
                            "id": "B_B2_H4",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Internationale Zugtickets lassen sich laut Experten bereits nahtloser buchen als Flugtickets.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "false",
                            "skill_tags": ["Hören: Detailverstehen"],
                            "explanation_uz": "Bron tizimlari yaxshi bog‘lanmagani uchun samolyotni bron qilish hamon qulayroq -> Falsch.",
                            "explanation_ru": "Из-за слабой интеграции систем бронирования самолёт пока бронировать удобнее -> Falsch.",
                            "explanation_de": "Solange Buchungssysteme nicht verknüpft sind, bleibt das Flugzeug bequemer -> Falsch.",
                        },
                    ],
                },
                {
                    "track_id": "B_B2_H_T3",
                    "part_label": "Teil 3 · Meldung (2× hören)",
                    "title_de": "Bibliotheksservice im Prüfungszeitraum",
                    "max_replays": 2,
                    "prep_seconds": 20,
                    "audio_script_de": (
                        "Mitteilung der Universitätsbibliothek: Während der Prüfungsphase vom zehnten bis "
                        "zum dreißigsten Juni bleiben die stillen Lesesäle im Hauptgebäude bis Mitternacht "
                        "geöffnet. Gruppenarbeitsräume können jedoch weiterhin nur bis zwanzig Uhr über "
                        "das Online-Portal reserviert werden."
                    ),
                    "questions": [
                        {
                            "id": "B_B2_H5",
                            "type": "multiple_choice",
                            "points": 1.0,
                            "prompt_de": "Bis wann sind die stillen Lesesäle im Hauptgebäude während der Prüfungsphase geöffnet?",
                            "options": [
                                {"value": "a", "label": "a) Bis 20:00 Uhr"},
                                {"value": "b", "label": "b) Bis 22:00 Uhr"},
                                {"value": "c", "label": "c) Bis 24:00 Uhr (Mitternacht)"},
                            ],
                            "correct_answer": "c",
                            "skill_tags": ["Hören: Selektives Verstehen", "Hören: Zahlen & Uhrzeiten"],
                            "explanation_uz": "Jim o‘quv zallari yarim tungacha ('bis Mitternacht') ochiq -> c.",
                            "explanation_ru": "Тихие читальные залы открыты до полуночи ('bis Mitternacht') -> c.",
                            "explanation_de": "Bis Mitternacht geöffnet -> c.",
                        },
                        {
                            "id": "B_B2_H6",
                            "type": "true_false",
                            "points": 1.0,
                            "prompt_de": "Gruppenräume lassen sich im Juni ebenfalls bis Mitternacht buchen.",
                            "options": [{"value": "true", "label": "Richtig"}, {"value": "false", "label": "Falsch"}],
                            "correct_answer": "false",
                            "skill_tags": ["Hören: Detailverstehen"],
                            "explanation_uz": "Guruh xonalari faqat soat 20:00 gacha bron qilinadi -> Falsch.",
                            "explanation_ru": "Комнаты для групповой работы можно бронировать только до 20:00 -> Falsch.",
                            "explanation_de": "Gruppenarbeitsräume nur bis zwanzig Uhr -> Falsch.",
                        },
                    ],
                },
            ],
        },
        "schreiben": {
            "section_code": "schreiben",
            "title_de": "Schreiben · B2 Formelle Anfrage / Stellungnahme (Form B)",
            "time_limit_seconds": 300,
            "min_words": 80,
            "max_words": 150,
            "prompt_de": (
                "Ihre Stadtverwaltung plant, den öffentlichen Nahverkehr im Zentrum abends einzuschränken. "
                "Schreiben Sie eine sachliche Rückmeldung an das Bürgerbüro (ca. 90–120 Wörter):"
            ),
            "leitpunkte": [
                "Legen Sie dar, welche Auswirkungen dies für Berufstätige und Studierende hätte.",
                "Nennen Sie ein konkretes Gegenargument aus Ihrer Sicht.",
                "Machen Sie einen praktikablen Alternativvorschlag.",
            ],
        },
        "sprechen": {
            "section_code": "sprechen",
            "title_de": "Sprechen · B2 Argumentation & Verhandlung (Form B)",
            "part_a": {
                "label": "Teil 1 · Kurze Stellungnahme (ca. 60 Sek.)",
                "prompt_de": (
                    "Nehmen Sie Stellung zu folgender Frage: Sollten praktische Berufserfahrungen schon "
                    "während des Studiums verpflichtend sein? Wägen Sie Vor- und Nachteile ab."
                ),
                "guiding_points": ["Vorteile für den Berufseinstieg", "Mögliche Belastungen / Nachteile", "Ihr Fazit"],
            },
            "part_b": {
                "label": "Teil 2 · Gemeinsam eine Weiterbildungswoche planen (3 Runden)",
                "prompt_de": (
                    "Sie planen in Ihrer Abteilung eine dreitägige Weiterbildung für neue Kolleginnen "
                    "und Kollegen. Verhandeln Sie über Schwerpunkte, Format (Präsenz/Online) und Zeitplan."
                ),
                "starter_examiner_de": (
                    "Guten Tag! Für die Einarbeitungswoche unserer neuen Kolleginnen habe ich geplant, "
                    "alle drei Tage rein als Online-Vorträge durchzuführen. Was halten Sie von diesem Ansatz?"
                ),
                "fallback_replies_de": [
                    "Das ist ein berechtigter Einwand. Wenn wir praktische Workshops in Präsenz einbauen, welche konkreten Themen sollten Ihrer Meinung nach unbedingt geübt werden?",
                    "Einverstanden! Wie können wir gleichzeitig sicherstellen, dass sich die neuen Mitarbeitenden auch menschlich gut im Team vernetzen?",
                    "Das überzeugt mich vollkommen. Dann übernehmen wir diese Struktur für den Ablaufplan. Vielen Dank!",
                ],
            },
        },
    },
}


def _strip_question(q: dict[str, Any]) -> dict[str, Any]:
    return {
        k: copy.deepcopy(v)
        for k, v in q.items()
        if k not in {"correct_answer", "explanation_uz", "explanation_ru", "explanation_de"}
    }


def strip_section_for_client(section_code: str, raw_section: dict[str, Any]) -> dict[str, Any]:
    """Return client-safe section payload WITHOUT answer keys or Hören audio scripts."""
    data = copy.deepcopy(raw_section)
    if section_code == "lesen":
        data["part1"]["items"] = [_strip_question(q) for q in data["part1"]["items"]]
        data["part2"]["items"] = [_strip_question(q) for q in data["part2"]["items"]]
    elif section_code == "sprachbausteine":
        data["items"] = [_strip_question(q) for q in data["items"]]
    elif section_code == "hoeren":
        cleaned_tracks = []
        for tr in data.get("tracks", []):
            tr_copy = {k: v for k, v in tr.items() if k != "audio_script_de"}
            tr_copy["questions"] = [_strip_question(q) for q in tr.get("questions", [])]
            cleaned_tracks.append(tr_copy)
        data["tracks"] = cleaned_tracks
    elif section_code == "sprechen":
        if "part_b" in data and isinstance(data["part_b"], dict):
            data["part_b"].pop("fallback_replies_de", None)
    return data


def get_stage1_payload(variant_code: str) -> dict[str, dict[str, Any]]:
    variant = variant_code if variant_code in STAGE1_BANK else "A"
    return {
        "lesen": strip_section_for_client("lesen", STAGE1_BANK[variant]["lesen"]),
        "sprachbausteine": strip_section_for_client("sprachbausteine", STAGE1_BANK[variant]["sprachbausteine"]),
    }


def get_stage2_payload(variant_code: str, tier: str) -> dict[str, dict[str, Any]]:
    variant = variant_code if variant_code in STAGE2_BANK else "A"
    resolved_tier = tier if tier in STAGE2_BANK[variant] else "B1"
    tier_bank = STAGE2_BANK[variant][resolved_tier]
    return {
        "hoeren": strip_section_for_client("hoeren", tier_bank["hoeren"]),
        "schreiben": strip_section_for_client("schreiben", tier_bank["schreiben"]),
        "sprechen": strip_section_for_client("sprechen", tier_bank["sprechen"]),
    }


def get_section_raw(variant_code: str, section_code: str, tier: str | None = None) -> dict[str, Any]:
    variant = variant_code if variant_code in STAGE1_BANK else "A"
    if section_code in {"lesen", "sprachbausteine"}:
        return STAGE1_BANK[variant][section_code]
    resolved_tier = tier if tier in STAGE2_BANK[variant] else "B1"
    return STAGE2_BANK[variant][resolved_tier][section_code]


def find_track(variant_code: str, tier: str | None, track_id: str) -> dict[str, Any] | None:
    variant = variant_code if variant_code in STAGE2_BANK else "A"
    resolved_tier = tier if tier in STAGE2_BANK[variant] else "B1"
    tracks = STAGE2_BANK[variant][resolved_tier]["hoeren"]["tracks"]
    for tr in tracks:
        if tr["track_id"] == track_id:
            return tr
    return None
