# Lili Bilingual Companion

Build a beautiful mobile-first personal AI assistant web app named LILI AI.



Design:



- Premium futuristic interface.

- Dark navy and purple theme.

- Beautiful friendly AI avatar in the center.

- Smooth animations.

- Chat bubbles with rounded corners.

- Clean and modern Android mobile layout.



Features:



1. Chat interface.

2. Text input and send button.

3. Voice input button with microphone icon.

4. AI response area.

5. Chat history.

6. Settings page.

7. Personalization settings.

8. Responsive design for Android phones.



Personality:

Lili is a friendly, intelligent and helpful personal AI assistant. She communicates in natural Bangla and English.



IMPORTANT:

Create a functional frontend prototype first. Do not pretend that AI responses work until a real AI model is connected. Do not expose API keys in frontend code.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://lili-bilingual-companion.lovable.app

## External deployment configuration

The root `wrangler.json` sets only `name` to
`lili-bilingual-companion`, matching the existing Cloudflare Worker. It does not
force a hosting preset, output directory, or change the server entry. Keep
Nitro's generated server bundle: this application needs SSR and `/api/chat`;
it is not a static-only SPA.

For local validation without deploying:

1. Use an isolated checkout and `bun install --frozen-lockfile`.
2. Run `bun run test --maxWorkers=2` and the TypeScript check used by your environment.
3. Run `bun run build` with Lovable sandbox variables unset when reproducing an
   external-host build. Do not copy Lovable environment variables into external hosts.
4. Read `.wrangler/deploy/config.json` to find the generated Wrangler configuration;
   verify its `name`, `main`, and `assets.directory`, and that the referenced files exist.
   Outside Lovable, the current Cloudflare build generates
   `.output/server/wrangler.json`; inside Lovable, output paths are platform-managed.
5. With Wrangler available, a **local-only** package validation can use
   `wrangler deploy --dry-run --config .output/server/wrangler.json`.
   Do not omit `--dry-run` without separate deployment approval.

Netlify's failing preview has no accessible first-error log in this workspace.
Do not assume its preset or publish directory. Before changing Netlify, obtain
the full deploy log and effective base directory, build command, publish directory,
Node/Bun versions, and environment variable **names only**. Do not add a blanket
SPA redirect that intercepts `/api/chat`.

The existing chat handler reads `LOVABLE_API_KEY` on the server. External hosting
needs that secret configured in the host's server-runtime secret settings, never
in source, a `VITE_` variable, or public assets. Missing runtime credentials are
separate from build failures. This configuration change adds no paid service.

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/75196161-0e31-4883-8f0a-311e7bb563ab).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
