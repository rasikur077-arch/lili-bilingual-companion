export type LiliTask = "study" | "writing" | "planning" | "coding" | "general";

const PATTERNS: Record<Exclude<LiliTask, "general">, RegExp[]> = {
  study: [
    /\\b(explain|solve|calculate|homework|question|equation|formula|study|exam|mcq|biology|chemistry|physics|math|mathematics)\\b/i,
    /(ব্যাখ্যা|সমাধান|হিসাব|পড়াশোনা|পরীক্ষা|প্রশ্ন|সূত্র|গণিত|রসায়ন|পদার্থ|জীববিজ্ঞান)/,
  ],
  writing: [
    /\\b(write|rewrite|draft|email|letter|essay|caption|story|paragraph|translate|proofread)\\b/i,
    /(লিখে|লেখা|চিঠি|ইমেইল|রচনা|অনুবাদ|ক্যাপশন|গল্প|শুদ্ধ)/,
  ],
  planning: [
    /\\b(plan|schedule|routine|roadmap|organize|steps|strategy|itinerary)\\b/i,
    /(পরিকল্পনা|রুটিন|সময়সূচি|ধাপ|গুছিয়ে|কৌশল)/,
  ],
  coding: [
    /\\b(code|coding|program|debug|bug|function|typescript|javascript|python|api|github|deploy)\\b/i,
    /(কোড|প্রোগ্রাম|বাগ|ডিবাগ|এপিআই|ডেপ্লয়)/,
  ],
};

export function classifyLiliTask(text: string): LiliTask {
  const clean = text.trim();
  if (!clean) return "general";
  // If multiple intents match, prefer the strongest actionable specialization.
  for (const task of ["coding", "writing", "planning", "study"] as const) {
    if (PATTERNS[task].some((pattern) => pattern.test(clean))) return task;
  }
  return "general";
}

export function taskInstruction(task: LiliTask): string {
  const instructions: Record<LiliTask, string> = {
    study: "Study mode: explain in beginner-friendly steps, define terms briefly, show a worked example when helpful, and end with a compact takeaway. Do not assume the user wants a full solution if they explicitly ask for a hint only.",
    writing: "Writing mode: produce a ready-to-use draft in the requested language and tone; preserve the user's meaning and avoid inventing facts.",
    planning: "Planning mode: create realistic ordered steps, account for constraints and time/cost, and highlight the first concrete action.",
    coding: "Coding mode: inspect requirements, prefer small safe changes, explain exactly where code belongs, and include a verification step. Never claim code was changed or deployed unless a tool confirms it.",
    general: "General mode: answer the exact question clearly, with practical examples only when they improve understanding.",
  };
  return instructions[task];
}
