import type { CycleActivityGroup } from "@prisma/client";

// sprint-29-tasks.md S29-04 — which tasks may be awkward during a period,
// by the words of the title, in English, Russian, Ukrainian and Spanish.

export const DEFAULT_ACTIVITY_GROUPS: CycleActivityGroup[] = [
  "DOCTOR",
  "WATER",
  "BODY",
];

export const ACTIVITY_GROUPS: {
  key: CycleActivityGroup;
  label: string;
  hint: string;
}[] = [
  {
    key: "DOCTOR",
    label: "Doctor and tests",
    hint: "Gynaecologist, smear, pelvic scan, urine test",
  },
  {
    key: "WATER",
    label: "Water and heat",
    hint: "Pool, sea, sauna, spa",
  },
  {
    key: "BODY",
    label: "Body care",
    hint: "Massage, waxing, sugaring, laser",
  },
  { key: "EFFORT", label: "Sport", hint: "Workout, dancing, a long hike" },
  {
    key: "PLANS",
    label: "Big plans",
    hint: "Vacation, beach, photo shoot, a date",
  },
];

type Words = {
  /** The word begins with it: endings differ. */
  stems: string[];
  /** The whole word: its beginning means other things ("баня" — "банк"). */
  words?: string[];
  /** Every stem is somewhere in the title. */
  phrases?: string[][];
  /** Any of these stems — it's about something else. */
  not?: string[];
};

// Written as `normalize` leaves them: lower case, no accents, "е" for "ё".
const VOCABULARY: Record<CycleActivityGroup, Words> = {
  DOCTOR: {
    stems: [
      "гинеколог",
      "гінеколог",
      "gynec",
      "gynaec",
      "ginecolog",
      "кольпоскоп",
      "colposcop",
      "papanicolau",
      "citolog",
      "цитолог",
      "smear",
      "мазок",
      "мазк",
    ],
    words: ["gyn", "obgyn", "iud", "вмс"],
    phrases: [
      ["анализ", "моч"],
      ["аналіз", "сеч"],
      ["urin", "test"],
      ["analisis", "orina"],
      ["pap", "test"],
      ["узи", "таз"],
      ["узд", "таз"],
      ["pelvic"],
      ["ecografia", "pelvic"],
      ["transvaginal"],
      ["трансвагинал"],
      ["трансвагінал"],
    ],
  },
  WATER: {
    stems: [
      "бассейн",
      "басейн",
      "piscina",
      "плава",
      "swim",
      "natacion",
      "nadar",
      "сауна",
      "сауну",
      "сауне",
      "сауні",
      "sauna",
      "лазн",
      "аквапарк",
      "waterpark",
      "джакузи",
      "джакузі",
      "jacuzzi",
      "хаммам",
      "хамам",
      "hammam",
      "snorkel",
    ],
    words: [
      ...["pool", "spa", "спа", "sea", "termas"],
      ...["баня", "баню", "бане", "бани", "баней"],
      ...["море", "моря", "морю", "термы", "термах", "терми"],
    ],
    phrases: [
      ["water", "park"],
      ["hot", "tub"],
      ["parque", "acuatico"],
    ],
  },
  BODY: {
    stems: [
      "массаж",
      "масаж",
      "massage",
      "masaje",
      "эпиляц",
      "епіляц",
      "депиляц",
      "депіляц",
      "epilat",
      "epilac",
      "depilat",
      "depilac",
      "шугаринг",
      "шугарінг",
      "sugaring",
      "waxing",
      "лазер",
      "laser",
      "обертыван",
      "обгортан",
      "бикини",
      "бікіні",
      "bikini",
    ],
    words: ["wax"],
    phrases: [
      ["hair", "removal"],
      ["body", "wrap"],
      ["envoltura", "corporal"],
    ],
    not: ["принтер", "printer", "impresora"],
  },
  EFFORT: {
    stems: [
      "трениров",
      "тренуван",
      "workout",
      "entrenamiento",
      "кроссфит",
      "кросфіт",
      "crossfit",
      "спортзал",
      "gimnasio",
      "танц",
      "danc",
      "baile",
      "bailar",
      "hik",
      "senderismo",
      "пробежк",
      "пробіжк",
      "марафон",
      "marathon",
      "maraton",
    ],
    words: ["gym", "entreno", "поход", "похід", "походи", "run", "running"],
  },
  PLANS: {
    stems: [
      "отпуск",
      "відпустк",
      "vacation",
      "vacaciones",
      "пляж",
      "beach",
      "фотосес",
      "photoshoot",
      "свидани",
      "побачен",
    ],
    words: ["playa"],
    phrases: [
      ["photo", "shoot"],
      ["photo", "session"],
      ["sesion", "foto"],
      ["date", "night"],
      ["romantic"],
    ],
  },
};

function normalize(text: string): string {
  return (
    text
      .toLowerCase()
      .replaceAll("ё", "е")
      // Latin accents only: decomposing would break "й" and "ї".
      .replace(/[áéíóúüñ]/g, (letter) => letter.normalize("NFD")[0])
  );
}

function wordsOf(text: string): string[] {
  return normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

function matches(words: string[], vocabulary: Words): boolean {
  const has = (stem: string) => words.some((word) => word.startsWith(stem));
  if (vocabulary.not?.some(has)) return false;
  return (
    vocabulary.stems.some(has) ||
    (vocabulary.words?.some((word) => words.includes(word)) ?? false) ||
    (vocabulary.phrases?.some((phrase) => phrase.every(has)) ?? false)
  );
}

/** "teeth whitening" — every word of it; a short one only as a whole word. */
function matchesOwn(words: string[], own: string): boolean {
  const parts = wordsOf(own);
  return (
    parts.length > 0 &&
    parts.every((part) =>
      words.some((word) =>
        part.length < 4 ? word === part : word.startsWith(part),
      ),
    )
  );
}

export type ActivityMatch = CycleActivityGroup | "CUSTOM";

/** What kind of activity a title is, of those to warn about; or null. */
export function activityOf(
  title: string,
  groups: CycleActivityGroup[],
  customWords: string[],
): ActivityMatch | null {
  const words = wordsOf(title);
  const group = ACTIVITY_GROUPS.find(
    ({ key }) => groups.includes(key) && matches(words, VOCABULARY[key]),
  );
  if (group) return group.key;
  return customWords.some((own) => matchesOwn(words, own)) ? "CUSTOM" : null;
}
