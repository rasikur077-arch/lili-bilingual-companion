import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearLiliMemories,
  getLiliMemories,
  rememberFromMessage,
  forgetFromMessage,
  resetMemoryCacheForTests,
  saveLiliMemory,
  updateLiliMemory,
} from "@/lib/lili-memory";
import { detectSensitive, extractForgetRequest, extractMemoryRequest, selectRelevantMemories } from "@/lib/memory-intent";
import { buildLiliInstructions, aiSettingsSchema } from "@/lib/lili-prompt";

beforeEach(() => {
  localStorage.clear();
  resetMemoryCacheForTests();
});

describe("explicit remember requests", () => {
  it.each([
    ["Remember that I like tea without sugar", "I like tea without sugar"],
    ["please don't forget my sister's name is Rima.", "my sister's name is Rima"],
    ["Lili, keep in mind that I wake up at 6am", "I wake up at 6am"],
    ["মনে রেখো যে আমি চা পছন্দ করি", "আমি চা পছন্দ করি"],
    ["আমি চা পছন্দ করি, এটা মনে রাখবে", "আমি চা পছন্দ করি"],
    ["ভুলে যেও না আমার প্রিয় রং নীল", "আমার প্রিয় রং নীল"],
    ["mone rekho je ami coffee pochondo kori", "ami coffee pochondo kori"],
    ["ami vegetarian, eta mone rakhbe", "ami vegetarian"],
  ])("extracts the fact from %s", (input, fact) => {
    expect(extractMemoryRequest(input)).toBe(fact);
  });

  it.each(["What's the weather today?", "Do you remember what I said?", "তোমার কি মনে আছে?", "remember", ""])(
    "ignores %s",
    (input) => {
      expect(extractMemoryRequest(input)).toBeNull();
    },
  );
});

describe("privacy filter", () => {
  it.each([
    "my password is hunter2",
    "আমার পাসওয়ার্ড 1234",
    "the OTP is 482913",
    "card number 4111 1111 1111 1111",
    "my NID is 1990123456789",
    "my address is House No 12, Road 5, Dhanmondi",
    "I was diagnosed with diabetes",
    "my phone is 01712345678",
  ])("blocks %s", (text) => {
    expect(detectSensitive(text)).not.toBeNull();
  });

  it("allows ordinary preferences", () => {
    expect(detectSensitive("I like short answers in Bangla")).toBeNull();
  });

  it("never stores a sensitive remember request", () => {
    const out = rememberFromMessage("remember my password is abc123", extractMemoryRequest);
    expect(out?.event.status).toBe("sensitive");
    expect(getLiliMemories()).toHaveLength(0);
  });
});

describe("memory store", () => {
  it("saves once and reports duplicates (case/punctuation-insensitive)", () => {
    expect(saveLiliMemory("I love tea").status).toBe("saved");
    expect(saveLiliMemory("i love tea!").status).toBe("duplicate");
    expect(getLiliMemories()).toHaveLength(1);
  });

  it("rejects empty and too-long memories", () => {
    expect(saveLiliMemory("   ").status).toBe("empty");
    expect(saveLiliMemory("x".repeat(301)).status).toBe("too-long");
  });

  it("keeps rejected long remember requests within the chat API's event limit", () => {
    const out = rememberFromMessage(`Remember that ${"tea ".repeat(150)}`, extractMemoryRequest);
    expect(out?.result.status).toBe("too-long");
    expect(out?.event).toEqual({ status: "failed", fact: "" });
    expect(getLiliMemories()).toHaveLength(0);
  });

  it("reports failure (not success) when the browser storage refuses the write", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceeded");
    });
    const out = rememberFromMessage("remember that I like mangoes", extractMemoryRequest);
    spy.mockRestore();
    expect(out?.event.status).toBe("failed");
    expect(getLiliMemories()).toHaveLength(0);
  });

  it("edits a memory and blocks editing into a duplicate", () => {
    const a = saveLiliMemory("I like tea");
    saveLiliMemory("I like coffee");
    if (!a.ok) throw new Error("save failed");
    expect(updateLiliMemory(a.memory.id, "I like green tea").status).toBe("updated");
    expect(updateLiliMemory(a.memory.id, "I like coffee").status).toBe("duplicate");
    expect(clearLiliMemories()).toBe(true);
    expect(getLiliMemories()).toHaveLength(0);
  });
});

describe("retrieval", () => {
  const mk = (id: string, content: string, t: number) => ({ id, content, createdAt: t, updatedAt: t });

  it("puts relevant memories first and caps the count", () => {
    const list = Array.from({ length: 30 }, (_, i) => mk(`r${i}`, `random fact number ${i}`, 1000 + i));
    list.push(mk("tea", "I like tea without sugar", 1));
    const picked = selectRelevantMemories(list, "can you suggest a tea recipe?");
    expect(picked[0]?.id).toBe("tea");
    expect(picked.length).toBeLessThanOrEqual(8);
  });

  it("falls back to the most recent memories when nothing matches", () => {
    const picked = selectRelevantMemories([mk("old", "alpha", 1), mk("new", "beta", 2)], "hello");
    expect(picked.map((m) => m.id)).toEqual(["new", "old"]);
  });

  it("tells Lili not to claim a save or deletion unless it happened", () => {
    const s = aiSettingsSchema.parse({});
    expect(buildLiliInstructions(s, [], new Date(), { status: "failed", fact: "x" })).toContain("FAILED");
    expect(buildLiliInstructions(s, [], new Date(), { status: "saved", fact: "I like tea" })).toContain("I like tea");
    expect(buildLiliInstructions(s, [], new Date(), { status: "ambiguous", fact: "" })).toContain("Nothing was deleted");
    expect(buildLiliInstructions(s, [], new Date(), { status: "not-found", fact: "" })).toContain("no saved memory matched");
    expect(buildLiliInstructions(s, [], new Date(), { status: "deleted", fact: "I like tea" })).toContain("successfully deleted");
  });
});

describe("explicit forget requests", () => {
  it("extracts English, Banglish and Bangla forget requests", () => {
    expect(extractForgetRequest("Forget my favourite programming language Python.")).toBe("my favourite programming language Python");
    expect(extractForgetRequest("Forget about my favourite programming language Python.")).toBe("my favourite programming language Python");
    expect(extractForgetRequest("amar favourite subject AI vule jao")).toBe("amar favourite subject AI");
    expect(extractForgetRequest("আমার প্রিয় বিষয় AI ভুলে যাও")).toBe("আমার প্রিয় বিষয় AI");
  });

  it("does not treat recall questions as forget requests", () => {
    expect(extractForgetRequest("Do you remember Python?")).toBeNull();
  });

  it("deletes one exact match", () => {
    saveLiliMemory("my favourite programming language Python");
    saveLiliMemory("I enjoy reading science books");
    const out = forgetFromMessage("Forget my favourite programming language Python.", extractForgetRequest);
    expect(out?.result.status).toBe("deleted");
    expect(getLiliMemories().map((m) => m.content)).toEqual(["I enjoy reading science books"]);
  });

  it("does not delete ambiguous matches", () => {
    saveLiliMemory("Python is my favourite language");
    saveLiliMemory("I am learning Python for AI");
    const out = forgetFromMessage("Forget Python", extractForgetRequest);
    expect(out?.result.status).toBe("ambiguous");
    expect(getLiliMemories()).toHaveLength(2);
  });

  it("does not delete a unique memory from a vague one-word request", () => {
    saveLiliMemory("Python is my favourite programming language");
    const out = forgetFromMessage("Forget Python", extractForgetRequest);
    expect(out?.result.status).toBe("not-found");
    expect(getLiliMemories()).toHaveLength(1);
  });

  it("reports failure and keeps the memory when browser storage refuses deletion", () => {
    saveLiliMemory("I like mangoes");
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceeded");
    });
    const out = forgetFromMessage("Forget I like mangoes", extractForgetRequest);
    spy.mockRestore();
    expect(out?.result.status).toBe("failed");
    expect(out?.event).toEqual({ status: "failed", fact: "" });
    expect(getLiliMemories()).toHaveLength(1);
  });

  it("matches a specific phrase even when the saved sentence has extra words", () => {
    saveLiliMemory("My favourite programming language is Python");
    const out = forgetFromMessage("Forget my favourite programming language Python.", extractForgetRequest);
    expect(out?.result.status).toBe("deleted");
    expect(getLiliMemories()).toHaveLength(0);
  });
});
