"""Fixed list of practice topics (ADR-006).

The AI names mistakes freely ("Perfekt (sein)", "Satzklammer"), so tags are mapped to these codes.
Openings, goals and starters are original. They need approval from a German teacher before launch.
"""

from __future__ import annotations

from typing import Any, TypedDict


class PracticeTopic(TypedDict):
    names: dict[str, str]
    opening: dict[str, str]
    hint: dict[str, str]
    goals: list[dict[str, str]]
    starters: list[dict[str, str]]
    coach_en: str


_ASK_BACK = {
    "uz": "Suhbatdoshga savol bering",
    "ru": "Задайте встречный вопрос",
    "de": "Eine Gegenfrage stellen",
}


def _topic(
    names: tuple[str, str, str],
    opening: tuple[str, str, str],
    hint: tuple[str, str, str],
    goals: list[tuple[str, str, str]],
    starters: list[tuple[str, str, str]],
    coach_en: str,
) -> PracticeTopic:
    """Texts are given as (de, uz, ru)."""

    def loc(text: tuple[str, str, str]) -> dict[str, str]:
        return {"de": text[0], "uz": text[1], "ru": text[2]}

    return {
        "names": loc(names),
        "opening": loc(opening),
        "hint": loc(hint),
        "goals": [loc(g) for g in goals] + [_ASK_BACK],
        "starters": [loc(s) for s in starters],
        "coach_en": coach_en,
    }


TOPICS: dict[str, PracticeTopic] = {
    "perfekt": _topic(
        ("Perfekt", "Perfekt zamoni", "Perfekt"),
        (
            "Erzähl mir von deinem letzten Wochenende: Wo bist du gewesen und was hast du gemacht?",
            "O‘tgan dam olish kunlaring haqida gapirib ber: qayerda bo‘lding va nima qilding?",
            "Расскажи о прошлых выходных: где ты был(а) и что делал(а)?",
        ),
        (
            "Antworte im Perfekt: „Ich bin … gefahren“, „Ich habe … gemacht“.",
            "Perfekt bilan javob bering: «Ich bin … gefahren», «Ich habe … gemacht».",
            "Отвечайте в Perfekt: «Ich bin … gefahren», «Ich habe … gemacht».",
        ),
        [
            ("Ein Verb der Bewegung mit „sein“ benutzen", "Harakat fe’lini «sein» bilan ishlating", "Используйте глагол движения с «sein»"),
            ("Ein Verb mit „haben“ benutzen", "Boshqa fe’lni «haben» bilan ishlating", "Используйте глагол с «haben»"),
        ],
        [
            ("Am Samstag bin ich nach … gefahren.", "Shanba kuni … ga bordim.", "В субботу я ездил(а) в …"),
            ("Dort habe ich … gesehen.", "U yerda … ko‘rdim.", "Там я видел(а) …"),
            ("Am Abend sind wir … gegangen.", "Kechqurun biz … ga bordik.", "Вечером мы пошли …"),
        ],
        "Perfekt with haben/sein and the past participle at the end of the sentence",
    ),
    "nebensatz": _topic(
        ("Nebensätze mit weil, obwohl, dass", "weil, obwohl, dass", "weil, obwohl, dass"),
        (
            "Warum lernst du Deutsch? Und was findest du schwierig, obwohl du viel übst?",
            "Nega nemis tilini o‘rganyapsan? Ko‘p mashq qilsang ham, nima qiyin bo‘lyapti?",
            "Почему ты учишь немецкий? И что даётся трудно, хотя ты много занимаешься?",
        ),
        (
            "Nach „weil“, „obwohl“ und „dass“ steht das Verb am Ende.",
            "«weil», «obwohl» va «dass» dan keyin fe’l gap oxirida turadi.",
            "После «weil», «obwohl» и «dass» глагол стоит в конце.",
        ),
        [
            ("Einen Grund mit „weil“ nennen", "«weil» bilan sabab ayting", "Назовите причину с «weil»"),
            ("Einen Satz mit „obwohl“ oder „dass“ bilden", "«obwohl» yoki «dass» bilan gap tuzing", "Составьте фразу с «obwohl» или «dass»"),
        ],
        [
            ("Ich lerne Deutsch, weil ich … möchte.", "Nemis tilini o‘rganyapman, chunki … istayman.", "Я учу немецкий, потому что хочу …"),
            ("Ich finde, dass … schwierig ist.", "Menimcha, … qiyin.", "Я считаю, что … — это трудно."),
            ("Obwohl ich viel übe, mache ich Fehler bei …", "Ko‘p mashq qilsam ham, … da xato qilaman.", "Хотя я много занимаюсь, я ошибаюсь в …"),
        ],
        "subordinate clauses with weil, obwohl and dass, with the finite verb at the end",
    ),
    "word_order": _topic(
        ("Wortstellung", "So‘z tartibi", "Порядок слов"),
        (
            "Wie sieht ein normaler Tag bei dir aus? Was machst du morgens, mittags und am Abend?",
            "Oddiy kuning qanday o‘tadi? Ertalab, tushda va kechqurun nima qilasan?",
            "Как проходит твой обычный день? Что ты делаешь утром, днём и вечером?",
        ),
        (
            "Beginne mit der Zeit, dann kommt sofort das Verb: „Morgens trinke ich …“.",
            "Gapni vaqtdan boshlang, keyin darhol fe’l keladi: «Morgens trinke ich …».",
            "Начните со времени, сразу после него — глагол: «Morgens trinke ich …».",
        ),
        [
            ("Einen Satz mit einer Zeitangabe beginnen", "Gapni vaqt so‘zi bilan boshlang", "Начните фразу с указания времени"),
            ("Einen Satz mit „müssen“, „können“ oder „wollen“ bilden", "«müssen», «können» yoki «wollen» bilan gap tuzing", "Составьте фразу с «müssen», «können» или «wollen»"),
        ],
        [
            ("Morgens trinke ich zuerst …", "Ertalab avval … ichaman.", "Утром я сначала пью …"),
            ("Dann muss ich … gehen.", "Keyin … ga borishim kerak.", "Потом мне нужно идти …"),
            ("Am Abend möchte ich … lesen.", "Kechqurun … o‘qimoqchiman.", "Вечером я хочу почитать …"),
        ],
        "main clause word order: verb in second position, infinitive at the end after modal verbs",
    ),
    "cases": _topic(
        ("Dativ und Akkusativ", "Dativ va Akkusativ", "Dativ и Akkusativ"),
        (
            "Bald ist ein Fest in deiner Familie. Wem schenkst du etwas, und was kaufst du?",
            "Yaqinda oilangizda bayram bor. Kimga sovg‘a qilasan va nima sotib olasan?",
            "Скоро праздник в твоей семье. Кому ты сделаешь подарок и что купишь?",
        ),
        (
            "Wem? Dativ: „meiner Mutter“. Was? Akkusativ: „einen Schal“.",
            "Kimga? Dativ: «meiner Mutter». Nimani? Akkusativ: «einen Schal».",
            "Кому? Dativ: «meiner Mutter». Что? Akkusativ: «einen Schal».",
        ),
        [
            ("Eine Person im Dativ nennen", "Kimga ekanini Dativ bilan ayting", "Назовите, кому, в Dativ"),
            ("Eine Sache im Akkusativ nennen", "Nimani ekanini Akkusativ bilan ayting", "Назовите, что, в Akkusativ"),
        ],
        [
            ("Ich schenke meiner Mutter …", "Onamga … sovg‘a qilaman.", "Я подарю маме …"),
            ("Für meinen Bruder kaufe ich einen …", "Akamga … sotib olaman.", "Для брата я куплю …"),
            ("Ich helfe meinem Vater beim …", "Otamga … da yordam beraman.", "Я помогаю отцу с …"),
        ],
        "dative and accusative endings of articles and pronouns",
    ),
    "articles": _topic(
        ("Artikel (der, die, das)", "Artikllar (der, die, das)", "Артикли (der, die, das)"),
        (
            "Beschreib mir dein Zimmer: Welche Möbel hast du, und wo stehen sie?",
            "Xonangni tasvirlab ber: qanday mebellaring bor va ular qayerda turadi?",
            "Опиши свою комнату: какая у тебя мебель и где она стоит?",
        ),
        (
            "Lerne Nomen mit Artikel: der Tisch, die Lampe, das Bett.",
            "Otlarni artikli bilan ayting: der Tisch, die Lampe, das Bett.",
            "Называйте предметы с артиклем: der Tisch, die Lampe, das Bett.",
        ),
        [
            ("Drei Gegenstände mit Artikel nennen", "Uchta buyumni artikli bilan ayting", "Назовите три предмета с артиклем"),
            ("„ein“, „eine“ oder „einen“ richtig benutzen", "«ein», «eine» yoki «einen» ni to‘g‘ri ishlating", "Правильно используйте «ein», «eine» или «einen»"),
        ],
        [
            ("In meinem Zimmer gibt es einen …", "Xonamda … bor.", "В моей комнате есть …"),
            ("Das Bett steht neben dem …", "Karavot … yonida turadi.", "Кровать стоит рядом с …"),
            ("Die Lampe ist …", "Chiroq …", "Лампа …"),
        ],
        "noun gender and the correct definite or indefinite article",
    ),
    "prepositions": _topic(
        ("Präpositionen", "Predloglar", "Предлоги"),
        (
            "Wie kommst du von zu Hause zur Arbeit oder zur Schule? Womit fährst du?",
            "Uydan ishga yoki maktabga qanday borasan? Nimada borasan?",
            "Как ты добираешься из дома на работу или в школу? На чём ты едешь?",
        ),
        (
            "„mit dem Bus“, „zur Schule“, „in die Stadt“.",
            "«mit dem Bus», «zur Schule», «in die Stadt» kabi iboralarni ishlating.",
            "Используйте «mit dem Bus», «zur Schule», «in die Stadt».",
        ),
        [
            ("Ein Verkehrsmittel mit „mit“ nennen", "Transportni «mit» bilan ayting", "Назовите транспорт с «mit»"),
            ("Ein Ziel mit „zu“, „in“ oder „nach“ nennen", "Boradigan joyni «zu», «in» yoki «nach» bilan ayting", "Назовите цель пути с «zu», «in» или «nach»"),
        ],
        [
            ("Ich fahre mit dem … zur Arbeit.", "Ishga … da boraman.", "Я езжу на работу на …"),
            ("Zuerst gehe ich zu Fuß bis zur …", "Avval … gacha piyoda boraman.", "Сначала я иду пешком до …"),
            ("Dann steige ich in den … ein.", "Keyin … ga chiqaman.", "Потом я сажусь в …"),
        ],
        "prepositions and the case they require",
    ),
    "konjunktiv2": _topic(
        ("Konjunktiv II", "Konjunktiv II", "Konjunktiv II"),
        (
            "Stell dir vor, du hättest ein Jahr frei und genug Geld. Was würdest du machen?",
            "Tasavvur qil: bir yil bo‘sh vaqting va yetarli puling bor. Nima qilar eding?",
            "Представь, что у тебя есть свободный год и достаточно денег. Что бы ты делал(а)?",
        ),
        (
            "Benutze „würde“ + Infinitiv, „hätte“, „wäre“ oder „könnte“.",
            "«würde» + infinitiv, «hätte», «wäre» yoki «könnte» ishlating.",
            "Используйте «würde» + инфинитив, «hätte», «wäre» или «könnte».",
        ),
        [
            ("Einen Wunsch mit „würde“ sagen", "«würde» bilan istak bildiring", "Выразите желание с «würde»"),
            ("Einen Satz mit „hätte“, „wäre“ oder „könnte“ bilden", "«hätte», «wäre» yoki «könnte» bilan gap tuzing", "Составьте фразу с «hätte», «wäre» или «könnte»"),
        ],
        [
            ("Ich würde gern …", "Men … qilgan bo‘lardim.", "Я бы с удовольствием …"),
            ("Wenn ich mehr Zeit hätte, würde ich …", "Ko‘proq vaqtim bo‘lganda, … edim.", "Если бы у меня было больше времени, я бы …"),
            ("Am liebsten wäre ich in …", "Eng ko‘p … da bo‘lishni istardim.", "Больше всего я хотел(а) бы быть в …"),
        ],
        "Konjunktiv II for wishes and unreal situations (würde, hätte, wäre, könnte)",
    ),
    "adjectives": _topic(
        ("Adjektivendungen", "Sifat qo‘shimchalari", "Окончания прилагательных"),
        (
            "Beschreib eine Person, die du magst: Wie sieht sie aus, und was trägt sie oft?",
            "O‘zing yoqtirgan bir insonni tasvirla: ko‘rinishi qanday va ko‘pincha nima kiyadi?",
            "Опиши человека, который тебе нравится: как он выглядит и что часто носит?",
        ),
        (
            "Vor dem Nomen bekommt das Adjektiv eine Endung: „ein roter Pullover“.",
            "Ot oldidan sifatga qo‘shimcha qo‘shiladi: «ein roter Pullover».",
            "Перед существительным у прилагательного есть окончание: «ein roter Pullover».",
        ),
        [
            ("Das Aussehen mit zwei Adjektiven beschreiben", "Ko‘rinishini ikkita sifat bilan tasvirlang", "Опишите внешность двумя прилагательными"),
            ("Kleidung mit Farbe nennen", "Kiyimni rangi bilan ayting", "Назовите одежду с цветом"),
        ],
        [
            ("Sie hat lange, dunkle …", "Uning uzun, to‘q …", "У неё длинные тёмные …"),
            ("Er trägt oft einen blauen …", "U ko‘pincha ko‘k … kiyadi.", "Он часто носит синий …"),
            ("Das ist ein sehr netter …", "Bu juda yaxshi …", "Это очень приятный …"),
        ],
        "adjective endings before nouns",
    ),
    "polite_requests": _topic(
        ("Höfliche Bitten und Vorschläge", "Iltimos va taklif", "Просьбы и предложения"),
        (
            "Wir wollen am Samstag zusammen etwas unternehmen. Was schlägst du vor?",
            "Shanba kuni birga biror narsa qilmoqchimiz. Nima taklif qilasan?",
            "В субботу мы хотим что-нибудь сделать вместе. Что ты предложишь?",
        ),
        (
            "Mach einen Vorschlag („Wie wäre es mit …?“) und bitte um etwas („Könntest du bitte …?“).",
            "Taklif bildiring («Wie wäre es mit …?») va biror narsani iltimos qiling («Könntest du bitte …?»).",
            "Сделайте предложение («Wie wäre es mit …?») и попросите о чём-то («Könntest du bitte …?»).",
        ),
        [
            ("Einen Vorschlag machen", "Taklif bildiring", "Сделайте предложение"),
            ("Höflich um etwas bitten", "Muloyim iltimos qiling", "Вежливо попросите о чём-то"),
        ],
        [
            ("Wie wäre es mit …?", "… qilsak-chi?", "Как насчёт …?"),
            ("Könntest du bitte …?", "Iltimos, … qila olasanmi?", "Не мог(ла) бы ты, пожалуйста, …?"),
            ("Wollen wir am Samstag …?", "Shanba kuni … qilamizmi?", "Давай в субботу …?"),
        ],
        "making suggestions and polite requests, and reacting to them",
    ),
    "linking_ideas": _topic(
        ("Gedanken verbinden", "Fikrni bog‘lash", "Связная речь"),
        (
            "Lernt man eine Sprache besser allein oder in einer Gruppe? Was ist deine Meinung, und warum?",
            "Tilni yolg‘iz o‘rgangan yaxshimi yoki guruhdami? Fikring qanday va nega?",
            "Язык лучше учить одному или в группе? Что ты думаешь и почему?",
        ),
        (
            "Verbinde deine Sätze: „deshalb“, „zum Beispiel“, „einerseits … andererseits“.",
            "Gaplarni bog‘lang: «deshalb», «zum Beispiel», «einerseits … andererseits».",
            "Связывайте фразы: «deshalb», «zum Beispiel», «einerseits … andererseits».",
        ),
        [
            ("Die eigene Meinung sagen und begründen", "Fikringizni ayting va asoslang", "Выскажите мнение и обоснуйте его"),
            ("Ein Beispiel oder ein Gegenargument nennen", "Misol yoki qarshi fikr keltiring", "Приведите пример или контраргумент"),
        ],
        [
            ("Meiner Meinung nach lernt man besser …", "Menimcha, … yaxshiroq o‘rganiladi.", "По-моему, лучше учиться …"),
            ("Deshalb finde ich …", "Shuning uchun menimcha …", "Поэтому я считаю …"),
            ("Zum Beispiel …", "Masalan, …", "Например, …"),
        ],
        "connecting sentences with connectors, giving reasons and examples",
    ),
}

_FALLBACK_REPLIES_DE = [
    "Verstehe! Erzähl mir gern noch ein bisschen mehr darüber.",
    "Interessant! Kannst du mir ein Beispiel geben?",
    "Danke, das war spannend! Möchtest du noch etwas ergänzen?",
]

# Plan exercises without a conversation; practised on their own pages
READING, LISTENING = "reading", "listening"
_SKILL_NAMES_UZ = {READING: "O‘qib tushunish", LISTENING: "Eshitib tushunish"}

# The first matching row wins, so specific topics come before general ones.
_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("nebensatz", ("nebens", "weil", "obwohl", "dass", "subjunktion", "bog'lovchi")),
    ("perfekt", ("perfekt", "partizip", "hilfsverb", "vergangenheit", "sifatdosh")),
    ("konjunktiv2", ("konjunktiv", "würde", "könnte")),
    ("adjectives", ("adjektiv", "sifat", "adjective")),
    ("prepositions", ("präposition", "predlog", "preposition")),
    ("cases", ("dativ", "akkusativ", "genitiv", "kasus")),
    ("articles", ("artikel", "artikl", "genus", "article")),
    ("word_order", ("wortstellung", "satzstellung", "verbstellung", "verbposition", "satzbau", "satzklammer",
                    "inversion", "word order", "so'z tartibi")),
    ("polite_requests", ("höflich", "vorschl", "taklif", "iltimos", "polite")),
    ("linking_ideas", ("konnektor", "flüssigkeit", "kohärenz", "gedanken", "fikrni", "connector")),
]
# Spelling and vague tags say nothing about a grammar topic
_IGNORED = ("großschreib", "rechtschreib", "ausdruck", "ai band")
# Results of reading and listening sets are named after the set, whose title is not a topic
_SET_PREFIXES = ("lesen:", "hoeren:")


def classify_topic(tag: str | None) -> str | None:
    """Map a free-form mistake tag or an old skill name to a topic code."""
    text = (tag or "").strip().lower()
    if text in TOPICS:
        return text
    for mark in "‘’ʻʼ`":
        text = text.replace(mark, "'")
    if not text or text.startswith(_SET_PREFIXES) or any(word in text for word in _IGNORED):
        return None
    return next((code for code, words in _KEYWORDS if any(word in text for word in words)), None)


def topic_name_uz(code: str) -> str:
    return TOPICS[code]["names"]["uz"] if code in TOPICS else _SKILL_NAMES_UZ[code]


def with_topic(mission: dict[str, Any], topic_code: str | None) -> dict[str, Any]:
    """A persona's mission with its content replaced by the topic; unchanged without a topic."""
    topic = TOPICS.get(topic_code or "")
    if topic is None:
        return mission
    return {
        **mission,
        "title": topic["names"],
        "scenario": topic["opening"],
        "opening_de": topic["opening"]["de"],
        "opening_de_translation": topic["opening"],
        "opening_hint": topic["hint"],
        "goals": topic["goals"],
        "goal_keywords_de": [],
        "fallback_replies_de": _FALLBACK_REPLIES_DE,
        "starter_redemittel": topic["starters"],
    }


def topic_coaching(topic_code: str | None) -> str:
    """Extra instruction for the AI partner in a topic conversation."""
    topic = TOPICS.get(topic_code or "")
    if topic is None:
        return ""
    return (
        f"FOCUS TOPIC: {topic['coach_en']}. Ask questions that make the learner use it naturally in every turn. "
        "Correct mistakes in the focus topic first and mention other mistakes only when they block understanding. "
        "Do not lecture; keep it a real conversation. "
    )


def topic_tag_rule(topic_code: str | None) -> str:
    """Keeps mistake tags of a topic conversation recognisable."""
    topic = TOPICS.get(topic_code or "")
    if topic is None:
        return ""
    return (
        f"For a mistake in the focus topic, issue_tag must be exactly '{topic['names']['de']}'; "
        "for any other mistake name its own grammar topic. "
    )
