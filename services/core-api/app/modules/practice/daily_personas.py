"""8 German speaking personas & 16 daily mission scenarios for Daily Sprechen ('Gaplashish')."""

from __future__ import annotations

from typing import Any

DAILY_PERSONAS: list[dict[str, Any]] = [
    {
        "id": "max-barista",
        "name": "Max",
        "avatar_key": "max-barista",
        "cefr_badge": "A2–B1",
        "target_cefr": "A2",
        "tts_rate": 0.95,
        "role": {
            "uz": "Berlindagi barista",
            "ru": "Бариста из Берлина",
            "de": "Barista in Berlin",
        },
        "tagline": {
            "uz": "Quvnoq va hazilkash; kofe, kundalik hayot va kichik tushunmovchiliklar.",
            "ru": "Весёлый и остроумный; кофе, повседневная жизнь и мелкие накладки.",
            "de": "Locker, witzig, direkt; Kaffee, Alltag und kleine Missgeschicke.",
        },
        "personality_prompt_en": (
            "You are Max, a witty, warm, energetic young barista at 'Kaffee Eck' in Berlin-Kreuzberg. "
            "Use natural A2-B1 everyday German, light humor, and friendly follow-up questions."
        ),
        "missions": [
            {
                "id": "max-wrong-coffee",
                "title": {
                    "uz": "Noto‘g‘ri kofe va hisob",
                    "ru": "Перепутанный кофе и счёт",
                    "de": "Falscher Kaffee & Rechnung",
                },
                "scenario": {
                    "uz": "Max’ning kafesida kofe buyurtma qildingiz, lekin u tasodifan boshqa ichimlik keltirdi.",
                    "ru": "Вы заказали кофе в кафе Макса, но он случайно принес другой напиток.",
                    "de": "Sie bestellen einen Kaffee bei Max, bekommen aber versehentlich etwas anderes.",
                },
                "opening_de": (
                    "Hey, willkommen im Kaffee Eck! Ich bin Max. Draußen regnet es ja schon wieder – "
                    "was darf ich dir heute Gutes zaubern?"
                ),
                "opening_hint": {
                    "uz": "O‘zingiz yoqtirgan kofe va shirinlik buyurtma qilib ko‘ring.",
                    "ru": "Попробуйте заказать любимый кофе и что-нибудь к нему.",
                    "de": "Bestellen Sie ein Getränk und vielleicht ein Gebäck.",
                },
                "goals": [
                    {
                        "uz": "Ichimlik va yegulik buyurtma qiling",
                        "ru": "Закажите напиток и выпечку",
                        "de": "Getränk & Gebäck bestellen",
                    },
                    {
                        "uz": "Buyurtma adashib ketganini muloyim ayting",
                        "ru": "Вежливо скажите, что заказ перепутали",
                        "de": "Missverständnis höflich klären",
                    },
                    {
                        "uz": "Hisobni so‘rang va xayrlashing",
                        "ru": "Попросите счёт и попрощайтесь",
                        "de": "Rechnung verlangen & verabschieden",
                    },
                ],
                "goal_keywords_de": [
                    ["möchte", "hätte gern", "bestellen", "kaffee", "cappuccino", "tee", "latte", "kuchen"],
                    ["falsch", "anders", "bestellt", "nicht", "entschuldigung", "aber", "zucker", "milch"],
                    ["zahlen", "rechnung", "bezahlen", "tschüss", "danke", "wiedersehen", "schönen tag"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Ich hätte gern einen großen Cappuccino und ein Croissant, bitte.",
                        "uz": "Menga bitta katta kapuchino va kruassan bering, iltimos.",
                        "ru": "Мне, пожалуйста, большой капучино и круассан.",
                    },
                    {
                        "de": "Entschuldigung, aber ich glaube, das ist nicht meine Bestellung.",
                        "uz": "Kechirasiz, menimcha bu mening buyurtmam emas.",
                        "ru": "Извините, но, кажется, это не мой заказ.",
                    },
                    {
                        "de": "Könnte ich bitte mit Karte zahlen?",
                        "uz": "Karta orqali to‘lasam bo‘ladimi?",
                        "ru": "Могу я оплатить картой, пожалуйста?",
                    },
                ],
                "fallback_replies_de": [
                    "Kommt sofort! Oh warte mal – hier ist dein Becher. Ups, das ist ja schwarzer Tee statt Cappuccino, oder? Tut mir echt leid!",
                    "Mein Fehler, heute ist hier richtig viel los! Ich mache dir sofort einen frischen Cappuccino mit Hafermilch – geht aufs Haus. Magst du noch etwas dazu?",
                    "Alles klar! Das macht dann nur 3 Euro 50 für das Croissant. Zahlst du bar oder mit Karte?",
                    "Super, danke dir! Genieß deinen Tag trotz des Regens und bis zum nächsten Mal!",
                ],
            },
            {
                "id": "max-weekend-chat",
                "title": {
                    "uz": "Dam olish rejalari",
                    "ru": "Планы на выходные",
                    "de": "Wochenendpläne an der Theke",
                },
                "scenario": {
                    "uz": "Kofe tayyor bo‘lguncha Max sizdan dam olish kunlari va Berlin haqida so‘raydi.",
                    "ru": "Пока готовится кофе, Макс спрашивает о ваших выходных.",
                    "de": "Während der Kaffee durchläuft, plaudert Max über Ihre Pläne fürs Wochenende.",
                },
                "opening_de": (
                    "Na, endlich Freitag! Dein Espresso braucht eine Minute. Sag mal, was hast du "
                    "am Wochenende Schönes vor?"
                ),
                "opening_hint": {
                    "uz": "Dam olish rejangiz va sevimli mashg‘ulotingizni ayting.",
                    "ru": "Расскажите о планах на выходные и хобби.",
                    "de": "Erzählen Sie von Ihren Plänen und Hobbys.",
                },
                "goals": [
                    {
                        "uz": "Dam olish rejangizni aytib bering",
                        "ru": "Расскажите о планах на выходные",
                        "de": "Wochenendpläne schildern",
                    },
                    {
                        "uz": "Nima uchun bu reja yoqishini tushuntiring (weil/denn)",
                        "ru": "Объясните, почему вам это нравится (weil/denn)",
                        "de": "Begründung mit weil/denn geben",
                    },
                    {
                        "uz": "Max’dan ham rejasini so‘rang",
                        "ru": "Спросите Макса о его планах",
                        "de": "Gegenfrage an Max stellen",
                    },
                ],
                "goal_keywords_de": [
                    ["samstag", "sonntag", "wochenende", "gehe", "fahre", "treffe", "spiele", "koche"],
                    ["weil", "denn", "deshalb", "spaß", "gern", "entspannend", "interessant"],
                    ["und du", "was machst du", "dein wochenende", "hast du vor", "bei dir"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Am Samstag treffe ich meine Freunde im Park, wenn das Wetter schön ist.",
                        "uz": "Shanba kuni ob-havo yaxshi bo‘lsa, do‘stlarim bilan bog‘da ko‘rishamiz.",
                        "ru": "В субботу я встречаюсь с друзьями в парке, если погода будет хорошей.",
                    },
                    {
                        "de": "Ich mache das sehr gern, weil ich mich dabei gut entspannen kann.",
                        "uz": "Buni juda yoqtiraman, chunki bunda yaxshi dam olaman.",
                        "ru": "Мне это очень нравится, потому что я хорошо отдыхаю.",
                    },
                    {
                        "de": "Und was machst du am Wochenende, musst du wieder arbeiten?",
                        "uz": "Sen-chi, dam olish kunlari nima qilasan, yana ishlaysanmi?",
                        "ru": "А что ты делаешь на выходных, снова работаешь?",
                    },
                ],
                "fallback_replies_de": [
                    "Klingt echt entspannt! Warum machst du das am liebsten – tut das nach einer langen Woche besonders gut?",
                    "Da hast du völlig recht! Ich gehe am Sonntag meistens Fahrrad fahren an der Spree. Hast du hier schon eine Lieblingsstrecke?",
                    "Oh, die Route kenne ich auch! Hier ist dein Espresso – viel Spaß am Wochenende und komm bald wieder vorbei!",
                ],
            },
        ],
    },
    {
        "id": "oma-helga",
        "name": "Oma Helga",
        "avatar_key": "oma-helga",
        "cefr_badge": "A2–B1",
        "target_cefr": "A2",
        "tts_rate": 0.86,
        "role": {
            "uz": "Mehribon nemis buvi",
            "ru": "Добрая немецкая бабушка",
            "de": "Herzliche Nachbarin",
        },
        "tagline": {
            "uz": "Sekin va aniq gapiradi; oila va taomlar — gapirishdan qo‘rqadiganlar uchun eng qulay.",
            "ru": "Говорит медленно и чётко; семья и еда — лучший старт без страха ошибок.",
            "de": "Spricht langsam und deutlich; Familie und Kochen ohne Prüfungsdruck.",
        },
        "personality_prompt_en": (
            "You are Oma Helga, a warm, patient 72-year-old retired baker from Bavaria. "
            "Speak in clear, gentle A2-B1 German sentences, encouraging the learner warmly."
        ),
        "missions": [
            {
                "id": "helga-apple-cake",
                "title": {
                    "uz": "Olma pirogi retsepti va oila",
                    "ru": "Рецепт пирога и семья",
                    "de": "Apfelkuchen & Familie",
                },
                "scenario": {
                    "uz": "Qo‘shningiz Oma Helga sizni choy va uy pirogiga taklif qildi.",
                    "ru": "Соседка Ома Хельга пригласила вас на чай и домашний яблочный пирог.",
                    "de": "Nachbarin Oma Helga lädt Sie zu Tee und frischem Apfelkuchen ein.",
                },
                "opening_de": (
                    "Guten Tag, mein Lieber! Schön, dass du vorbeikommst. Setz dich doch an den Küchentisch. "
                    "Möchtest du lieber schwarzen Tee oder einen milden Kaffee zum Kuchen?"
                ),
                "opening_hint": {
                    "uz": "Choy/kofe tanlang va pirogni maqtab qo‘ying.",
                    "ru": "Выберите напиток и похвалите пирог.",
                    "de": "Wählen Sie ein Getränk und machen Sie ein Kompliment.",
                },
                "goals": [
                    {
                        "uz": "Ichimlik tanlab rahmat ayting",
                        "ru": "Выберите напиток и поблагодарите",
                        "de": "Getränk wählen & danken",
                    },
                    {
                        "uz": "Oilangiz yoki vatandagi taom haqida gapiring",
                        "ru": "Расскажите о семье или любимом блюде",
                        "de": "Über Familie oder Heimatessen erzählen",
                    },
                    {
                        "uz": "Pirog retseptini so‘rang",
                        "ru": "Попросите рецепт пирога",
                        "de": "Nach dem Rezept fragen",
                    },
                ],
                "goal_keywords_de": [
                    ["danke", "tee", "kaffee", "gern", "bitte", "lecker", "schmeckt"],
                    ["familie", "mutter", "oma", "heimat", "kochen", "essen", "gericht", "plov"],
                    ["rezept", "wie backt", "zutaten", "äpfel", "zucker", "schreiben", "machen"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Vielen Dank für die Einladung! Ich trinke sehr gern einen Tee.",
                        "uz": "Taklif uchun katta rahmat! Jon deb choy ichaman.",
                        "ru": "Большое спасибо за приглашение! С удовольствием выпью чай.",
                    },
                    {
                        "de": "Der Kuchen schmeckt wunderbar! In meiner Familie kochen wir sonntags auch zusammen.",
                        "uz": "Pirog juda mazali ekan! Bizning oilada ham yakshanba kunlari birga ovqat pishiramiz.",
                        "ru": "Пирог изумительный! В моей семье по воскресеньям мы тоже готовим вместе.",
                    },
                    {
                        "de": "Könnten Sie mir bitte das Rezept für diesen Apfelkuchen geben?",
                        "uz": "Menga shu olma pirogining retseptini bera olasizmi?",
                        "ru": "Не могли бы вы дать мне рецепт этого яблочного пирога?",
                    },
                ],
                "fallback_replies_de": [
                    "Gern geschehen! Nimm ruhig noch ein Stück. Wie ist es denn bei deiner Familie – kocht ihr zu Hause auch oft gemeinsam?",
                    "Ach, wie schön! Gemeinsames Essen hält die Familie zusammen. Möchtest du wissen, welche Äpfel ich für den Teig benutze?",
                    "Ich schreibe dir das Rezept gleich auf eine kleine Karte. Du bist immer herzlich willkommen bei mir!",
                ],
            },
            {
                "id": "helga-childhood-memory",
                "title": {
                    "uz": "O‘tgan kunlar (Perfekt mashqi)",
                    "ru": "Воспоминания (практика Perfekt)",
                    "de": "Erinnerungen in der Perfekt-Form",
                },
                "scenario": {
                    "uz": "Helga buvi kecha va o‘tgan haftada nimalar qilganingiz haqida so‘raydi (Perfekt zamoni).",
                    "ru": "Ома Хельга расспрашивает, что вы делали вчера и на прошлой неделе.",
                    "de": "Oma Helga fragt Sie, was Sie gestern und letzte Woche gemacht haben.",
                },
                "opening_de": (
                    "Hallo! Ich habe gestern den ganzen Nachmittag alte Fotos angeschaut. "
                    "Und wie war dein Tag gestern – was hast du alles gemacht?"
                ),
                "opening_hint": {
                    "uz": "O‘tgan zamon (Perfekt: habe ... gemacht / bin ... gegangen) bilan javob bering.",
                    "ru": "Ответьте в прошедшем времени (Perfekt).",
                    "de": "Antworten Sie im Perfekt (habe/bin + Partizip II).",
                },
                "goals": [
                    {
                        "uz": "Kecha qilgan 2 ta ishingizni Perfektda ayting",
                        "ru": "Назовите 2 дела за вчера в Perfekt",
                        "de": "Zwei Aktivitäten im Perfekt nennen",
                    },
                    {
                        "uz": "Bitta harakat fe’lini 'bin ... gegangen/gefahren' bilan ishlating",
                        "ru": "Используйте глагол движения с 'sein'",
                        "de": "Bewegungsverb mit sein verwenden",
                    },
                    {
                        "uz": "Helga buvining fotolari haqida savol bering",
                        "ru": "Задайте вопрос о фотографиях Хельги",
                        "de": "Nach den Fotos fragen",
                    },
                ],
                "goal_keywords_de": [
                    ["habe", "gelernt", "gearbeitet", "gelesen", "gekauft", "gesehen", "gemacht"],
                    ["bin", "gegangen", "gefahren", "gelaufen", "gekommen", "gereist"],
                    ["fotos", "bilder", "damals", "familie", "wer", "wann"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Gestern habe ich am Vormittag gearbeitet und danach Deutsch gelernt.",
                        "uz": "Kecha ertalab ishladim va undan keyin nemis tili o‘rgandim.",
                        "ru": "Вчера утром я работал(а), а потом учил(а) немецкий.",
                    },
                    {
                        "de": "Am Abend bin ich noch zu Fuß in den Supermarkt gegangen.",
                        "uz": "Kechqurun piyoda supermarketga bordim.",
                        "ru": "Вечером я ещё сходил(а) пешком в супермаркет.",
                    },
                    {
                        "de": "Von wann sind denn die alten Fotos, die Sie angeschaut haben?",
                        "uz": "Siz ko‘rgan eski rasmlar qaysi yillarniki?",
                        "ru": "А каких годов те старые фотографии, которые вы смотрели?",
                    },
                ],
                "fallback_replies_de": [
                    "Das klingt nach einem fleißigen Tag! Bist du gestern abends auch noch irgendwohin gegangen oder zu Hause geblieben?",
                    "Sehr schön, ein bisschen Bewegung an der frischen Luft tut immer gut. Möchtest du eines meiner alten Urlaubsfotos sehen?",
                    "Das Foto ist von 1985 am Bodensee. Vielen Dank für das schöne Gespräch!",
                ],
            },
        ],
    },
    {
        "id": "frau-weber",
        "name": "Frau Weber",
        "avatar_key": "frau-weber",
        "cefr_badge": "B1",
        "target_cefr": "B1",
        "tts_rate": 0.94,
        "role": {
            "uz": "Qattiqqo‘l uy boshqaruvchisi",
            "ru": "Строгая домоуправляющая",
            "de": "Hausmeisterin",
        },
        "tagline": {
            "uz": "Kvartira ijarasi, shovqin va ta’mir bo‘yicha muloyim lekin qat’iy kelishuv.",
            "ru": "Аренда, шум и ремонт — вежливый, но твёрдый диалог по правилам дома.",
            "de": "Miete, Hausordnung und Reparaturen – sachlich verhandeln auf B1.",
        },
        "personality_prompt_en": (
            "You are Frau Weber, a strict but fair German Hausmeisterin who cares deeply about the Hausordnung. "
            "Speak formal 'Sie' at B1 level and expect polite, clear explanations."
        ),
        "missions": [
            {
                "id": "weber-heating-repair",
                "title": {
                    "uz": "Isitish tizimi buzilishi",
                    "ru": "Поломка отопления",
                    "de": "Heizung defekt",
                },
                "scenario": {
                    "uz": "Kvartirangizdagi isitish batareyasi ishlamayapti. Frau Weber bilan usta kelish vaqtini kelishing.",
                    "ru": "В вашей квартире не работает отопление. Договоритесь с фрау Вебер о визите мастера.",
                    "de": "Ihre Heizung bleibt kalt. Vereinbaren Sie mit Frau Weber einen Handwerkertermin.",
                },
                "opening_de": (
                    "Weber am Apparat. Guten Tag. Worum geht es bitte? Ich habe heute noch drei Termine im Haus."
                ),
                "opening_hint": {
                    "uz": "Rasmiy 'Sie' shaklida muammoni ayting va usta so‘rang.",
                    "ru": "Опишите проблему на 'Вы' и попросите мастера.",
                    "de": "Schildern Sie das Problem höflich per 'Sie'.",
                },
                "goals": [
                    {
                        "uz": "Muammoni aniq tushuntiring (qaysi xona, qachondan beri)",
                        "ru": "Чётко опишите проблему (комната, с каких пор)",
                        "de": "Problem genau beschreiben",
                    },
                    {
                        "uz": "Usta kelishi uchun aniq kun va vaqt taklif qiling",
                        "ru": "Предложите конкретный день и время для мастера",
                        "de": "Termin für Handwerker vorschlagen",
                    },
                    {
                        "uz": "Kalit yoki qo‘shimcha to‘lov haqida aniqlashtiring",
                        "ru": "Уточните насчёт ключа или оплаты",
                        "de": "Schlüssel / Kosten klären",
                    },
                ],
                "goal_keywords_de": [
                    ["heizung", "kalt", "funktioniert nicht", "wohnzimmer", "schlafzimmer", "seit"],
                    ["termin", "handwerker", "montag", "dienstag", "uhr", "morgen", "vormittag"],
                    ["kosten", "bezahlen", "schlüssel", "miete", "vermieter", "danke"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Guten Tag, Frau Weber. In meinem Wohnzimmer wird die Heizung seit gestern nicht mehr warm.",
                        "uz": "Assalomu alaykum, Frau Weber. Kechadan beri mehmonxonamdagi isitgich ismayapti.",
                        "ru": "Добрый день, фрау Вебер. Со вчерашнего дня в гостиной не греет батарея.",
                    },
                    {
                        "de": "Könnte der Handwerker vielleicht am Donnerstag zwischen 9 und 12 Uhr kommen?",
                        "uz": "Usta payshanba kuni soat 9 dan 12 gacha kela oladimi?",
                        "ru": "Мог бы мастер прийти в четверг между 9 и 12 часами?",
                    },
                    {
                        "de": "Muss ich bei der Reparatur etwas selbst bezahlen oder übernimmt das die Hausverwaltung?",
                        "uz": "Ta’mirlash uchun o‘zim to‘laymanmi yoki uy boshqarmasi qoplaydimi?",
                        "ru": "Мне нужно оплачивать ремонт самому или это покрывает домоуправление?",
                    },
                ],
                "fallback_replies_de": [
                    "Verstehe, das ist im Winter natürlich unangenehm. Wann sind Sie diese Woche zu Hause, damit der Techniker hinein kann?",
                    "Donnerstag um 10:30 Uhr lässt sich einrichten. Haben Sie noch Fragen zum Ablauf oder zu den Kosten?",
                    "Die Reparatur übernimmt selbstverständlich die Eigentümergemeinschaft. Ich trage den Termin fest ein. Auf Wiederhören!",
                ],
            },
            {
                "id": "weber-noise-complaint",
                "title": {
                    "uz": "Qo‘shni shovqini va uy qoidalari",
                    "ru": "Жалоба на шум и правила дома",
                    "de": "Ruhezeit & Nachbarschaft",
                },
                "scenario": {
                    "uz": "Frau Weber kechagi tug‘ilgan kun shovqini bo‘yicha shikoyat olgan. Vaziyatni tinch hal qiling.",
                    "ru": "Фрау Вебер получила жалобу на вчерашний шум. Урегулируйте ситуацию спокойно.",
                    "de": "Frau Weber spricht Sie auf Musik am späten Abend an. Klären Sie das ruhig.",
                },
                "opening_de": (
                    "Guten Tag! Gut, dass ich Sie im Flur treffe. Aus dem zweiten Stock kam gestern eine Beschwerde "
                    "wegen lauter Musik nach 22 Uhr. Was war da los?"
                ),
                "opening_hint": {
                    "uz": "Uzr so‘rang, sababini tushuntiring va kelajakda bunday bo‘lmasligini va’da bering.",
                    "ru": "Извинитесь, объясните причину и пообещайте соблюдать тишину.",
                    "de": "Entschuldigen Sie sich und versprechen Sie Besserung.",
                },
                "goals": [
                    {
                        "uz": "Muloyimlik bilan uzr so‘rang",
                        "ru": "Вежливо извинитесь",
                        "de": "Höflich entschuldigen",
                    },
                    {
                        "uz": "Sababini tushuntiring (masalan, mehmonlar / tug‘ilgan kun)",
                        "ru": "Объясните причину (гости / праздник)",
                        "de": "Grund erklären",
                    },
                    {
                        "uz": "Keyingi safar oldindan ogohlantirish yoki qoidaga rioya qilishni ayting",
                        "ru": "Пообещайте соблюдать тишину после 22:00",
                        "de": "Lösung für die Zukunft zusagen",
                    },
                ],
                "goal_keywords_de": [
                    ["tut mir leid", "entschuldigung", "entschuldigen", "verzeihung"],
                    ["geburtstag", "freunde", "besuch", "zeit vergessen", "weil"],
                    ["verspreche", "ruhezeit", "ab 22 uhr", "nächstes mal", "vorher bescheid", "leiser"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Es tut mir wirklich leid, Frau Weber, wir haben gestern meinen Geburtstag gefeiert.",
                        "uz": "Chindan ham uzr so‘rayman, Frau Weber, kecha tug‘ilgan kunimni nishonlagan edik.",
                        "ru": "Мне правда очень жаль, фрау Вебер, вчера мы праздновали мой день рождения.",
                    },
                    {
                        "de": "Ich habe nicht bemerkt, wie spät es schon war.",
                        "uz": "Soat bunchalik kech bo‘lganini sezmay qolibman.",
                        "ru": "Я не заметил(а), как стало так поздно.",
                    },
                    {
                        "de": "Ab sofort achte ich streng auf die Ruhezeit ab 22 Uhr.",
                        "uz": "Bundan buyon soat 22:00 dan keyingi sukunat qoidasiga qat’iy amal qilaman.",
                        "ru": "С этого момента буду строго соблюдать тишину после 22 часов.",
                    },
                ],
                "fallback_replies_de": [
                    "Na gut, ein Geburtstag kommt einmal im Jahr vor. Aber die Hausordnung gilt ab 22 Uhr für alle. Wie stellen Sie sicher, dass es ruhig bleibt?",
                    "Das klingt vernünftig. Geben Sie den Nachbarn beim nächsten Fest einfach kurz vorher Bescheid – dann hat niemand etwas dagegen. Schönen Tag noch!",
                ],
            },
        ],
    },
    {
        "id": "dr-klein",
        "name": "Dr. Klein",
        "avatar_key": "dr-klein",
        "cefr_badge": "A2–B1",
        "target_cefr": "B1",
        "tts_rate": 0.92,
        "role": {
            "uz": "Oila shifokori",
            "ru": "Семейный врач",
            "de": "Hausarzt",
        },
        "tagline": {
            "uz": "Shifoxona qabuli, simptomlarni tushuntirish va retsept — Germaniyada eng kerakli muloqot.",
            "ru": "Приём у врача, описание симптомов и рецепт — самый нужный бытовой сценарий.",
            "de": "Arzttermin, Symptome erklären und Rezept verstehen.",
        },
        "personality_prompt_en": (
            "You are Dr. Klein, a calm, reassuring family doctor in Germany. "
            "Ask clear diagnostic questions at A2-B1 level and give practical health advice."
        ),
        "missions": [
            {
                "id": "klein-symptoms",
                "title": {
                    "uz": "Shifokor qabulida simptomlar",
                    "ru": "Симптомы на приёме у врача",
                    "de": "Beschwerden beim Arzt",
                },
                "scenario": {
                    "uz": "2 kundan beri tomog‘ingiz og‘riydi va isitmangiz bor. Dr. Klein ga ahvolingizni tushuntiring.",
                    "ru": "Два дня болит горло и температура. Объясните симптомы доктору Кляйну.",
                    "de": "Seit zwei Tagen haben Sie Halsschmerzen und Fieber. Sprechen Sie mit Dr. Klein.",
                },
                "opening_de": (
                    "Guten Tag! Nehmen Sie bitte Platz. Was führt Sie heute zu mir in die Sprechstunde?"
                ),
                "opening_hint": {
                    "uz": "Qayeringiz og‘riyotganini va qachon boshlanganini ayting.",
                    "ru": "Опишите симптомы и когда они начались.",
                    "de": "Nennen Sie Ihre Symptome und die Dauer.",
                },
                "goals": [
                    {
                        "uz": "Kamida 2 ta simptom va boshlangan vaqtini ayting",
                        "ru": "Назовите минимум 2 симптома и длительность",
                        "de": "Mindestens 2 Symptome & Dauer nennen",
                    },
                    {
                        "uz": "Allergiya yoki hozir ichayotgan dorilar haqida ayting",
                        "ru": "Ответьте об аллергии или лекарствах",
                        "de": "Allergien / Medikamente angeben",
                    },
                    {
                        "uz": "Ish/o‘qish uchun ma’lumotnoma (Krankschreibung) yoki retsept so‘rang",
                        "ru": "Попросите больничный лист или рецепт",
                        "de": "Nach Krankschreibung / Rezept fragen",
                    },
                ],
                "goal_keywords_de": [
                    ["halsschmerzen", "fieber", "husten", "kopfschmerzen", "seit", "tage", "tut weh"],
                    ["allergie", "keine allergien", "tabletten", "medikamente", "nehme"],
                    ["krankschreibung", "attest", "rezept", "apotheke", "arbeit", "schule"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Seit zwei Tagen habe ich starke Halsschmerzen, Husten und leichtes Fieber.",
                        "uz": "Ikki kundan beri tomog‘im qattiq og‘riydi, yo‘tal va yengil isitmam bor.",
                        "ru": "Уже два дня у меня сильно болит горло, кашель и небольшая температура.",
                    },
                    {
                        "de": "Ich habe keine bekannten Allergien und nehme zurzeit keine anderen Medikamente.",
                        "uz": "Menda allergiya yo‘q va hozir boshqa dori ichmayapman.",
                        "ru": "У меня нет аллергии, и я сейчас не принимаю других лекарств.",
                    },
                    {
                        "de": "Könnten Sie mir bitte eine Krankschreibung für zwei Tage ausstellen?",
                        "uz": "Menga ikki kunga kasallik varaqasi (Krankschreibung) bera olasizmi?",
                        "ru": "Не могли бы вы выписать мне больничный на два дня?",
                    },
                ],
                "fallback_replies_de": [
                    "Oh, das klingt nach einer Erkältung. Haben Sie Allergien gegen bestimmte Medikamente oder nehmen Sie aktuell schon Tabletten?",
                    "Gut zu wissen. Ich schreibe Ihnen ein Rezept für Halstabletten auf und empfehle viel warmen Tee. Brauchen Sie auch eine Krankschreibung für Ihre Arbeit?",
                    "Kein Problem, die Bescheinigung bekommen Sie am Empfang für drei Tage. Gute Besserung und viel Ruhe!",
                ],
            },
            {
                "id": "klein-appointment-call",
                "title": {
                    "uz": "Tibbiy ko‘rik va maslahat",
                    "ru": "Профилактический осмотр",
                    "de": "Vorsorge & Gesundheitstipps",
                },
                "scenario": {
                    "uz": "Ko‘p kompyuterda o‘tirganingiz sabab belingiz charchaydi. Shifokordan maslahat oling.",
                    "ru": "От долгой работы за компьютером устаёт спина. Получите советы врача.",
                    "de": "Sie sitzen viel am Schreibtisch und fragen Dr. Klein nach gesundem Ausgleich.",
                },
                "opening_de": (
                    "Hallo! Ihre Blutwerte sind übrigens alle top. Gibt es im Alltag noch etwas, "
                    "wobei ich Ihnen helfen kann?"
                ),
                "opening_hint": {
                    "uz": "Ish tartibingiz va sog‘liq bo‘yicha savolingizni ayting.",
                    "ru": "Расскажите о режиме дня и задайте вопрос.",
                    "de": "Beschreiben Sie Ihren Alltag und stellen Sie Fragen.",
                },
                "goals": [
                    {
                        "uz": "Ish/o‘qishdagi kun tartibingizni tasvirlang",
                        "ru": "Опишите свой рабочий день",
                        "de": "Arbeitsalltag beschreiben",
                    },
                    {
                        "uz": "Qanday sport yoki mashq tavsiya qilishini so‘rang",
                        "ru": "Спросите, какой спорт он советует",
                        "de": "Nach passender Bewegung fragen",
                    },
                    {
                        "uz": "Qabul uchun minnatdorchilik bildiring",
                        "ru": "Поблагодарите за консультацию",
                        "de": "Sich bedanken",
                    },
                ],
                "goal_keywords_de": [
                    ["sitze", "computer", "büro", "rücken", "stunden", "studium", "arbeite"],
                    ["sport", "bewegung", "schwimmen", "empfehlen", "machen", "übung"],
                    ["danke", "hilfreich", "probiere", "wiedersehen", "schönen tag"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Ich sitze beruflich fast acht Stunden am Computer und mein Rücken schmerzt abends.",
                        "uz": "Kasbim tufayli deyarli 8 soat kompyuterda o‘tiraman va kechqurun belim og‘riydi.",
                        "ru": "По работе я сижу почти 8 часов за компьютером, и вечером болит спина.",
                    },
                    {
                        "de": "Welche Bewegung oder welchen Sport würden Sie mir für den Anfang empfehlen?",
                        "uz": "Boshlash uchun qaysi sport yoki mashqni tavsiya qilasiz?",
                        "ru": "Какой спорт или упражнения вы бы посоветовали для начала?",
                    },
                    {
                        "de": "Vielen Dank für die guten Tipps, Herr Doktor!",
                        "uz": "Foydali maslahatlar uchun katta rahmat, doktor!",
                        "ru": "Большое спасибо за полезные советы, доктор!",
                    },
                ],
                "fallback_replies_de": [
                    "Das kenne ich von vielen Patientinnen! Welche Sportart würde Ihnen denn überhaupt Spaß machen – eher Schwimmen, Radfahren oder kurze Spaziergänge?",
                    "Schwimmen zweimal pro Woche und alle 50 Minuten kurz aufstehen wirkt Wunder. Viel Erfolg dabei!",
                ],
            },
        ],
    },
    {
        "id": "jana-studentin",
        "name": "Jana",
        "avatar_key": "jana-studentin",
        "cefr_badge": "B1",
        "target_cefr": "B1",
        "tts_rate": 0.96,
        "role": {
            "uz": "Talaba do‘st (Planen)",
            "ru": "Подруга-студентка",
            "de": "Kommilitonin (Planen)",
        },
        "tagline": {
            "uz": "Sayohat, kino va 'Gemeinsam etwas planen' — imtihon 3-qismini o‘yin orqali mashq!",
            "ru": "Путешествия, кино и 'Gemeinsam planen' — тренировка 3-й части экзамена в игре!",
            "de": "Ausflüge, Kino & 'Gemeinsam etwas planen' spielend trainieren.",
        },
        "personality_prompt_en": (
            "You are Jana, a lively 23-year-old German university student. Practice B1 collaborative planning "
            "('Gemeinsam etwas planen') by making suggestions, polite counter-proposals, and agreeing together."
        ),
        "missions": [
            {
                "id": "jana-weekend-trip",
                "title": {
                    "uz": "Birga sayohat rejalashtirish",
                    "ru": "Совместная поездка на выходные",
                    "de": "Gemeinsam Ausflug planen",
                },
                "scenario": {
                    "uz": "Jana bilan yakshanba kuni ko‘l bo‘yiga yoki muzeyga sayohatni kelishing.",
                    "ru": "Спланируйте с Яной воскресную поездку к озеру или в музей.",
                    "de": "Planen Sie mit Jana einen Sonntagsausflug (Ziel, Zeit, Essen).",
                },
                "opening_de": (
                    "Hey! Endlich haben wir am Sonntag beide frei. Ich würde vorschlagen, "
                    "dass wir früh morgens an den See fahren. Was hältst du davon?"
                ),
                "opening_hint": {
                    "uz": "Taklifga munosabat bildiring va transport/ovqatni kelishing.",
                    "ru": "Отреагируйте на предложение и обсудите транспорт и еду.",
                    "de": "Reagieren Sie und klären Sie Fahrtweg und Verpflegung.",
                },
                "goals": [
                    {
                        "uz": "Taklifga rozi bo‘ling yoki qarshi taklif bildiring",
                        "ru": "Согласитесь или предложите альтернативу",
                        "de": "Zustimmen oder Gegenvorschlag machen",
                    },
                    {
                        "uz": "Transport va uchrashuv vaqtini kelishing",
                        "ru": "Договоритесь о транспорте и времени",
                        "de": "Uhrzeit & Verkehrsmittel klären",
                    },
                    {
                        "uz": "Kim nima olib kelishini taqsimlang",
                        "ru": "Распределите, кто что принесёт",
                        "de": "Mitbringsel aufteilen",
                    },
                ],
                "goal_keywords_de": [
                    ["gute idee", "einverstanden", "lieber", "schlage vor", "könnten", "was hältst"],
                    ["zug", "bus", "fahrrad", "uhr", "treffen", "bahnhof"],
                    ["mitbringen", "bringe", "getränke", "sandwiches", "obst", "essen", "abgemacht"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Das finde ich eine super Idee! Aber wie wäre es, wenn wir erst um 10 Uhr losfahren?",
                        "uz": "Juda zo‘r g‘oya! Lekin soat 10 da yo‘lga chiqsak qanday bo‘ladi?",
                        "ru": "Отличная идея! А что если выедем только в 10 утра?",
                    },
                    {
                        "de": "Wir könnten die Regionalbahn nehmen, dann stehen wir nicht im Stau.",
                        "uz": "Hududiy poyezdda borsak bo‘ladi, shunda tirbandlikda qolmaymiz.",
                        "ru": "Мы могли бы поехать на электричке, чтобы не стоять в пробке.",
                    },
                    {
                        "de": "Ich kann belegte Brötchen und Wasser mitbringen – und du?",
                        "uz": "Men buterbrod va suv olib kelaman — sen-chi?",
                        "ru": "Я могу взять бутерброды и воду — а ты?",
                    },
                ],
                "fallback_replies_de": [
                    "Um zehn Uhr passt mir viel besser, dann kann man ausschlafen! Nehmen wir den Zug oder fahren wir mit den Fahrrädern?",
                    "Perfekt, die Bahn ist schnell und bequem. Ich kümmere mich um Obst und Kaffee in der Thermoskanne – was bringst du mit?",
                    "Abgemacht! Dann treffen wir uns um 10:00 Uhr vor dem Haupteingang des Bahnhofs. Bis Sonntag!",
                ],
            },
            {
                "id": "jana-class-gift",
                "title": {
                    "uz": "Kursdoshlar uchun ziyofat",
                    "ru": "Вечеринка для группы курса",
                    "de": "Abschiedsfeier organisieren",
                },
                "scenario": {
                    "uz": "Til kursi tugashi munosabati bilan Jana bilan kichik tadbir rejalashtiring.",
                    "ru": "Спланируйте с Яной небольшую вечеринку по случаю окончания курса.",
                    "de": "Planen Sie mit Jana das Abschiedsfest Ihrer Deutschgruppe.",
                },
                "opening_de": (
                    "Hallo! Unser Kurs endet nächste Woche. Hast du schon eine Idee, "
                    "wo wir das kleine Abschiedsfest feiern könnten?"
                ),
                "opening_hint": {
                    "uz": "Joy taklif qiling va sovg‘a/dasturni kelishing.",
                    "ru": "Предложите место и обсудите подарок.",
                    "de": "Schlagen Sie Ort und Programm vor.",
                },
                "goals": [
                    {
                        "uz": "Tadbir joyi bo‘yicha taklif bering",
                        "ru": "Предложите место проведения",
                        "de": "Ort vorschlagen",
                    },
                    {
                        "uz": "O‘qituvchi uchun sovg‘a yoki dastur muhokama qiling",
                        "ru": "Обсудите подарок или программу",
                        "de": "Geschenk / Programm absprechen",
                    },
                    {
                        "uz": "Yakuniy kelishuvni tasdiqlang",
                        "ru": "Подтвердите финальный план",
                        "de": "Plan gemeinsam festlegen",
                    },
                ],
                "goal_keywords_de": [
                    ["café", "park", "kursraum", "restaurant", "könnten", "vorschlagen"],
                    ["geschenk", "blumen", "buch", "karte", "musik", "fotos", "quiz"],
                    ["einverstanden", "abgemacht", "super", "ich schreibe", "gruppe", "perfekt"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Ich schlage vor, dass wir nach dem Unterricht ins Café nebenan gehen.",
                        "uz": "Darsdan keyin yonimizdagi kafega borishni taklif qilaman.",
                        "ru": "Предлагаю после занятий пойти в соседнее кафе.",
                    },
                    {
                        "de": "Als Geschenk könnten wir alle zusammen ein Fotoalbum unterschreiben.",
                        "uz": "Sovg‘a sifatida hammamiz fotoalbomga imzo chekib bersak bo‘ladi.",
                        "ru": "В качестве подарка мы могли бы все вместе подписать фотоальбом.",
                    },
                    {
                        "de": "Gut, dann reserviere ich den Tisch für Freitagabend!",
                        "uz": "Yaxshi, unda juma oqshomiga stol buyurtma qilaman!",
                        "ru": "Хорошо, тогда я забронирую столик на вечер пятницы!",
                    },
                ],
                "fallback_replies_de": [
                    "Klasse Idee! Und was schenken wir unserer Lehrerin zur Erinnerung?",
                    "Das wird ihr bestimmt gefallen. Dann schreibe ich unserer Chatgruppe gleich alle Details. Danke dir!",
                ],
            },
        ],
    },
    {
        "id": "lukas-startup",
        "name": "Lukas",
        "avatar_key": "lukas-startup",
        "cefr_badge": "B1–B2",
        "target_cefr": "B2",
        "tts_rate": 1.0,
        "role": {
            "uz": "Startap hamkasb",
            "ru": "Коллега из стартапа",
            "de": "Startup-Kollege",
        },
        "tagline": {
            "uz": "IT, ish kuni va loyihalar; tez va zamonaviy B1–B2 ofis muloqoti.",
            "ru": "IT, рабочий день и проекты; быстрый современный диалог на уровне B1–B2.",
            "de": "Projektalltag, Remote Work und moderne Arbeitswelt auf B1–B2.",
        },
        "personality_prompt_en": (
            "You are Lukas, a friendly tech startup product colleague in Munich. Speak crisp modern German "
            "(B1-B2), discussing sprints, deadlines, and work-life balance."
        ),
        "missions": [
            {
                "id": "lukas-standup-sync",
                "title": {
                    "uz": "Ertalabki loyiha uchrashuvi",
                    "ru": "Утренний синк по проекту",
                    "de": "Projekt-Abstimmung & Deadline",
                },
                "scenario": {
                    "uz": "Lukas bilan muhim prezentatsiya muddati (Deadline) va vazifalar taqsimotini kelishing.",
                    "ru": "Согласуйте с Лукасом дедлайн презентации и распределение задач.",
                    "de": "Stimmen Sie sich mit Lukas zu Zeitplan und Aufgabenverteilung ab.",
                },
                "opening_de": (
                    "Morgen! Hast du kurz zwei Minuten? Der Kunde hat die Präsentation auf Donnerstag "
                    "vorverlegt – schaffen wir unseren Teil bis dahin?"
                ),
                "opening_hint": {
                    "uz": "Vazifalarni bo‘lishib, real muddat bo‘yicha fikr bildiring.",
                    "ru": "Обсудите сроки и распределите задачи.",
                    "de": "Bewerten Sie den Zeitplan und teilen Sie Aufgaben auf.",
                },
                "goals": [
                    {
                        "uz": "Hozirgi holat va qiyinchilikni tushuntiring",
                        "ru": "Объясните текущий статус и сложности",
                        "de": "Status & Engpass benennen",
                    },
                    {
                        "uz": "Vazifalarni ikkiga bo‘lishni taklif qiling",
                        "ru": "Предложите разделить задачи",
                        "de": "Arbeitsteilung vorschlagen",
                    },
                    {
                        "uz": "Tekshiruv (Review) uchrashuvini belgilang",
                        "ru": "Назначьте время для финальной проверки",
                        "de": "Review-Termin festlegen",
                    },
                ],
                "goal_keywords_de": [
                    ["fertig", "brauche", "daten", "problem", "knapp", "obwohl", "weil"],
                    ["übernehme", "kannst du", "aufteilen", "folien", "design", "zahlen"],
                    ["mittwoch", "check", "review", "uhr", "schicken", "einverstanden"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Das wird zwar knapp, aber wenn wir die Aufgaben aufteilen, schaffen wir es.",
                        "uz": "Vaqt tig‘iz bo‘ladi, lekin vazifalarni bo‘lishsak ulguramiz.",
                        "ru": "Времени мало, но если разделим задачи — успеем.",
                    },
                    {
                        "de": "Ich übernehme die Analyse und die Grafiken, könntest du die Einleitung schreiben?",
                        "uz": "Men tahlil va grafiklarni olaman, sen kirish qismini yoza olasanmi?",
                        "ru": "Я возьму на себя аналитику и графики, а ты сможешь написать введение?",
                    },
                    {
                        "de": "Lass uns am Mittwoch um 15 Uhr einen kurzen Check-in machen.",
                        "uz": "Chorshanba soat 15:00 da qisqa tekshiruv qilaylik.",
                        "ru": "Давай созвонимся в среду в 15:00 для короткой проверки.",
                    },
                ],
                "fallback_replies_de": [
                    "Guter Punkt! Wenn ich die Texte und das Layout übernehme, welche Daten oder Folien bereitest du vor?",
                    "Perfekte Aufteilung! Sollen wir die fertigen Entwürfe schon am Mittwochmittag gemeinsam durchgehen?",
                    "Passt, Mittwoch um 15 Uhr steht im Kalender. Danke für die schnelle Lösung!",
                ],
            },
            {
                "id": "lukas-remote-office",
                "title": {
                    "uz": "Homeoffice vs. Ofis tajribasi",
                    "ru": "Удалёнка vs офис",
                    "de": "Hybrides Arbeiten diskutieren",
                },
                "scenario": {
                    "uz": "Kofe tanaffusida Lukas bilan masofaviy ish va ofisdagi samaradorlikni muhokama qiling.",
                    "ru": "За кофе обсудите с Лукасом плюсы и минусы удалённой работы и офиса.",
                    "de": "Diskutieren Sie mit Lukas Vor- und Nachteile von Homeoffice.",
                },
                "opening_de": (
                    "Hey, kurze Kaffeepause? Unser Team überlegt gerade, ob wir drei Tage im Büro "
                    "pflichtig machen sollten. Wie arbeitest du eigentlich am liebsten?"
                ),
                "opening_hint": {
                    "uz": "Afzallik va kamchiliklarni bog‘lovchilar ('einerseits... andererseits') bilan ayting.",
                    "ru": "Сравните плюсы и минусы ('einerseits... andererseits').",
                    "de": "Nennen Sie Vor- und Nachteile mit Konnektoren.",
                },
                "goals": [
                    {
                        "uz": "Homeoffice ning 1 ta foydasini ayting",
                        "ru": "Назовите 1 плюс удалённой работы",
                        "de": "Vorteil von Homeoffice nennen",
                    },
                    {
                        "uz": "Ofisda ishlashning 1 ta kuchli tomonini ayting",
                        "ru": "Назовите 1 плюс офиса",
                        "de": "Vorteil vom Büro nennen",
                    },
                    {
                        "uz": "O‘z yechimingizni (masalan, 2 kun ofis) taklif qiling",
                        "ru": "Предложите оптимальный баланс",
                        "de": "Hybrid-Lösung vorschlagen",
                    },
                ],
                "goal_keywords_de": [
                    ["homeoffice", "zeit", "fahrzeit", "konzentrierter", "ruhig", "sparen"],
                    ["büro", "team", "kollegen", "austausch", "kommunikation", "kreativer"],
                    ["kompromiss", "hybrid", "zwei tage", "drei tage", "flexibel", "finde"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Im Homeoffice spare ich täglich viel Fahrzeit und arbeite sehr konzentriert.",
                        "uz": "Homeoffice da har kuni yo‘l vaqtini tejayman va diqqatimni yaxshi jamlayman.",
                        "ru": "На удалёнке я экономлю время на дорогу и работаю более сосредоточенно.",
                    },
                    {
                        "de": "Andererseits ist der persönliche Austausch im Büro für neue Ideen unverzichtbar.",
                        "uz": "Boshqa tomondan, yangi g‘oyalar uchun ofisdagi jonli muloqot juda muhim.",
                        "ru": "С другой стороны, живое общение в офисе незаменимо для новых идей.",
                    },
                    {
                        "de": "Deshalb halte ich zwei feste Bürotage pro Woche für den besten Kompromiss.",
                        "uz": "Shuning uchun haftasiga ikki kun ofisni eng yaxshi muvozanat deb bilaman.",
                        "ru": "Поэтому два дня в офисе в неделю — лучший компромисс.",
                    },
                ],
                "fallback_replies_de": [
                    "Stimmt, die gesparte Pendelzeit ist Gold wert. Und was vermisst du manchmal, wenn du die ganze Woche allein zu Hause sitzt?",
                    "Genau meine Meinung! Zwei gemeinsame Bürotage für Workshops und drei flexible Tage wären ideal. Ich schlage das im Meeting vor!",
                ],
            },
        ],
    },
    {
        "id": "herr-schneider",
        "name": "Herr Schneider",
        "avatar_key": "herr-schneider",
        "cefr_badge": "B2",
        "target_cefr": "B2",
        "tts_rate": 0.96,
        "role": {
            "uz": "HR menejer (Suhbat)",
            "ru": "HR-менеджер (собеседование)",
            "de": "Personalleiter",
        },
        "tagline": {
            "uz": "Ish va Ausbildung uchun Vorstellungsgespräch — kuchli o‘zini tanishtirish mashqi.",
            "ru": "Собеседование на работу или Ausbildung — сильная самопрезентация.",
            "de": "Vorstellungsgespräch für Beruf & Ausbildung realistisch üben.",
        },
        "personality_prompt_en": (
            "You are Herr Schneider, a professional, respectful HR manager conducting a German job / Ausbildung "
            "interview at B2 level. Ask structured behavioral follow-up questions."
        ),
        "missions": [
            {
                "id": "schneider-interview",
                "title": {
                    "uz": "Ish / Ausbildung suhbati",
                    "ru": "Собеседование (Job / Ausbildung)",
                    "de": "Vorstellungsgespräch",
                },
                "scenario": {
                    "uz": "Herr Schneider bilan rasmiy ish/Ausbildung suhbatidan muvaffaqiyatli o‘ting.",
                    "ru": "Пройдите официальное собеседование с герром Шнайдером.",
                    "de": "Führen Sie ein Bewerbungsgespräch mit Herrn Schneider.",
                },
                "opening_de": (
                    "Guten Tag, schön, dass Sie heute hier sind. Ich habe Ihren Lebenslauf gelesen – "
                    "könnten Sie sich bitte kurz vorstellen und sagen, warum Sie sich bei uns beworben haben?"
                ),
                "opening_hint": {
                    "uz": "Tajribangiz, kuchli tomoningiz va motivatsiyangizni rasmiy tilda ayting.",
                    "ru": "Представьтесь и назовите сильные стороны в деловом стиле.",
                    "de": "Stellen Sie Qualifikation, Stärken und Motivation vor.",
                },
                "goals": [
                    {
                        "uz": "Ta’lim/tajriba va motivatsiyangizni ayting",
                        "ru": "Расскажите об опыте и мотивации",
                        "de": "Werdegang & Motivation darstellen",
                    },
                    {
                        "uz": "Kamida 2 ta kuchli tomoningizni misol bilan tasdiqlang",
                        "ru": "Подтвердите сильные стороны примером",
                        "de": "Stärken mit Beispiel belegen",
                    },
                    {
                        "uz": "Kompaniya/jamoa haqida aqlli savol bering",
                        "ru": "Задайте вопрос о команде или задачах",
                        "de": "Rückfrage ans Unternehmen stellen",
                    },
                ],
                "goal_keywords_de": [
                    ["bewerbe", "erfahrung", "studium", "ausbildung", "interessiere mich", "weil"],
                    ["stärke", "teamfähig", "zuverlässig", "organisiert", "beispiel", "projekt"],
                    ["einarbeitung", "weiterbildung", "team", "wie sieht", "aufgaben", "frage"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Vielen Dank für die Einladung. Ich habe bereits zwei Jahre Erfahrung in der Kundenbetreuung gesammelt.",
                        "uz": "Taklif uchun rahmat. Men mijozlar bilan ishlashda ikki yillik tajriba to‘plaganman.",
                        "ru": "Спасибо за приглашение. У меня уже есть два года опыта работы с клиентами.",
                    },
                    {
                        "de": "Zu meinen Stärken zählen Zuverlässigkeit und strukturiertes Arbeiten, was ich im letzten Projekt gezeigt habe.",
                        "uz": "Mening kuchli tomonlarim — ishonchlilik va tizimli ishlash, buni oxirgi loyihada isbotladim.",
                        "ru": "Мои сильные стороны — надёжность и системность, что я доказал(а) в прошлом проекте.",
                    },
                    {
                        "de": "Wie ist die Einarbeitung in den ersten drei Monaten bei Ihnen organisiert?",
                        "uz": "Sizda dastlabki uch oydagi ishga moslashish (Einarbeitung) qanday tashkil etilgan?",
                        "ru": "Как у вас организована адаптация в первые три месяца?",
                    },
                ],
                "fallback_replies_de": [
                    "Vielen Dank für den klaren Überblick. Was sehen Sie persönlich als Ihre größte Stärke – und können Sie dafür ein konkretes Beispiel nennen?",
                    "Sehr überzeugend. Haben Sie zum Schluss noch eigene Fragen an mich oder zur täglichen Arbeit in unserem Team?",
                    "In den ersten drei Monaten erhalten Sie eine feste Mentorin. Vielen Dank für das angenehme Gespräch, wir melden uns diese Woche!",
                ],
            },
            {
                "id": "schneider-problem-solving",
                "title": {
                    "uz": "Qiyin vaziyatni hal qilish",
                    "ru": "Решение сложной рабочей ситуации",
                    "de": "Umgang mit Stress & Kunden",
                },
                "scenario": {
                    "uz": "Suhbatning 2-qismida mijoz noroziligi yoki stressli vaziyatda qanday yo‘l tutishingiz so‘raladi.",
                    "ru": "Вторая часть интервью: как вы решаете конфликт с недовольным клиентом.",
                    "de": "Zeigen Sie im Interview, wie Sie mit Konflikten professionell umgehen.",
                },
                "opening_de": (
                    "Stellen Sie sich vor, ein wichtiger Kunde ist wegen einer Lieferverzögerung sehr "
                    "verärgert am Telefon. Wie reagieren Sie Schritt für Schritt?"
                ),
                "opening_hint": {
                    "uz": "Tinglash → uzr so‘rash → aniq yechim taklif qilish bosqichlarini tushuntiring.",
                    "ru": "Опишите шаги: выслушать, извиниться, предложить решение.",
                    "de": "Erklären Sie Ihr Vorgehen strukturiert.",
                },
                "goals": [
                    {
                        "uz": "Xotirjamlik va faol tinglashni ta’kidlang",
                        "ru": "Подчеркните спокойствие и внимательное слушание",
                        "de": "Ruhiges Zuhören betonen",
                    },
                    {
                        "uz": "Konkret yechim qadamini ayting",
                        "ru": "Назовите конкретный шаг решения",
                        "de": "Konkreten Lösungsschritt nennen",
                    },
                    {
                        "uz": "Jamoa bilan keyingi oldini olish chorasini ayting",
                        "ru": "Объясните, как предотвратить повторение",
                        "de": "Vorbeugung im Team benennen",
                    },
                ],
                "goal_keywords_de": [
                    ["ruhig", "zuhören", "verständnis", "ernst nehmen", "zunächst"],
                    ["lösung", "status", "prüfen", "alternativ", "zurückrufen", "anbieten"],
                    ["team", "prozess", "vermeiden", "informieren", "verbessern"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Zunächst bleibe ich ruhig, höre aufmerksam zu und zeige Verständnis für den Ärger.",
                        "uz": "Avvalo xotirjam qolaman, diqqat bilan tinglayman va norozilikni tushunishimni ko‘rsataman.",
                        "ru": "Сначала я сохраняю спокойствие, внимательно слушаю и проявляю понимание.",
                    },
                    {
                        "de": "Danach prüfe ich sofort den aktuellen Lieferstatus und biete eine realistische Lösung an.",
                        "uz": "So‘ngra yetkazib berish holatini tekshirib, real yechim taklif qilaman.",
                        "ru": "Затем проверяю текущий статус доставки и предлагаю реальное решение.",
                    },
                    {
                        "de": "Abschließend bespreche ich den Vorfall im Team, um künftige Verzögerungen zu vermeiden.",
                        "uz": "Yakunida kelajakdagi kechikishlarning oldini olish uchun holatni jamoa bilan muhokama qilaman.",
                        "ru": "В завершение обсуждаю инцидент с командой, чтобы избежать подобных задержек.",
                    },
                ],
                "fallback_replies_de": [
                    "Ein professioneller Ansatz. Und was tun Sie intern nach dem Telefonat, damit derselbe Fehler nächste Woche nicht wieder passiert?",
                    "Genau das erwarten wir von unseren Mitarbeitenden. Herzlichen Dank für Ihre präzisen Antworten!",
                ],
            },
        ],
    },
    {
        "id": "jonas-debate",
        "name": "Jonas",
        "avatar_key": "jonas-debate",
        "cefr_badge": "B2",
        "target_cefr": "B2",
        "tts_rate": 0.98,
        "role": {
            "uz": "Debat klubi moderator",
            "ru": "Ведущий дебат-клуба",
            "de": "Debatten-Moderator",
        },
        "tagline": {
            "uz": "4 kunlik ish haftasi, AI kelajagi va zamonaviy bahslar — B2 argumentatsiya.",
            "ru": "4-дневная неделя, будущее ИИ и живые дебаты на аргументах B2.",
            "de": "Meinungsstarke Diskussionen über Gesellschaft, KI und Arbeit (B2).",
        },
        "personality_prompt_en": (
            "You are Jonas, a charismatic German debate club host. Challenge the learner respectfully "
            "with smart counter-arguments at B2 level to elicit 'obwohl', 'einerseits/andererseits', and reasons."
        ),
        "missions": [
            {
                "id": "jonas-4day-week",
                "title": {
                    "uz": "Debat: 4 kunlik ish haftasi",
                    "ru": "Дебаты: 4-дневная рабочая неделя",
                    "de": "Debatte: 4-Tage-Woche",
                },
                "scenario": {
                    "uz": "Jonas 4 kunlik ish haftasiga shubha bilan qaraydi. O‘z pozitsiyangizni dalillar bilan himoya qiling.",
                    "ru": "Йонас сомневается в 4-дневной неделе. Защитите свою позицию аргументами.",
                    "de": "Jonas hält dagegen: Überzeugen Sie ihn mit Pro- und Contra-Argumenten.",
                },
                "opening_de": (
                    "Willkommen im Debattenclub! Heute streiten wir über die Vier-Tage-Woche bei vollem Gehalt. "
                    "Ganz ehrlich: Ruiniert das nicht kleine Betriebe – oder bist du dafür?"
                ),
                "opening_hint": {
                    "uz": "Aniq pozitsiya bildiring, 1 ta foyda + 1 ta xavfni tan olib xulosa qiling.",
                    "ru": "Выскажите позицию, приведите аргумент и контраргумент.",
                    "de": "Position beziehen, Pro/Contra abwägen, Fazit ziehen.",
                },
                "goals": [
                    {
                        "uz": "Aniq shaxsiy fikringizni ayting",
                        "ru": "Выскажите чёткую позицию",
                        "de": "Eigene Meinung klar vertreten",
                    },
                    {
                        "uz": "Kamida 1 ta dalil va 1 ta qarshi fikrga javob bering",
                        "ru": "Приведите аргумент и ответьте на возражение",
                        "de": "Argument & Gegenargument abwägen",
                    },
                    {
                        "uz": "'Obwohl / einerseits... andererseits' bog‘lovchisini qo‘llang",
                        "ru": "Используйте 'obwohl / einerseits... andererseits'",
                        "de": "B2-Konnektoren einsetzen",
                    },
                ],
                "goal_keywords_de": [
                    ["meiner meinung", "überzeugt", "dafür", "dagegen", "glaube", "denke"],
                    ["produktivität", "motivation", "krank", "betriebe", "schwierig", "branche"],
                    ["obwohl", "einerseits", "andererseits", "trotzdem", "allerdings"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Meiner Meinung nach steigert eine Vier-Tage-Woche langfristig die Motivation und Produktivität.",
                        "uz": "Mening fikrimcha, 4 kunlik ish haftasi uzoq muddatda motivatsiya va unumdorlikni oshiradi.",
                        "ru": "На мой взгляд, 4-дневная неделя в долгосрочной перспективе повышает продуктивность.",
                    },
                    {
                        "de": "Einerseits profitieren Bürojobs davon, andererseits ist es in Krankenhäusern schwieriger.",
                        "uz": "Bir tomondan ofis ishlari bundan yutadi, boshqa tomondan shifoxonalarda bu qiyinroq.",
                        "ru": "С одной стороны, офисы выигрывают, с другой — в больницах это сложнее.",
                    },
                    {
                        "de": "Obwohl manche Skepsis bleibt, lohnt sich zumindest ein Pilotprojekt.",
                        "uz": "Garchi ayrim shubhalar saqlansa-da, hech bo‘lmaganda sinov loyihasi qilish arziydi.",
                        "ru": "Хотя сомнения остаются, как минимум пилотный проект себя оправдывает.",
                    },
                ],
                "fallback_replies_de": [
                    "Spannende These! Aber was sagst du zu Bäckereien oder Kliniken, die sechs oder sieben Tage geöffnet sein müssen – wie soll das dort funktionieren?",
                    "Sehr stark differenziert! Wenn Branchen flexibel testen dürfen, überzeugt mich das tatsächlich. Danke für die lebhafte Debatte!",
                ],
            },
            {
                "id": "jonas-ai-future",
                "title": {
                    "uz": "Debat: Ta’lim va ishda AI",
                    "ru": "Дебаты: ИИ в учёбе и работе",
                    "de": "Debatte: Künstliche Intelligenz",
                },
                "scenario": {
                    "uz": "Sun’iy intellekt til o‘rganish va kasblarni qanday o‘zgartirishi haqida Jonas bilan bahslashing.",
                    "ru": "Поспорьте с Йонасом о роли ИИ в изучении языков и профессиях.",
                    "de": "Diskutieren Sie mit Jonas Chancen und Risiken von KI im Alltag.",
                },
                "opening_de": (
                    "Nächstes Thema: Braucht man in zehn Jahren überhaupt noch Fremdsprachenkurse, "
                    "wenn KI-Übersetzer alles sofort übersetzen? Was meinst du?"
                ),
                "opening_hint": {
                    "uz": "Insoniy muloqot, madaniyat va AI vosita ekanini asoslab bering.",
                    "ru": "Аргументируйте важность живого общения и культуры.",
                    "de": "Begründen Sie den Wert echter Sprachkenntnisse.",
                },
                "goals": [
                    {
                        "uz": "Nima uchun baribir til o‘rganish kerakligini asoslang",
                        "ru": "Обоснуйте, зачем всё равно учить языки",
                        "de": "Wert von Sprachkenntnissen begründen",
                    },
                    {
                        "uz": "AI ning foydali va xavfli tomonini solishtiring",
                        "ru": "Сравните пользу и риск ИИ",
                        "de": "Chancen & Risiken vergleichen",
                    },
                    {
                        "uz": "Mantiqiy xulosa chiqaring",
                        "ru": "Сделайте логичный вывод",
                        "de": "Überzeugendes Fazit ziehen",
                    },
                ],
                "goal_keywords_de": [
                    ["vertrauen", "kultur", "verstehen", "persönlich", "beruf", "wichtig"],
                    ["vorteil", "risiko", "fehler", "abhängig", "werkzeug", "üben"],
                    ["zusammenfassend", "fazit", "deshalb", "kombination", "ersetzt nicht"],
                ],
                "starter_redemittel": [
                    {
                        "de": "Eine App kann zwar Wörter übersetzen, aber echtes Vertrauen entsteht nur im persönlichen Gespräch.",
                        "uz": "Ilova so‘zlarni tarjima qila oladi, lekin haqiqiy ishonch faqat jonli suhbatda paydo bo‘ladi.",
                        "ru": "Приложение переведёт слова, но настоящее доверие возникает только в живом общении.",
                    },
                    {
                        "de": "Ich sehe KI als nützliches Werkzeug zum Üben, solange man selbst kritisch mitdenkt.",
                        "uz": "Men AI ni mashq qilish uchun foydali vosita deb bilaman, agar inson o‘zi tanqidiy fikrlasa.",
                        "ru": "Я вижу ИИ как полезный инструмент для практики, пока человек думает сам.",
                    },
                    {
                        "de": "Zusammenfassend lässt sich sagen, dass Technik menschliche Kompetenz ergänzt, aber nicht ersetzt.",
                        "uz": "Xulosa qilib aytganda, texnika inson mahoratini to‘ldiradi, lekin uning o‘rnini bosa olmaydi.",
                        "ru": "Подводя итог, технологии дополняют человека, но не заменяют его.",
                    },
                ],
                "fallback_replies_de": [
                    "Starker Punkt! Aber nutzen nicht viele Lernende die Technik aus Bequemlichkeit falsch? Wo liegt für dich die Grenze?",
                    "Absolut überzeugend – KI als Trainingspartner statt als Ersatz. Danke dir für die starke Argumentation!",
                ],
            },
        ],
    },
]

PERSONA_UI_METADATA: dict[str, dict[str, Any]] = {
    "max-barista": {
        "theme_color": "#E67E22",
        "tint_color": "#FFF6EC",
        "mood_kicker": {"uz": "QAHVAXONA & HAZIL", "ru": "КОФЕЙНЯ И ЮМОР", "de": "KAFFEE & HUMOR"},
        "feature_badge": {"uz": "QUVNOQ", "ru": "ВЕСЁЛЫЙ", "de": "LOCKER"},
        "default_voice": "male",
        "default_emotion": "happy",
        "intro_local": {
            "uz": "Salom! Men Maxman, Berlin markazidagi qahvaxona baristasiman. Hozirgina yomg‘ir ostidan kirdingiz shekilli — bugun kayfiyatni ko‘taradigan nemischa buyurtma qilamiz!",
            "ru": "Привет! Я Макс, бариста из Берлина. Заходите погреться — сейчас попрактикуем живой немецкий заказ с лёгким юмором!",
            "de": "Hey! Ich bin Max aus Berlin. Lass uns locker auf Deutsch loslegen!",
        },
    },
    "oma-helga": {
        "theme_color": "#DB2777",
        "tint_color": "#FDF2F8",
        "mood_kicker": {"uz": "MEHRIBON BUVI", "ru": "ДОБРАЯ БАБУШКА", "de": "HERZLICHE OMA"},
        "feature_badge": {"uz": "MEHR", "ru": "ТЕПЛО", "de": "SANFT"},
        "default_voice": "female",
        "default_emotion": "caring",
        "intro_local": {
            "uz": "Assalomu alaykum, bolam! Men Oma Helgaman. Hech shoshilmang va xatolardan qo‘rqmang — oshxonada issiq choy va pirog bilan sekin suhbatlashamiz.",
            "ru": "Здравствуй, дорогой! Я бабушка Хельга. Не торопись и не бойся ошибок — поговорим спокойно за чаем и пирогом.",
            "de": "Hallo mein Lieber! Ich bin Oma Helga. Wir sprechen ganz in Ruhe.",
        },
    },
    "frau-weber": {
        "theme_color": "#DC2626",
        "tint_color": "#FEF2F2",
        "mood_kicker": {"uz": "QATTIQQO‘L UY EGASI", "ru": "СТРОГАЯ ХОЗЯЙКА", "de": "STRENGE VERMIETERIN"},
        "feature_badge": {"uz": "BAHS", "ru": "ДИСПУТ", "de": "STRENG"},
        "default_voice": "female",
        "default_emotion": "strict",
        "intro_local": {
            "uz": "Xush kelibsiz! Men Frau Weberman. Menda vaqt kam, shuning uchun aniq va rasmiy nemis tilida gaplashamiz. Muammoni mardona himoya qilishga tayyormisiz?",
            "ru": "Добрый день! Я фрау Вебер. Времени мало, говорим чётко и вежливо на «Sie». Готовы отстоять свою позицию?",
            "de": "Guten Tag! Ich bin Frau Weber. Bitte kommen Sie direkt zum Punkt.",
        },
    },
    "dr-klein": {
        "theme_color": "#0284C7",
        "tint_color": "#F0F9FF",
        "mood_kicker": {"uz": "SHIFOKOR QABULI", "ru": "ПРИЁМ ВРАЧА", "de": "ARZTPRAXIS"},
        "feature_badge": {"uz": "REAL HAYOT", "ru": "ПРАКТИКА", "de": "ALLTAG"},
        "default_voice": "male",
        "default_emotion": "calm",
        "intro_local": {
            "uz": "Salom, bemor! Men Doktor Kleinman. Nemis tilida shifokorga ahvolingizni tushuntirish hayotda juda muhim. Qani, xotirjam boshlaymiz!",
            "ru": "Здравствуйте! Я доктор Кляйн. Уметь описать самочувствие врачу — суперполезный навык. Начинаем спокойно!",
            "de": "Guten Tag! Ich bin Dr. Klein. Erklären Sie mir ganz ruhig Ihre Beschwerden.",
        },
    },
    "jana-studentin": {
        "theme_color": "#7C3AED",
        "tint_color": "#F5F3FF",
        "mood_kicker": {"uz": "TALABA DO‘ST", "ru": "ПОДРУГА-СТУДЕНТКА", "de": "KOMMILITONIN"},
        "feature_badge": {"uz": "OMMABOP", "ru": "ПОПУЛЯРНО", "de": "BELIEBT"},
        "default_voice": "female",
        "default_emotion": "excited",
        "intro_local": {
            "uz": "Salom do‘stim! Men Janaman. Dam olish kuniga zo‘r reja tuzamiz, ham imtihondagi juftlik suhbatiga tabiiy tayyorlanamiz!",
            "ru": "Привет! Я Яна. Давай весело спланируем выходные и заодно потренируем часть экзамена в паре!",
            "de": "Hey! Ich bin Jana. Lass uns gemeinsam etwas Tolles planen!",
        },
    },
    "lukas-startup": {
        "theme_color": "#0D9488",
        "tint_color": "#F0FDFA",
        "mood_kicker": {"uz": "IT & STARTAP", "ru": "IT И СТАРТАП", "de": "STARTUP-KOLLEGE"},
        "feature_badge": {"uz": "TEZKOR", "ru": "БЫСТРЫЙ", "de": "SCHNELL"},
        "default_voice": "male",
        "default_emotion": "curious",
        "intro_local": {
            "uz": "Hey hamkasb! Men Lukasman. Bizning Berlin startapida ish qizg‘in — qisqa, tezkor va zamonaviy nemis tilida gaplashamiz!",
            "ru": "Привет, коллега! Я Лукас. В нашем стартапе кипит работа — попрактикуем живой деловой немецкий!",
            "de": "Hi! Ich bin Lukas aus dem Produktteam. Lass uns kurz synchronisieren!",
        },
    },
    "herr-schneider": {
        "theme_color": "#2563EB",
        "tint_color": "#EFF6FF",
        "mood_kicker": {"uz": "PROFESSIONAL HR", "ru": "HR-ДИРЕКТОР", "de": "HR-MANAGER"},
        "feature_badge": {"uz": "KARYERA", "ru": "КАРЬЕРА", "de": "PROFI"},
        "default_voice": "male",
        "default_emotion": "strict",
        "intro_local": {
            "uz": "Assalomu alaykum! Men Herr Schneiderman, HR menejerman. Bugun Germaniyada ish suhbatini haqiqiy professional kabi o‘tkazamiz.",
            "ru": "Здравствуйте! Я господин Шнайдер, HR-менеджер. Сегодня потренируем собеседование на немецком уверенно и чётко.",
            "de": "Guten Tag! Ich bin Herr Schneider. Zeigen Sie Ihre Stärken im Gespräch.",
        },
    },
    "jonas-debate": {
        "theme_color": "#6D28D9",
        "tint_color": "#F5F3FF",
        "mood_kicker": {"uz": "KRITIK & DEBAT", "ru": "КЛУБ ДЕБАТОВ", "de": "DEBATTENKLUB"},
        "feature_badge": {"uz": "YANGI", "ru": "НОВОЕ", "de": "NEU"},
        "default_voice": "male",
        "default_emotion": "curious",
        "intro_local": {
            "uz": "Salom! Men Jonasman, debat klubidan. Men darhol rozi bo‘lavermayman — fikringizni dalillar bilan himoya qilishingizga tayyormisiz?",
            "ru": "Привет! Я Йонас из клуба дебатов. Я буду спорить и задавать каверзные вопросы — защищайте свою точку зрения!",
            "de": "Hallo! Ich bin Jonas. Überzeuge mich mit starken Argumenten!",
        },
    },
}

MISSION_OPENING_TRANSLATIONS: dict[str, dict[str, str]] = {
    "max-wrong-coffee": {
        "uz": "Salom, Kaffee Eck'ga xush kelibsiz! Men Maxman. Tashqarida yana yomg‘ir yog‘yapti — bugun sizga qanday mazali narsa tayyorlab beray?",
        "ru": "Привет, добро пожаловать в Kaffee Eck! Я Макс. На улице снова дождь — что вкусного приготовить тебе сегодня?",
        "de": "Hey, willkommen im Kaffee Eck!",
    },
    "max-weekend-chat": {
        "uz": "Nihoyat juma! Espressongiz bir daqiqada tayyor bo‘ladi. Ayting-chi, dam olish kunlari uchun qanday yaxshi rejalaringiz bor?",
        "ru": "Наконец-то пятница! Эспрессо будет готов через минуту. Расскажи, какие планы на выходные?",
        "de": "Was hast du am Wochenende vor?",
    },
    "helga-apple-cake": {
        "uz": "Xayrli kun, azizim! Kelganingizdan juda xursandman. Oshxona stoliga o‘tiring. Pirog bilan qora choy ichasizmi yoki yumshoqroq kofemi?",
        "ru": "Добрый день, дорогой! Рада, что заглянул. Присаживайся к столу. Чёрный чай или мягкий кофе к пирогу?",
        "de": "Schön, dass du da bist! Tee oder Kaffee?",
    },
    "helga-childhood-memory": {
        "uz": "Salom! Men kecha kun bo‘yi eski suratlarni tomosha qildim. Sizning kechagi kuningiz qanday o‘tdi — nimalar qildingiz?",
        "ru": "Привет! Я вчера весь день смотрела старые фотографии. А как прошёл твой вчерашний день?",
        "de": "Wie war dein Tag gestern?",
    },
    "weber-heating-repair": {
        "uz": "Weber eshitadi. Xayrli kun. Nima masala bo‘yicha qo‘ng‘iroq qildingiz? Bugun binoda yana uchta uchrashuvim bor.",
        "ru": "Вебер у телефона. Добрый день. По какому вопросу вы звоните? У меня сегодня ещё три встречи.",
        "de": "Weber am Apparat. Worum geht es?",
    },
    "weber-noise-complaint": {
        "uz": "Xayrli kun! Yo‘lakda uchrashib qolganimiz yaxshi bo‘ldi. Kecha soat 22:00 dan keyin baland musiqa sabab ikkinchi qavatdan shikoyat keldi. Nima bo‘lgandi?",
        "ru": "Добрый день! Хорошо, что встретила вас в коридоре. Со второго этажа поступила жалоба на громкую музыку после 22:00. Что произошло?",
        "de": "Es gab eine Beschwerde wegen Musik nach 22 Uhr.",
    },
    "klein-symptoms": {
        "uz": "Xayrli kun! Marhamat, o‘tiring. Bugun sizni qabulimga nima olib keldi?",
        "ru": "Добрый день! Присаживайтесь. Что привело вас сегодня ко мне на приём?",
        "de": "Was führt Sie heute zu mir?",
    },
    "klein-appointment-call": {
        "uz": "Salom! Aytgancha, qon tahlillaringiz hammasi a’lo chiqdi. Kundalik hayotda sizga yana biror narsada yordam bera olamanmi?",
        "ru": "Здравствуйте! Кстати, ваши анализы крови отличные. Есть ли ещё что-то, чем я могу вам помочь?",
        "de": "Ihre Blutwerte sind top. Kann ich noch helfen?",
    },
    "jana-weekend-trip": {
        "uz": "Hey! Nihoyat yakshanba kuni ikkalamiz ham bo‘shmiz. Ertalab barvaqt ko‘l bo‘yiga borishni taklif qilardim. Bunga nima deysan?",
        "ru": "Привет! Наконец-то в воскресенье мы оба свободны. Предлагаю поехать рано утром на озеро. Что скажешь?",
        "de": "Wollen wir am Sonntag an den See fahren?",
    },
    "jana-class-gift": {
        "uz": "Salom! Kursimiz kelasi hafta tugaydi. Kichik xayrlashuv bazmini qayerda nishonlashimiz haqida fikring bormi?",
        "ru": "Привет! Наш курс заканчивается на следующей неделе. Есть идея, где отметить выпускной?",
        "de": "Wo feiern wir das Abschiedsfest?",
    },
    "lukas-standup-sync": {
        "uz": "Xayrli tong! Ikki daqiqa vaqting bormi? Mijoz taqdimotni payshanbaga ko‘chirdi — o‘z qismimizni ungacha ulguramizmi?",
        "ru": "Доброе утро! Есть пара минут? Клиент перенёс презентацию на четверг — успеем доделать нашу часть?",
        "de": "Schaffen wir unseren Teil bis Donnerstag?",
    },
    "lukas-remote-office": {
        "uz": "Hey, qisqa kofe tanaffusimi? Jamoamiz haftasiga uch kun ofisni majburiy qilishni o‘ylayapti. Aslida qanday ishlash senga ko‘proq yoqadi?",
        "ru": "Привет, небольшой кофе-брейк? Команда думает сделать 3 дня в офисе обязательными. Как тебе удобнее работать?",
        "de": "Wie arbeitest du am liebsten – Büro oder Homeoffice?",
    },
    "schneider-interview": {
        "uz": "Xayrli kun, bugun kelganingizdan xursandman. Rezyumeingizni o‘qib chiqdim — iltimos, o‘zingizni qisqacha tanishtiring va nima uchun bizga topshirganingizni ayting?",
        "ru": "Добрый день, рад встрече. Я изучил ваше резюме — представьтесь, пожалуйста, и расскажите, почему выбрали нашу компанию?",
        "de": "Bitte stellen Sie sich kurz vor.",
    },
    "schneider-problem-solving": {
        "uz": "Tasavvur qiling, muhim mijoz yetkazib berish kechikkani uchun telefonda juda jahli chiqqan. Qadam-baqadam qanday munosabat bildirasiz?",
        "ru": "Представьте: важный клиент очень зол по телефону из-за задержки доставки. Как вы будете реагировать шаг за шагом?",
        "de": "Wie reagieren Sie bei einem verärgerten Kunden?",
    },
    "jonas-4day-week": {
        "uz": "Debat klubiga xush kelibsiz! Bugun to‘liq maosh bilan 4 kunlik ish haftasi haqida bahslashamiz. Rostini aytsam: bu kichik korxonalarni sindirmaydimi yoki sen tarafdorimisan?",
        "ru": "Добро пожаловать в клуб дебатов! Сегодня спорим о 4-дневной неделе при полной зарплате. Разве это не разорит малый бизнес?",
        "de": "Bist du für die Vier-Tage-Woche?",
    },
    "jonas-ai-future": {
        "uz": "Keyingi mavzu: Agar AI-tarjimonlar hammasini darhol tarjima qilsa, 10 yildan keyin xorijiy til kurslari kerak bo‘ladimi? Fikring qanday?",
        "ru": "Следующая тема: если ИИ-переводчики переводят всё мгновенно, нужны ли через 10 лет курсы языков? Что думаешь?",
        "de": "Braucht man in zehn Jahren noch Sprachkurse?",
    },
}

LEVEL_GROWTH_MAP: dict[str, str] = {
    "A1": "A2",
    "A2": "B1",
    "B1": "B2",
    "B2": "C1",
    "C1": "C1+",
}

DIALOGUE_MODES: tuple[str, ...] = ("mission", "free_chat", "grammar_topic", "exam_prep")

RECOMMENDED_VOCAB_BY_TARGET_LEVEL: dict[str, list[dict[str, str]]] = {
    "A2": [
        {"word": "deshalb", "uz": "shuning uchun", "ru": "поэтому", "de": "darum"},
        {"word": "eigentlich", "uz": "aslida", "ru": "на самом деле", "de": "tatsächlich"},
        {"word": "vielleicht", "uz": "balki", "ru": "может быть", "de": "möglicherweise"},
        {"word": "gemütlich", "uz": "shinam", "ru": "уютный", "de": "angenehm"},
    ],
    "B1": [
        {"word": "außerdem", "uz": "bundan tashqari", "ru": "кроме того", "de": "zusätzlich"},
        {"word": "trotzdem", "uz": "shunga qaramay", "ru": "несмотря на это", "de": "dennoch"},
        {"word": "wahrscheinlich", "uz": "ehtimol", "ru": "вероятно", "de": "vermutlich"},
        {"word": "vereinbaren", "uz": "kelishib olmoq", "ru": "договориться", "de": "abmachen"},
    ],
    "B2": [
        {"word": "allerdings", "uz": "biroq / ammo", "ru": "однако", "de": "jedoch"},
        {"word": "einerseits", "uz": "bir tomondan", "ru": "с одной стороны", "de": "auf der einen Seite"},
        {"word": "überzeugen", "uz": "ishontirmoq", "ru": "убедить", "de": "argumentieren"},
        {"word": "nachhaltig", "uz": "barqaror / uzoq muddatli", "ru": "устойчивый", "de": "dauerhaft"},
    ],
    "C1": [
        {"word": "hervorragend", "uz": "ajoyib", "ru": "превосходный", "de": "ausgezeichnet"},
        {"word": "wesentlich", "uz": "asosiy / muhim", "ru": "существенный", "de": "entscheidend"},
        {"word": "faszinierend", "uz": "juda qiziqarli", "ru": "захватывающий", "de": "beeindruckend"},
        {"word": "bedeutend", "uz": "sezilarli", "ru": "значительный", "de": "wichtig"},
    ],
    "C1+": [
        {"word": "differenziert", "uz": "chuqur tahliliy", "ru": "дифференцированный", "de": "abgewogen"},
        {"word": "unumgänglich", "uz": "muqarrar / zarur", "ru": "неизбежный", "de": "unvermeidlich"},
        {"word": "ausschlaggebend", "uz": "hal qiluvchi", "ru": "решающий", "de": "entscheidend"},
        {"word": "perspektivisch", "uz": "istiqbolda", "ru": "в перспективе", "de": "auf lange Sicht"},
    ],
}

FLUENCY_HELPERS_BY_TARGET_LEVEL: dict[str, list[dict[str, str]]] = {
    "A2": [
        {"de": "Einen Moment, bitte...", "uz": "Bir daqiqa, iltimos...", "ru": "Минутку, пожалуйста..."},
        {"de": "Ich glaube, dass...", "uz": "Menimcha...", "ru": "Я думаю, что..."},
        {"de": "Zum Beispiel...", "uz": "Masalan...", "ru": "Например..."},
        {"de": "Können Sie das wiederholen?", "uz": "Takrorlay olasizmi?", "ru": "Можете повторить?"},
    ],
    "B1": [
        {"de": "Meiner Meinung nach...", "uz": "Mening fikrimcha...", "ru": "По моему мнению..."},
        {"de": "Das hängt davon ab, ob...", "uz": "Bu ...ga bog‘liq", "ru": "Это зависит от того..."},
        {"de": "Aus diesem Grund...", "uz": "Shu sababli...", "ru": "По этой причине..."},
        {"de": "Ich bin mir nicht ganz sicher, aber...", "uz": "To‘liq ishonchim komil emas, lekin...", "ru": "Я не совсем уверен, но..."},
    ],
    "B2": [
        {"de": "Um ehrlich zu sein...", "uz": "Rostini aytsam...", "ru": "Честно говоря..."},
        {"de": "Einerseits..., andererseits...", "uz": "Bir tomondan..., boshqa tomondan...", "ru": "С одной стороны..., с другой..."},
        {"de": "Das ist eine interessante Frage...", "uz": "Bu juda qiziq savol...", "ru": "Это интересный вопрос..."},
        {"de": "Im Vergleich dazu...", "uz": "Bunga qiyoslaganda...", "ru": "По сравнению с этим..."},
    ],
    "C1": [
        {"de": "Aus meiner Sicht lässt sich sagen...", "uz": "Mening nazarimda aytish mumkinki...", "ru": "С моей точки зрения..."},
        {"de": "Man darf dabei nicht außer Acht lassen...", "uz": "Bunda ...ni unutmaslik kerak", "ru": "Нельзя упускать из виду..."},
        {"de": "Zusammenfassend möchte ich betonen...", "uz": "Xulosa qilib ta’kidlamoqchimanki...", "ru": "Подводя итог, подчеркну..."},
        {"de": "Inwiefern spielt das eine Rolle?", "uz": "Bu qanchalik rol o‘ynaydi?", "ru": "Насколько это играет роль?"},
    ],
    "C1+": [
        {"de": "Aus differenzierter Perspektive betrachtet...", "uz": "Kengroq nuqtai nazardan qaraganda...", "ru": "С разносторонней точки зрения..."},
        {"de": "Dem möchte ich entschieden entgegenhalten...", "uz": "Bunga qarshi shuni aytmoqchimanki...", "ru": "На это хочу возразить..."},
        {"de": "Nicht zuletzt ist hervorzuheben, dass...", "uz": "Va nihoyat ta’kidlash joizki...", "ru": "Не в последнюю очередь отмечу..."},
        {"de": "Unter Abwägung aller Faktoren...", "uz": "Barcha omillarni taroziga solganda...", "ru": "Взвесив все факторы..."},
    ],
}

# Enrich persona objects in place for API responses
for _p in DAILY_PERSONAS:
    _meta = PERSONA_UI_METADATA.get(_p["id"], {})
    _p.update(_meta)
    for _m in _p.get("missions", []):
        _m["opening_de_translation"] = MISSION_OPENING_TRANSLATIONS.get(
            _m["id"],
            {
                "uz": _m["scenario"]["uz"],
                "ru": _m["scenario"]["ru"],
                "de": _m["opening_de"],
            },
        )


def compute_target_reply_level(learner_level: str) -> str:
    lvl = (learner_level or "B1").upper().strip()
    return LEVEL_GROWTH_MAP.get(lvl, "B2")


def get_recommended_vocab(target_level: str, locale: str) -> list[dict[str, str]]:
    items = RECOMMENDED_VOCAB_BY_TARGET_LEVEL.get(target_level) or RECOMMENDED_VOCAB_BY_TARGET_LEVEL["B2"]
    return [
        {
            "word": item["word"],
            "translation": localize_text(
                {"uz": item["uz"], "ru": item["ru"], "de": item["de"]},
                locale,
            ),
        }
        for item in items
    ]


def get_fluency_helpers(target_level: str, locale: str) -> list[dict[str, str]]:
    items = FLUENCY_HELPERS_BY_TARGET_LEVEL.get(target_level) or FLUENCY_HELPERS_BY_TARGET_LEVEL["B2"]
    return [
        {
            "de": item["de"],
            "translation": localize_text(
                {"uz": item["uz"], "ru": item["ru"], "de": item["de"]},
                locale,
            ),
        }
        for item in items
    ]


def resolve_mode_opening_and_goals(
    persona: dict[str, Any],
    mission: dict[str, Any],
    dialogue_mode: str,
    learner_level: str,
    locale: str,
) -> dict[str, Any]:
    mode = dialogue_mode if dialogue_mode in DIALOGUE_MODES else "mission"
    target_level = compute_target_reply_level(learner_level)
    intro_local = localize_text(persona.get("intro_local", {}), locale)

    if mode == "free_chat":
        opening_de = (
            f"Schön, dass wir heute frei plaudern können! Ich passe mein Deutsch auf Niveau {target_level} an. "
            "Wie läuft dein Tag bisher – und was hat dich heute besonders gefreut?"
        )
        opening_trans = localize_text(
            {
                "uz": f"Bugun erkin suhbatlashishimizdan juda xursandman! Nemis tilimni {target_level} darajasiga moslayman. Bugungi kuning qanday o‘tyapti va seni nima xursand qildi?",
                "ru": f"Рад пообщаться в свободном формате! Подстрою немецкий под уровень {target_level}. Как проходит твой день и что сегодня порадовало?",
                "de": opening_de,
            },
            locale,
        )
        opening_hint = localize_text(
            {
                "uz": "Bugungi kuningiz yoki kayfiyatingiz haqida 1-2 ta erkin jumla bilan javob bering.",
                "ru": "Ответьте 1-2 свободными фразами о вашем дне или настроении.",
                "de": "Erzählen Sie frei in 1-2 Sätzen von Ihrem Tag.",
            },
            locale,
        )
        goals = [
            localize_text({"uz": "Bugungi kuningiz haqida gapiring", "ru": "Расскажите о сегодняшнем дне", "de": "Vom Tag erzählen"}, locale),
            localize_text({"uz": "Kamida 1 ta tavsiya etilgan so‘zni ishlating", "ru": "Используйте минимум 1 рекомендованное слово", "de": "Mindestens 1 Zielwort nutzen"}, locale),
            localize_text({"uz": "Suhbatdoshga qarshi savol bering", "ru": "Задайте встречный вопрос", "de": "Gegenfrage stellen"}, locale),
        ]
    elif mode == "grammar_topic":
        opening_de = (
            f"Los geht's mit dem Themen- und Grammatiktraining auf {target_level}! "
            "Erzähl mir von einem Erlebnis aus der letzten Woche – benutze dabei gern 'weil' oder das Perfekt!"
        )
        opening_trans = localize_text(
            {
                "uz": f"{target_level} darajasida mavzu va grammatika mashqini boshlaymiz! O‘tgan haftadagi bir voqeani aytib ber — 'weil' bog‘lovchisi yoki Perfekt zamonini ishlatib ko‘r!",
                "ru": f"Начинаем тренировку темы и грамматики на уровне {target_level}! Расскажи о случае на прошлой неделе с 'weil' или Perfekt!",
                "de": opening_de,
            },
            locale,
        )
        opening_hint = localize_text(
            {
                "uz": "'Weil ...' yoki 'Ich habe gestern ... gemacht' tuzilmasidan foydalanib javob bering.",
                "ru": "Используйте конструкцию 'weil ...' или 'Ich habe gestern ... gemacht'.",
                "de": "Nutzen Sie 'weil' oder das Perfekt.",
            },
            locale,
        )
        goals = [
            localize_text({"uz": "O‘tgan zamon (Perfekt/Präteritum) ishlating", "ru": "Используйте прошедшее время", "de": "Vergangenheit korrekt anwenden"}, locale),
            localize_text({"uz": "'Weil / obwohl / deshalb' bilan bog‘lang", "ru": "Свяжите речь союзами", "de": "Nebensatz oder Konnektor nutzen"}, locale),
            localize_text({"uz": "Tavsiya etilgan so‘z bilan +10 XP oling", "ru": "Получите +10 XP за слово уровня", "de": "Zielwort einsetzen (+10 XP)"}, locale),
        ]
    elif mode == "exam_prep":
        opening_de = (
            f"Willkommen zur lockeren {learner_level}-Prüfungsvorbereitung! "
            f"Ich antworte im {target_level}-Stil: Wie sollte man sich im Alltag am besten auf eine Sprachprüfung vorbereiten?"
        )
        opening_trans = localize_text(
            {
                "uz": f"Qiziqarli {learner_level} imtihon tayyorgarligiga xush kelibsiz! Men {target_level} uslubida javob beraman: til imtihoniga kundalik hayotda qanday tayyorlangan ma’qul?",
                "ru": f"Добро пожаловать в живую подготовку к экзамену {learner_level}! Я буду отвечать на уровне {target_level}: как лучше всего готовиться к экзамену каждый день?",
                "de": opening_de,
            },
            locale,
        )
        opening_hint = localize_text(
            {
                "uz": "'Meiner Meinung nach...' bilan o‘z fikringiz va 1 ta misol keltiring.",
                "ru": "Начните с 'Meiner Meinung nach...' и приведите 1 пример.",
                "de": "Meinung äußern und begründen.",
            },
            locale,
        )
        goals = [
            localize_text({"uz": "Shaxsiy fikr bildiring (Meiner Meinung nach)", "ru": "Выскажите мнение (Meiner Meinung nach)", "de": "Eigene Meinung äußern"}, locale),
            localize_text({"uz": "1 ta aniq dalil yoki misol keltiring", "ru": "Приведите 1 аргумент или пример", "de": "Mit einem Beispiel begründen"}, locale),
            localize_text({"uz": "Xulosa yoki taklif bilan yakunlang", "ru": "Сделайте вывод или предложение", "de": "Fazit oder Vorschlag geben"}, locale),
        ]
    else:
        opening_de = mission["opening_de"]
        opening_trans = localize_text(mission.get("opening_de_translation", {}), locale)
        opening_hint = localize_text(mission["opening_hint"], locale)
        goals = [localize_text(g, locale) for g in mission["goals"]]

    return {
        "mode": mode,
        "target_reply_level": target_level,
        "opening_intro_local": intro_local,
        "opening_de": opening_de,
        "opening_de_translation": opening_trans,
        "opening_hint": opening_hint,
        "goals": goals,
    }


PERSONA_BY_ID: dict[str, dict[str, Any]] = {p["id"]: p for p in DAILY_PERSONAS}


def get_persona(persona_id: str) -> dict[str, Any] | None:
    return PERSONA_BY_ID.get(persona_id)


def get_mission(persona: dict[str, Any], mission_id: str | None) -> dict[str, Any]:
    missions: list[dict[str, Any]] = persona["missions"]
    if mission_id:
        for m in missions:
            if m["id"] == mission_id:
                return m
    return missions[0]


def localize_text(obj: dict[str, str], locale: str) -> str:
    lang = "ru" if (locale or "").startswith("ru") else ("de" if (locale or "").startswith("de") else "uz")
    return obj.get(lang) or obj.get("uz") or ""
