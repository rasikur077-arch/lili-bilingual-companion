import { describe, expect, it } from "vitest";

import { classifyLiliTask, taskInstruction } from "@/lib/ai/lili-task-router";
import { aiSettingsSchema, buildLiliInstructions } from "@/lib/lili-prompt";

describe("Lili task router", () => {
  it("recognizes study requests in English and Bangla", () => {
    expect(classifyLiliTask("Explain photosynthesis")).toBe("study");
    expect(classifyLiliTask("এই অংকটা সমাধান করো")).toBe("study");
  });

  it("recognizes writing, planning and coding intents", () => {
    expect(classifyLiliTask("Write a polite email")).toBe("writing");
    expect(classifyLiliTask("আমার পড়ার রুটিন বানাও")).toBe("planning");
    expect(classifyLiliTask("Help me debug this API")).toBe("coding");
  });

  it("falls back to general for empty or casual messages", () => {
    expect(classifyLiliTask("")).toBe("general");
    expect(classifyLiliTask("Hi Lili")).toBe("general");
  });

  it("provides specialized prompt guidance for each intent", () => {
    expect(taskInstruction("study")).toContain("beginner-friendly steps");
    expect(taskInstruction("writing")).toContain("ready-to-use draft");
    expect(taskInstruction("planning")).toContain("realistic ordered steps");
    expect(taskInstruction("coding")).toContain("verification step");
  });

  it("includes the detected task specialization in the system prompt", () => {
    const instructions = buildLiliInstructions(aiSettingsSchema.parse({}), [], new Date("2026-11-30T00:00:00Z"), "Explain pH");
    expect(instructions).toContain("Task router (study)");
    expect(instructions).toContain("worked example");
  });
});
