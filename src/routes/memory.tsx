import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, ChevronLeft, HardDrive, MessageCircle, Pencil, Plus, ShieldCheck, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/lili/AppShell";
import { LiliAvatar } from "@/components/lili/LiliAvatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  MAX_MEMORIES,
  clearLiliMemories,
  deleteLiliMemory,
  describeMemoryResult,
  saveLiliMemory,
  updateLiliMemory,
  useLiliMemories,
  type LiliMemory,
} from "@/lib/lili-memory";
import { MAX_MEMORY_LENGTH } from "@/lib/memory-intent";

export const Route = createFileRoute("/memory")({
  head: () => ({
    meta: [
      { title: "Lili's Memory — LILI AI" },
      { name: "description", content: "See, edit and delete what Lili remembers about you." },
      { property: "og:title", content: "Lili's Memory — LILI AI" },
      { property: "og:description", content: "See, edit and delete what Lili remembers about you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MemoryPage,
});

type Confirm = { kind: "delete"; memory: LiliMemory } | { kind: "clear" } | null;

function MemoryPage() {
  const memories = useLiliMemories();
  const [newContent, setNewContent] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [confirm, setConfirm] = useState<Confirm>(null);

  const sorted = [...memories].sort((a, b) => b.updatedAt - a.updatedAt);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const result = saveLiliMemory(newContent, "manual");
    if (result.ok) {
      toast.success(describeMemoryResult(result));
      setNewContent("");
    } else {
      toast.error(describeMemoryResult(result));
    }
  };

  const saveEdit = (id: string) => {
    const result = updateLiliMemory(id, editText);
    if (result.ok) {
      toast.success(describeMemoryResult(result));
      setEditingId(null);
    } else {
      toast.error(describeMemoryResult(result));
    }
  };

  const runConfirm = () => {
    if (!confirm) return;
    const ok = confirm.kind === "delete" ? deleteLiliMemory(confirm.memory.id) : clearLiliMemories();
    if (ok) toast.success(confirm.kind === "delete" ? "Memory deleted. (মুছে ফেলা হয়েছে)" : "All memories cleared. (সব মুছে ফেলা হয়েছে)");
    else toast.error("Couldn't change storage in this browser. Please try again.");
    setConfirm(null);
  };

  return (
    <div className="flex flex-1 flex-col pb-6">
      <PageHeader
        left={
          <Button variant="glass" size="icon" className="rounded-full" asChild>
            <Link to="/" aria-label="Back to home">
              <ChevronLeft />
            </Link>
          </Button>
        }
        title={
          <span className="flex items-center gap-2">
            <LiliAvatar size="sm" />
            <span>Lili's Memory</span>
          </span>
        }
      />

      <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 py-4">
        <div className="glass flex flex-col gap-3 rounded-2xl p-4">
          <div className="flex items-center gap-2 font-medium text-primary">
            <HardDrive className="size-4" />
            <span>Stored on this device only</span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Memories are saved in this browser, not in an account. They won't appear on other phones or
            browsers, and they are lost if you clear browser data or use private mode.
            <br />
            (এই তথ্যগুলো শুধু এই ফোনের ব্রাউজারে সংরক্ষিত — অন্য ডিভাইসে সিঙ্ক হয় না।)
          </p>
          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <MessageCircle className="mt-0.5 size-3.5 shrink-0 text-accent" />
            <span>
              In chat, say "remember that…" or "মনে রেখো…" and Lili saves it. Lili only saves what you
              explicitly ask for.
            </span>
          </div>
          <div className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-accent" />
            <span>Passwords, codes, card or ID numbers, exact addresses, phone numbers and health details are never saved.</span>
          </div>
        </div>

        <form onSubmit={handleSave} className="flex gap-2">
          <input
            type="text"
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Add something for Lili to remember…"
            aria-label="New memory"
            className="flex-1 rounded-xl border border-border/50 bg-background/50 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
            maxLength={MAX_MEMORY_LENGTH}
          />
          <Button type="submit" variant="glow" size="icon" className="shrink-0 rounded-xl" aria-label="Save memory" disabled={!newContent.trim()}>
            <Plus className="size-4" />
          </Button>
        </form>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Saved memories ({memories.length}/{MAX_MEMORIES})
            </span>
            {memories.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirm({ kind: "clear" })}
                className="text-xs font-medium text-destructive hover:underline"
              >
                Clear all
              </button>
            )}
          </div>

          {sorted.length === 0 ? (
            <div className="glass rounded-2xl p-6 py-10 text-center text-sm text-muted-foreground">
              No memories yet. Add one above, or tell Lili "remember that…" in a chat.
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {sorted.map((m) => (
                <li key={m.id} className="glass flex flex-col gap-2 rounded-xl p-3.5 text-sm">
                  {editingId === m.id ? (
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEdit(m.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        maxLength={MAX_MEMORY_LENGTH}
                        aria-label="Edit memory"
                        className="flex-1 rounded-lg border border-border/50 bg-background/50 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                      <Button size="icon" variant="glow" className="size-8 rounded-lg" onClick={() => saveEdit(m.id)} aria-label="Save changes">
                        <Check className="size-4" />
                      </Button>
                      <Button size="icon" variant="glass" className="size-8 rounded-lg" onClick={() => setEditingId(null)} aria-label="Cancel editing">
                        <X className="size-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <span className="break-words [overflow-wrap:anywhere]">{m.content}</span>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(m.id);
                            setEditText(m.content);
                          }}
                          className="p-1 text-muted-foreground transition-colors hover:text-primary"
                          aria-label="Edit memory"
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirm({ kind: "delete", memory: m })}
                          className="p-1 text-muted-foreground transition-colors hover:text-destructive"
                          aria-label="Delete memory"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  )}
                  <span className="text-[11px] text-muted-foreground">
                    {m.source === "chat" ? "From chat" : "Added manually"} · {new Date(m.updatedAt).toLocaleDateString()} · This device
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.kind === "clear" ? "Clear all memories?" : "Delete this memory?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "delete"
                ? `"${confirm.memory.content}" will be forgotten. This can't be undone.`
                : "Lili will forget everything saved here. This can't be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={runConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {confirm?.kind === "clear" ? "Clear all" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
