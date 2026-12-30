import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useHydrated } from "@tanstack/react-router";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ChevronLeft, MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";

import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { AiStatusPill, PageHeader } from "@/components/lili/AppShell";
import { Composer } from "@/components/lili/Composer";
import { LiliAvatar } from "@/components/lili/LiliAvatar";
import { ErrorBubble, MessageBubble, ThinkingBubble } from "@/components/lili/MessageBubble";
import { Button } from "@/components/ui/button";
import {
  markThreadStarted,
  saveThreadMessages,
  toChatUIMessages,
  useSettings,
  useThreads,
  type Thread,
} from "@/lib/lili-store";
import {
  describeMemoryResult,
  getLiliMemories,
  rememberFromMessage,
  forgetFromMessage,
} from "@/lib/lili-memory";
import { extractForgetRequest, extractMemoryRequest, selectRelevantMemories } from "@/lib/memory-intent";
import type { MemoryEvent } from "@/lib/lili-prompt";
import { stopSpeaking, warmUpVoices } from "@/lib/lili-tts";

export const Route = createFileRoute("/chat/$threadId")({
  head: () => ({
    meta: [
      { title: "Conversation — LILI AI" },
      { name: "description", content: "Your conversation with Lili, your personal AI assistant." },
      { property: "og:title", content: "Conversation — LILI AI" },
      {
        property: "og:description",
        content: "Your conversation with Lili, your personal AI assistant.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ChatPage,
});

function ChatPage() {
  const { threadId } = Route.useParams();
  const hydrated = useHydrated();
  const threads = useThreads();
  const thread = threads.find((t) => t.id === threadId);

  if (!hydrated) return <div className="flex-1" />;

  if (!thread) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        <LiliAvatar size="md" />
        <h1 className="text-lg font-semibold">Conversation not found</h1>
        <p className="text-sm text-muted-foreground">
          It may have been deleted, or it was saved on another device.
        </p>
        <Button variant="glow" className="rounded-full" asChild>
          <Link to="/">Start a new chat</Link>
        </Button>
      </div>
    );
  }

  return <ChatWindow key={thread.id} thread={thread} />;
}

function partsText(parts: Array<{ type: string; text?: string }>) {
  return parts
    .filter((p) => p.type === "text")
    .map((p) => p.text ?? "")
    .join("");
}

function ChatWindow({ thread }: { thread: Thread }) {
  const settings = useSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Outcome of a "remember…" request in the message being sent (used once).
  const memoryEventRef = useRef<MemoryEvent | undefined>(undefined);

  const [transport] = useState(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: ({ id, messages, trigger, messageId }) => {
          const s = settingsRef.current;
          const lastUser = [...messages].reverse().find((m) => m.role === "user");
          const query = lastUser ? partsText(lastUser.parts) : "";
          const memoryEvent = memoryEventRef.current;
          memoryEventRef.current = undefined;
          let memories: string[] = [];
          try {
            memories = selectRelevantMemories(getLiliMemories(), query).map((m) => m.content);
          } catch {
            // Optional memory context must never prevent the chat request.
            toast.error("Couldn't load memories. This message will be sent without them.");
          }
          return {
            body: {
              id,
              messages,
              trigger,
              messageId,
              settings: {
                userName: s.userName,
                tone: s.tone,
                replyLanguage: s.replyLanguage,
                replyLength: s.replyLength,
              },
              memories,
              memoryEvent,
            },
          };
        },
      }),
  );

  /** Applies explicit forget requests before sending, with ambiguity protection. */
  const handleForget = useCallback((text: string) => {
    let outcome: ReturnType<typeof forgetFromMessage> = null;
    try {
      outcome = forgetFromMessage(text, extractForgetRequest);
    } catch {
      memoryEventRef.current = { status: "failed", fact: "" };
      toast.error("Could not update memory. Nothing was deleted.");
      return true;
    }
    if (!outcome) return false;
    memoryEventRef.current = outcome.event;
    if (outcome.result.status === "deleted") toast.success("Memory forgotten. (মেমরি মুছে ফেলা হয়েছে)");
    else if (outcome.result.status === "ambiguous") toast("Several memories match. Nothing was deleted. Please be more specific.");
    else if (outcome.result.status === "not-found") toast("No matching memory found. Nothing was deleted.");
    else toast.error("Could not update memory. Nothing was deleted.");
    return true;
  }, []);
  /** Saves explicit "remember…" requests before the message goes to Lili. */
  const handleRemember = useCallback((text: string) => {
    let outcome: ReturnType<typeof rememberFromMessage> = null;
    try {
      outcome = rememberFromMessage(text, extractMemoryRequest);
    } catch {
      memoryEventRef.current = { status: "failed", fact: "" };
      toast.error("Couldn't save this memory. Your message will still be sent.");
      return;
    }
    memoryEventRef.current = outcome?.event;
    if (!outcome) return;
    const msg = describeMemoryResult(outcome.result);
    if (outcome.result.ok) toast.success(msg);
    else if (outcome.result.status === "duplicate") toast(msg);
    else toast.error(msg);
  }, []);

  const { messages, sendMessage, regenerate, status, error, stop, clearError } = useChat({
    id: thread.id,
    messages: toChatUIMessages(thread.messages),
    transport,
  });

  const busy = status === "submitted" || status === "streaming";

  // Read-aloud: load voices early; stop speaking when leaving this conversation.
  useEffect(() => {
    warmUpVoices();
    return () => stopSpeaking();
  }, []);

  // Persist to this thread whenever a turn settles (and right after the user sends).
  useEffect(() => {
    if (status === "streaming") return;
    saveThreadMessages(thread.id, messages);
  }, [messages, status, thread.id]);

  // A thread created from the home screen sends its first message exactly once.
  const kicked = useRef(false);
  // Deferred so a dev-mode remount can't cancel the request mid-flight.
  useEffect(() => {
    if (kicked.current || !thread.pending) return;
    const timer = setTimeout(() => {
      if (kicked.current) return;
      kicked.current = true;
      markThreadStarted(thread.id);
      const firstUser = [...thread.messages].reverse().find((m) => m.role === "user");
      if (firstUser) {
        const firstText = partsText(firstUser.parts);
        if (!handleForget(firstText)) handleRemember(firstText);
      }
      void regenerate();
    }, 0);
    return () => clearTimeout(timer);
  }, [thread.id, thread.pending, regenerate, handleForget, handleRemember]);

  const createdAt = new Map(thread.messages.map((m) => [m.id, m.createdAt]));
  const last = messages.at(-1);
  const lastAssistantEmpty =
    last?.role === "assistant" && partsText(last.parts).trim().length === 0;
  const thinking = status === "submitted" || (status === "streaming" && lastAssistantEmpty);
  const unanswered = !busy && !error && last?.role === "user" && !thread.pending;

  const retry = () => {
    clearError();
    void regenerate();
  };

  return (
    <>
      <PageHeader
        left={
          <Button variant="glass" size="icon" className="rounded-full" asChild>
            <Link to="/history" aria-label="Back to history">
              <ChevronLeft />
            </Link>
          </Button>
        }
        title={
          <span className="flex items-center gap-2">
            <LiliAvatar size="sm" />
            <span className="truncate">{thread.title}</span>
          </span>
        }
        right={
          <Button variant="glass" size="icon" className="rounded-full" asChild>
            <Link to="/" aria-label="New chat">
              <MessageSquarePlus />
            </Link>
          </Button>
        }
      />
      <div className="flex justify-center pb-2">
        <AiStatusPill />
      </div>

      <Conversation className="min-h-0">
        <ConversationContent className="gap-4 px-4 py-4">
          {messages.map((m, i) => {
            if (m.role !== "user" && m.role !== "assistant") return null;
            const text = partsText(m.parts);
            const isStreamingThis = status === "streaming" && i === messages.length - 1;
            if (m.role === "assistant" && !text.trim()) return null;
            return (
              <MessageBubble
                key={m.id}
                id={m.role === "assistant" ? m.id : undefined}
                role={m.role}
                text={text}
                streaming={isStreamingThis}
                time={settings.showTimestamps ? (createdAt.get(m.id) ?? Date.now()) : undefined}
              />
            );
          })}
          {thinking && <ThinkingBubble language={settings.replyLanguage} />}
          {error && <ErrorBubble message={readableError(error)} onRetry={retry} />}
          {unanswered && (
            <ErrorBubble
              message="Lili hasn't replied to this message yet. (এই বার্তার উত্তর এখনো আসেনি।)"
              onRetry={retry}
            />
          )}
        </ConversationContent>
        <ConversationScrollButton className="glass bottom-2 text-foreground" />
      </Conversation>

      <div className="px-3 pb-3">
        <Composer
          busy={busy}
          onStop={() => void stop()}
          onSend={(text) => {
            clearError();
            if (!handleForget(text)) handleRemember(text);
            void sendMessage({ text });
          }}
        />
      </div>
    </>
  );
}

function readableError(error: Error) {
  const msg = error.message?.trim();
  if (!msg || /failed to fetch|networkerror|load failed/i.test(msg)) {
    return "Couldn't reach Lili. Check your internet connection and try again. (ইন্টারনেট সংযোগ পরীক্ষা করুন।)";
  }
  return msg.length > 300 ? `${msg.slice(0, 300)}…` : msg;
}
