# Lili AI brain setup (Bangla)

Lili's chat UI is not an AI model by itself. The server route `/api/chat` needs an OpenAI-compatible chat-completion provider.

## Environment variables (server only)

Set these in the deployment platform's server/runtime environment—not in frontend code, not in a committed `.env` file, and never expose them as `VITE_*` variables.

- `LILI_AI_BASE_URL`: provider's OpenAI-compatible API base URL
- `LILI_AI_MODEL`: exact model identifier supported by the provider
- `LILI_AI_API_KEY`: provider API key (omit only for a local server configured to accept no key)

The app's server route uses `LILI_AI_BASE_URL`, `LILI_AI_MODEL`, and `LILI_AI_API_KEY`. No paid provider is enabled automatically. If no provider is configured, the chat endpoint deliberately returns a clear zero-cost-mode message.

## Provider choices

### Hosted provider with a free quota
Choose an OpenAI-compatible provider that currently offers a free tier, create an API key, and check its current limits and terms. Free quotas can change or require billing verification. Put the provider's compatible base URL, model ID, and key into the server environment settings. Never paste the key into chat, GitHub files, or client-side settings.

### Local model server (no provider API charge)
A local OpenAI-compatible server (for example, Ollama) can be configured with a local base URL and model. This only works when the app's backend can reach that local server. On a hosted deployment, `localhost` means the deployment server, not the user's laptop or phone; therefore a local model on a user's device will not automatically work with the hosted app.

## Suggested next milestones

1. Configure a provider in the server environment.
2. Test Bangla, Banglish, English, multi-turn follow-ups, and memory relevance.
3. Confirm server logs never expose API keys or full private messages.
4. Validate deployment and production build.
5. Later explore browser-side local inference (WebGPU), which is a separate feature and may be too demanding on low-RAM devices.

## Security reminder

Do not commit secrets. If a key is accidentally exposed, revoke it immediately and create a replacement.
