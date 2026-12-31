import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// Inspect our configuration without starting Vite or loading its plugins.
vi.mock("@lovable.dev/vite-tanstack-config", () => ({
  defineConfig: (options: unknown) => options,
}));

import config from "../../vite.config";

const wrangler = JSON.parse(readFileSync("wrangler.json", "utf8"));

describe("deployment configuration", () => {
  it("matches the existing Cloudflare Worker identity", () => {
    expect(wrangler).toEqual({ name: "lili-bilingual-companion" });
  });

  it("preserves the SSR server entry and host-selected output", () => {
    expect(config).toMatchObject({ tanstackStart: { server: { entry: "server" } } });
    expect(config).not.toHaveProperty("nitro.preset");
    expect(config).not.toHaveProperty("nitro.output");
    expect(wrangler).not.toHaveProperty("main");
    expect(wrangler).not.toHaveProperty("assets");
  });
});
