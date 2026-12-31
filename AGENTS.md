<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Set the Cloudflare Worker identity in the root `wrangler.json` and let Nitro generate entry/assets paths; do not force a Nitro preset or output directory, so external host detection and Lovable deployment remain intact.

- Chat threads and settings live in browser localStorage via `src/lib/lili-store.ts` (useSyncExternalStore, server snapshot = defaults) — prototype phase has no backend; messages use the AI SDK `UIMessage` shape so a real model can be wired in without data migration.
- While no AI model is connected, sending a message appends a `notice` message, never an `assistant` message — the product must not pretend AI replies work.
- Voice input uses the browser Web Speech API (`src/hooks/use-speech-input.ts`) — no API key needed client-side.
- Read-aloud uses browser SpeechSynthesis through one global controller (`src/lib/lili-tts.ts`) — guarantees a single voice at a time; replies are spoken sentence-by-sentence and pause is cancel-and-resume-from-sentence because native pause() is unreliable on Android Chrome.
- Long-term memory lives in browser localStorage via `src/lib/Lili.memory.ts` (import from `@/lib/lili-memory`); detection, privacy filter and relevance ranking are pure functions in `src/lib/memory-intent.ts` — no accounts/database exist, so the UI must say "this device only"; the client saves first and sends the real outcome (`memoryEvent`) so Lili never confirms an unsaved memory.
