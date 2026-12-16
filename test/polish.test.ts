import { describe, it, expect } from "vitest";
import { registerReadPrompts } from "../src/registry/read-prompts.js";
import { PromptRegistry } from "../src/registry/prompts.js";

describe("prompts catalog", () => {
  it("registers the five plane-agnostic prompts and renders them with args", () => {
    const reg = new PromptRegistry();
    registerReadPrompts(reg);
    expect(reg.all().map((p) => p.name)).toEqual(
      expect.arrayContaining([
        "fleet_health",
        "preflight_brief",
        "postflight_debrief",
        "triage_issue",
        "tune_and_optimize",
      ]),
    );
    const rendered = reg.get("preflight_brief")!.render({ node: "n1" });
    expect(rendered.messages[0]!.role).toBe("user");
    expect(rendered.messages[0]!.content.text).toContain("n1");
    // fleet_health takes no args and still renders
    expect(reg.get("fleet_health")!.render({}).messages.length).toBe(1);
  });
});
