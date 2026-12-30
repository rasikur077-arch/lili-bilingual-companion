/**
 * Detects explicit "remember this" requests (English, Bangla, Banglish) and
 * blocks sensitive details from ever being stored. Pure functions — no storage.
 */

export const MAX_MEMORY_LENGTH = 300;

// Trigger phrases. Order matters: longer phrases first.
const TRIGGERS: RegExp[] = [
  // English
  /\b(?:please\s+)?(?:don'?t|do\s+not|never)\s+forget\b(?:\s+that)?/i,
  /\b(?:please\s+)?(?:always\s+)?remember\b(?:\s+(?:this|that))?/i,
  /\bkeep\s+in\s+mind\b(?:\s+that)?/i,
  /\b(?:save|add|store)\s+(?:this\s+|that\s+)?(?:to|in)\s+(?:your\s+)?memory\b/i,
  /\bmake\s+a\s+note\b(?:\s+that)?/i,
  // Banglish
  /\b(?:eta|eita|ata)?\s*mone\s+(?:rekho|rakhbe|rakhba|rakhio|rakho|rakhben|raikho|rekhe\s+dao)\b(?:\s+(?:je|ja))?/i,
  /\bbhule\s+(?:jeo|jaio|jabe|jaben)\s+na\b(?:\s+(?:je|ja))?/i,
  // Bangla
  /(?:এটা|এটি|এইটা|এই\s*কথাটা)?\s*মনে\s+(?:রেখো|রাখবে|রাখো|রাখবা|রাখিও|রাখুন|রাখবেন|রেখে\s+দাও|রেখে\s+দিও)(?:\s+(?:যে|যা))?/u,
  /ভুলে\s+(?:যেও|যাবে|যেয়ো|যাবেন)\s+না(?:\s+(?:যে|যা))?/u,
];

// Questions about memory, not requests to save.
const RECALL_QUESTION =
  /\b(?:do|did)\s+you\s+(?:still\s+)?remember\b|\b(?:can|could|will)\s+you\s+remember\b(?!\s+(?:that|this)\b)|\bwhat\s+do\s+you\s+remember\b|\bremember\s+(?:when|what|how|me)\b|তোমার\s+কি\s+মনে\s+আছে|মনে\s+আছে\s*\?|mone\s+ache\s*\?/i;

const PUNCT = "[\\s,.:;!?\\-–—\"'“”‘’।]";
const LEAD_WORDS = "please|plz|pls|lili|hey|hi|ok|okay|that|this|je|ja|লিলি|যে|যা|এটা|কথাটা|প্লিজ|দয়া\\s+করে";
const TAIL_WORDS = "please|plz|pls|lili|ok|okay|thanks|thank\\s+you|লিলি|প্লিজ|ধন্যবাদ|ঠিক\\s+আছে";
const LEAD = new RegExp(`^(?:${PUNCT}+|(?:${LEAD_WORDS})(?=${PUNCT}|$))+`, "iu");
const TAIL = new RegExp(`(?:${PUNCT}+|(?<=^|${PUNCT})(?:${TAIL_WORDS}))+$`, "iu");

function cleanFact(raw: string) {
  let s = raw.replace(/\s+/g, " ").trim();
  for (let i = 0; i < 3; i++) s = s.replace(LEAD, "").replace(TAIL, "").trim();
  return s;
}

/** Returns the fact the user explicitly asked Lili to remember, or null. */
export function extractMemoryRequest(text: string): string | null {
  const input = (text ?? "").replace(/\s+/g, " ").trim();
  if (!input || input.length > 1000) return null;
  if (RECALL_QUESTION.test(input)) return null;

  for (const trigger of TRIGGERS) {
    const m = trigger.exec(input);
    if (!m || !m[0].trim()) continue;
    const before = input.slice(0, m.index);
    const after = input.slice(m.index + m[0].length);
    // "Remember that X" → X; Bangla verb-final "X মনে রেখো" → X.
    const fact = cleanFact(after).length >= cleanFact(before).length ? cleanFact(after) : cleanFact(before);
    if (fact.replace(/[^\p{L}\p{N}]/gu, "").length < 3) return null;
    return fact;
  }
  return null;
}

export type SensitiveKind = "secret" | "payment" | "identity" | "address" | "health" | "contact";

const SENSITIVE: Array<[SensitiveKind, RegExp]> = [
  ["secret", /\b(?:password|passcode|passwd|pass\s*word|pin(?:\s*(?:code|number))?|otp|one[-\s]?time\s+(?:code|password)|verification\s+code|auth(?:entication)?\s+code|2fa|security\s+code|recovery\s+(?:code|phrase)|seed\s+phrase|private\s+key|api\s+key|secret\s+key|token)\b|পাসওয়ার্ড|পাসওয়ার্ড|পিন\s*(?:কোড|নম্বর)?|ওটিপি|ভেরিফিকেশন\s+কোড|গোপন\s+(?:কোড|নম্বর)/iu],
  ["payment", /\b(?:credit|debit)\s+card|\bcard\s+(?:number|no)\b|\bcvv\b|\bcvc\b|\biban\b|\b(?:bank\s+)?account\s+(?:number|no)\b|\brouting\s+number\b|bkash\s+pin|কার্ড\s+নম্বর|ব্যাংক\s+অ্যাকাউন্ট|অ্যাকাউন্ট\s+নম্বর/iu],
  ["identity", /\b(?:nid|national\s+id|passport\s+(?:number|no)|ssn|social\s+security|driving\s+licen[cs]e\s+(?:number|no)|birth\s+certificate\s+(?:number|no))\b|এনআইডি|জাতীয়\s+পরিচয়পত্র|জাতীয়\s+পরিচয়পত্র|পাসপোর্ট\s+নম্বর|জন্ম\s+নিবন্ধন/iu],
  ["address", /\b(?:my\s+(?:home\s+)?address\s+is|house\s+(?:no|number|#)|road\s+(?:no|number|#)|flat\s+(?:no|number|#)|apartment\s+(?:no|number|#)|holding\s+(?:no|number))\b|আমার\s+(?:বাসার\s+)?ঠিকানা|বাসা\s+(?:নং|নম্বর)|বাড়ি\s+(?:নং|নম্বর)|রোড\s+(?:নং|নম্বর)|ফ্ল্যাট\s+(?:নং|নম্বর)/iu],
  ["health", /\b(?:diagnos(?:is|ed)|hiv|aids|cancer|tumou?r|diabetes|diabetic|depression|anxiety\s+disorder|bipolar|schizophreni\w*|pregnan\w*|miscarriage|std|sti|medication|prescription|therapy|psychiatric|disease|illness|surgery)\b|রোগ|ডায়াবেটিস|ডায়াবেটিস|ক্যান্সার|ক্যানসার|বিষণ্ণতা|ডিপ্রেশন|গর্ভবতী|ওষুধ|প্রেসক্রিপশন|অপারেশন/iu],
];

/** Flags details Lili must never store. Returns the kind, or null when safe. */
export function detectSensitive(text: string): SensitiveKind | null {
  for (const [kind, re] of SENSITIVE) if (re.test(text)) return kind;
  const digits = text.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  // Card-like numbers (12–19 digits, spaces/dashes allowed).
  if (/(?:\d[\s-]?){12,19}/.test(digits)) return "payment";
  // Phone numbers / long codes.
  if (/(?:\+?\d[\s-]?){9,}/.test(digits)) return "contact";
  // Short numeric codes next to "code".
  if (/\b(?:code|কোড)\b\D{0,10}\d{4,8}/iu.test(digits)) return "secret";
  return null;
}

/** Normalized form used to spot duplicates ("I love tea." == "i love  tea"). */
export function normalizeMemory(text: string) {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set(
  "the a an and or is are am was were be to of in on for with my me i you your it this that what how why when who can do does please lili ami amar tumi tomar ki keno kivabe ar ebong je আমি আমার তুমি তোমার কি কী কেন কীভাবে আর এবং যে এটা এই ও না হ্যাঁ একটা দাও বলো".split(
    " ",
  ),
);

export function memoryTokens(text: string) {
  return normalizeMemory(text)
    .split(" ")
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function tokenMatch(a: string, b: string) {
  if (a === b) return true;
  // Loose stem match so "চা"/"চায়ের" or "coffee"/"coffees" connect.
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return s.length >= 3 && l.startsWith(s);
}

export type MemoryLike = { id: string; content: string; updatedAt?: number; createdAt: number };

/**
 * Picks a bounded, prioritized set of memories for one request:
 * relevant ones (word overlap with the user's latest message) first, then the
 * most recent ones, capped by count and total characters.
 */
export function selectRelevantMemories<T extends MemoryLike>(
  memories: T[],
  query: string,
  { maxItems = 8, maxChars = 1500, maxRelevant = 6 } = {},
): T[] {
  const q = memoryTokens(query);
  const recency = (m: T) => m.updatedAt ?? m.createdAt;
  const scored = memories.map((m) => {
    const mt = memoryTokens(m.content);
    const score = q.reduce((n, t) => n + (mt.some((x) => tokenMatch(t, x)) ? 1 : 0), 0);
    return { m, score };
  });
  const relevant = scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || recency(b.m) - recency(a.m))
    .slice(0, maxRelevant)
    .map((s) => s.m);
  const recent = [...memories].sort((a, b) => recency(b) - recency(a));

  const picked: T[] = [];
  let chars = 0;
  for (const m of [...relevant, ...recent]) {
    if (picked.length >= maxItems) break;
    if (picked.includes(m)) continue;
    if (chars + m.content.length > maxChars) continue;
    picked.push(m);
    chars += m.content.length;
  }
  return picked;
}


/** Extract an explicit request to forget one saved fact. */
export function extractForgetRequest(text: string): string | null {
  const input = (text ?? "").replace(/\s+/g, " ").trim();
  if (!input || input.length > 1000) return null;
  const patterns = [
    /^(?:please\s+)?(?:forget|remove|delete)\s+(?:that\s+)?(.+?)\s*[.!?]*$/i,
    /^(?:please\s+)?(?:i want you to\s+)?forget\s+about\s+(.+?)\s*[.!?]*$/i,
    /^(.+?)\s+(?:eta\s+)?(?:bhule\s+jao|bhule\s+ja|vule\s+jao|vule\s+ja)\s*[.!?]*$/i,
    /^(.+?)\s+(?:এটা\s+)?(?:ভুলে\s+যাও|ভুলে\s+যেয়ো|মুছে\s+দাও|বাদ\s+দাও)\s*[.!?]*$/u,
    /^(?:এটা\s+)?(?:ভুলে\s+যাও|মুছে\s+দাও)\s+(.+?)\s*[.!?]*$/u,
  ];
  for (const pattern of patterns) {
    const fact = input.match(pattern)?.[1]?.trim();
    if (fact && fact.replace(/[^\p{L}\p{N}]/gu, "").length >= 3) return fact;
  }
  return null;
}
