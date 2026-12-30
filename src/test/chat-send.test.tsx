import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { Route } from "@/routes/chat.$threadId";
import { clearAllThreads, createThreadWithMessage, markThreadStarted } from "@/lib/lili-store";
import * as memory from "@/lib/lili-memory";
import { memoryEventSchema } from "@/lib/lili-prompt";

const state = vi.hoisted(() => ({ threadId: "" }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useParams: () => ({ threadId: state.threadId }) }),
  useHydrated: () => true,
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
vi.mock("@/components/ai-elements/conversation", () => ({
  Conversation: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ConversationContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ConversationScrollButton: () => null,
}));
vi.mock("@/components/lili/LiliAvatar", () => ({ LiliAvatar: () => null }));
vi.mock("@/components/lili/AppShell", () => ({
  AiStatusPill: () => null,
  PageHeader: () => null,
}));
vi.mock("@/components/lili/MessageBubble", () => ({
  MessageBubble: ({ text }: { text: string }) => <p>{text}</p>,
  ThinkingBubble: () => <p>Thinking</p>,
  ErrorBubble: ({ message }: { message: string }) => <p>{message}</p>,
}));

type Payload = { messages: Array<{ parts: Array<{ text?: string }> }>; memories: string[]; memoryEvent?: unknown };
let payloads: Payload[];
beforeEach(() => {
  localStorage.clear();
  clearAllThreads();
  memory.resetMemoryCacheForTests();
  state.threadId = createThreadWithMessage("Earlier question");
  markThreadStarted(state.threadId);
  payloads = [];
  // Exercise the real Composer, route send handlers, useChat and transport.
  // Only the remote response is a fixture, not an app/demo reply.
  vi.stubGlobal("fetch", vi.fn(async (_url: unknown, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Payload;
    if (body.memoryEvent) memoryEventSchema.parse(body.memoryEvent);
    payloads.push(body);
    const chunks = [
      { type: "start", messageId: "test-reply" },
      { type: "text-start", id: "text" },
      { type: "text-delta", id: "text", delta: "Test transport reply" },
      { type: "text-end", id: "text" },
      { type: "finish" },
    ];
    return new Response(chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n", {
      headers: { "Content-Type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
    });
  }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function send(text: string, enter = false) {
  const Page = Route.options.component;
  if (!Page) throw new Error("Missing chat page");
  render(<Page />);
  const field = screen.getByRole("textbox", { name: "Message Lili" });
  fireEvent.change(field, { target: { value: text } });
  if (enter) fireEvent.keyDown(field, { key: "Enter" });
  else fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  await screen.findByText("Test transport reply");
  await waitFor(() => expect(field).toHaveValue(""));
  expect(payloads).toHaveLength(1);
  expect(payloads[0]?.messages.at(-1)?.parts).toEqual([{ type: "text", text }]);
}

describe("chat sending with memory", () => {
  it("sends a normal message by button without saving a memory", async () => {
    await send("Hello Lili");
    expect(payloads[0]?.memoryEvent).toBeUndefined();
    expect(memory.getLiliMemories()).toHaveLength(0);
  });
  it("sends an explicit memory request by Enter after persisting the fact", async () => {
    await send("Remember that I like tea without sugar", true);
    expect(memory.getLiliMemories()[0]?.content).toBe("I like tea without sugar");
    expect(payloads[0]?.memories).toContain("I like tea without sugar");
    expect(payloads[0]?.memoryEvent).toEqual({ status: "saved", fact: "I like tea without sugar" });
  });
  it("still sends when a memory is too long for storage and the old API payload", async () => {
    await send(`Remember that ${"tea ".repeat(150).trim()}`);
    expect(payloads[0]?.memoryEvent).toEqual({ status: "failed", fact: "" });
    expect(memory.getLiliMemories()).toHaveLength(0);
  });
  it("still sends when optional memory retrieval throws", async () => {
    vi.spyOn(memory, "getLiliMemories").mockImplementation(() => { throw new Error("Unavailable memory"); });
    await send("Hello again");
    expect(payloads[0]?.memories).toEqual([]);
  });
  it("still sends and reports failure when explicit saving throws", async () => {
    vi.spyOn(memory, "rememberFromMessage").mockImplementation(() => { throw new Error("Unavailable memory"); });
    await send("Remember that I enjoy tea");
    expect(payloads[0]?.memoryEvent).toEqual({ status: "failed", fact: "" });
  });
});
