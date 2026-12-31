import { useSyncExternalStore } from "react";

import { MAX_MEMORY_LENGTH, detectSensitive, memoryTokens, normalizeMemory, type SensitiveKind } from "./memory-intent";

/**
 * Lili's long-term memory. Stored in this browser's localStorage only: the app
 * has no accounts or database, so memories do not sync across devices and are
 * lost if browser data is cleared.
 */

export type LiliMemory = {
  id: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  source: "chat" | "manual";
};

export const MEMORY_STORAGE = "local" as const;
export const MAX_MEMORIES = 100;
const STORAGE_KEY = "lili.memories.v1";

export type MemoryResult =
  | { ok: true; status: "saved" | "updated"; memory: LiliMemory }
  | { ok: false; status: "duplicate"; memory: LiliMemory }
  | { ok: false; status: "empty" | "too-long" | "full" | "storage-error" | "not-found" }
  | { ok: false; status: "sensitive"; kind: SensitiveKind };

const EMPTY: LiliMemory[] = [];
let cache: LiliMemory[] | null = null;
const listeners = new Set<() => void>();

function sanitize(raw: unknown): LiliMemory[] {
  if (!Array.isArray(raw)) return EMPTY;
  const out: LiliMemory[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as { id?: unknown; content?: unknown; createdAt?: unknown; updatedAt?: unknown; source?: unknown };
    if (typeof o.content !== "string" || !o.content.trim()) continue;
    const createdAt = typeof o.createdAt === "number" ? o.createdAt : Date.now();
    out.push({
      id: typeof o.id === "string" ? o.id : newMemoryId(),
      content: o.content.trim().slice(0, 500),
      createdAt,
      updatedAt: typeof o.updatedAt === "number" ? o.updatedAt : createdAt,
      source: o.source === "chat" ? "chat" : "manual",
    });
  }
  return out;
}

function newMemoryId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `mem_${Math.random().toString(36).slice(2, 14)}`;
}

export function getLiliMemories(): LiliMemory[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const data = window.localStorage.getItem(STORAGE_KEY);
    cache = data ? sanitize(JSON.parse(data)) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

/** Writes and only reports success when the browser actually stored it. */
function persist(next: LiliMemory[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  cache = next;
  listeners.forEach((l) => l());
  return true;
}

function validate(content: string, ignoreId?: string): MemoryResult | string {
  const clean = (content ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return { ok: false, status: "empty" };
  if (clean.length > MAX_MEMORY_LENGTH) return { ok: false, status: "too-long" };
  const kind = detectSensitive(clean);
  if (kind) return { ok: false, status: "sensitive", kind };
  const norm = normalizeMemory(clean);
  const dup = getLiliMemories().find((m) => m.id !== ignoreId && normalizeMemory(m.content) === norm);
  if (dup) return { ok: false, status: "duplicate", memory: dup };
  return clean;
}

export function saveLiliMemory(content: string, source: LiliMemory["source"] = "manual"): MemoryResult {
  const checked = validate(content);
  if (typeof checked !== "string") return checked;
  const memories = getLiliMemories();
  if (memories.length >= MAX_MEMORIES) return { ok: false, status: "full" };
  const now = Date.now();
  const memory: LiliMemory = { id: newMemoryId(), content: checked, createdAt: now, updatedAt: now, source };
  return persist([...memories, memory]) ? { ok: true, status: "saved", memory } : { ok: false, status: "storage-error" };
}

export function updateLiliMemory(id: string, content: string): MemoryResult {
  const current = getLiliMemories().find((m) => m.id === id);
  if (!current) return { ok: false, status: "not-found" };
  const checked = validate(content, id);
  if (typeof checked !== "string") return checked;
  const memory = { ...current, content: checked, updatedAt: Date.now() };
  return persist(getLiliMemories().map((m) => (m.id === id ? memory : m)))
    ? { ok: true, status: "updated", memory }
    : { ok: false, status: "storage-error" };
}

export function deleteLiliMemory(id: string): boolean {
  return persist(getLiliMemories().filter((m) => m.id !== id));
}

export function clearLiliMemories(): boolean {
  return persist(EMPTY);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      cache = null;
      listeners.forEach((l) => l());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLiliMemories() {
  return useSyncExternalStore(subscribe, getLiliMemories, () => EMPTY);
}

/** Test helper: forget the in-memory cache so the next read hits storage. */
export function resetMemoryCacheForTests() {
  cache = null;
}

const SENSITIVE_LABEL: Record<SensitiveKind, string> = {
  secret: "passwords or codes",
  payment: "payment details",
  identity: "ID numbers",
  address: "exact addresses",
  health: "health details",
  contact: "phone numbers or long numbers",
};

/** Short bilingual explanation of a save result, for toasts and forms. */
export function describeMemoryResult(r: MemoryResult): string {
  switch (r.status) {
    case "saved":
      return "Saved to Lili's memory on this device. (মনে রাখা হলো)";
    case "updated":
      return "Memory updated. (আপডেট হয়েছে)";
    case "duplicate":
      return "Lili already remembers this. (এটা আগে থেকেই মনে আছে)";
    case "empty":
      return "Nothing to save. (কিছু লেখা নেই)";
    case "too-long":
      return `Too long — keep it under ${MAX_MEMORY_LENGTH} characters. (আরও ছোট করে লিখুন)`;
    case "full":
      return `Memory is full (${MAX_MEMORIES} items). Delete some first. (মেমরি পূর্ণ)`;
    case "storage-error":
      return "Couldn't save — this browser blocked storage. Nothing was saved. (সংরক্ষণ করা যায়নি)";
    case "not-found":
      return "That memory no longer exists. (পাওয়া যায়নি)";
    case "sensitive":
      return `Not saved: Lili never stores ${SENSITIVE_LABEL[r.kind]}. (সংবেদনশীল তথ্য সংরক্ষণ করা হয় না)`;
  }
}

/**
 * Handles an explicit "remember…" request inside a chat message: saves the
 * fact (unless sensitive/duplicate) and reports the real outcome so Lili only
 * confirms what was actually persisted. Returns null for ordinary messages.
 */
export function rememberFromMessage(
  text: string,
  extract: (t: string) => string | null,
): { event: { status: "saved" | "duplicate" | "sensitive" | "failed"; fact: string }; result: MemoryResult } | null {
  const fact = extract(text);
  if (!fact) return null;
  const result = saveLiliMemory(fact, "chat");
  const status =
    result.status === "saved"
      ? "saved"
      : result.status === "duplicate"
        ? "duplicate"
        : result.status === "sensitive"
          ? "sensitive"
          : "failed";
  // Rejected facts need not be sent again, and may exceed the API's limit.
  // Keep the original chat message intact while reporting the real save result.
  return { event: { status, fact: status === "saved" || status === "duplicate" ? fact : "" }, result };
}


export type ForgetResult = { status: "deleted" | "ambiguous" | "not-found" | "failed"; count?: number };

/** Delete only when the request identifies exactly one saved memory. */
export function forgetLiliMemory(query: string): ForgetResult {
  const needle = normalizeMemory(query);
  if (!needle) return { status: "not-found" };
  const memories = getLiliMemories();
  const exact = memories.filter((m) => normalizeMemory(m.content) === needle);
  // A one-word request such as "forget Python" is too broad to safely delete
  // a unique memory. For non-exact matches, require every meaningful query
  // token to occur in the saved memory; never delete on a loose substring.
  const queryTokens = memoryTokens(query);
  const matches = exact.length ? exact : memories.filter((m) => {
    const savedTokens = new Set(memoryTokens(m.content));
    return queryTokens.every((token) => savedTokens.has(token));
  });
  if (matches.length === 0) return { status: "not-found" };
  if (matches.length > 1) return { status: "ambiguous", count: matches.length };
  // A vague one-word request can identify ambiguity, but must not delete a
  // single memory unless the request exactly matches the complete saved fact.
  if (exact.length === 0 && queryTokens.length < 2) return { status: "not-found" };
  return deleteLiliMemory(matches[0]!.id) ? { status: "deleted" } : { status: "failed" };
}

export function forgetFromMessage(
  text: string,
  extract: (t: string) => string | null,
): { event: { status: "deleted" | "ambiguous" | "not-found" | "failed"; fact: string }; result: ForgetResult } | null {
  const query = extract(text);
  if (!query) return null;
  const result = forgetLiliMemory(query);
  return { event: { status: result.status, fact: result.status === "deleted" ? query : "" }, result };
}
