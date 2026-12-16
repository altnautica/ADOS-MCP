import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveTransport, readFleetFile, readFleetFromEnv } from "../src/config.js";

describe("resolveTransport", () => {
  it("honours an explicit transport", () => {
    expect(resolveTransport("stdio")).toBe("stdio");
    expect(resolveTransport("http")).toBe("http");
    expect(resolveTransport("unix")).toBe("unix");
  });

  it("auto → stdio, so a client that spawns the server can talk to it", () => {
    expect(resolveTransport("auto")).toBe("stdio");
  });
});

describe("readFleetFile", () => {
  const dir = mkdtempSync(join(tmpdir(), "ados-fleet-"));
  const write = (name: string, body: string): string => {
    const p = join(dir, name);
    writeFileSync(p, body);
    return p;
  };

  it("parses valid nodes and carries name + profile", () => {
    const p = write(
      "ok.json",
      JSON.stringify({
        version: 1,
        nodes: [
          { deviceId: "a", name: "Alpha", host: "http://10.0.0.10:8080", apiKey: "ka", profile: "drone" },
          { deviceId: "b", host: "http://10.0.0.11:8080", apiKey: "kb" },
        ],
      }),
    );
    const nodes = readFleetFile(p);
    expect(nodes).toHaveLength(2);
    expect(nodes[0]).toMatchObject({ deviceId: "a", name: "Alpha", apiKey: "ka", profile: "drone" });
    expect(nodes[1]).toMatchObject({ deviceId: "b", host: "http://10.0.0.11:8080" });
  });

  it("skips malformed entries and de-dupes by deviceId", () => {
    const p = write(
      "mixed.json",
      JSON.stringify({
        nodes: [
          { deviceId: "a", host: "http://10.0.0.10:8080", apiKey: "ka" },
          { deviceId: "a", host: "http://dupe:8080", apiKey: "dupe" }, // duplicate id → dropped
          { deviceId: "no-key", host: "http://10.0.0.12:8080" }, // missing apiKey → dropped
          "not-an-object",
        ],
      }),
    );
    const nodes = readFleetFile(p);
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.apiKey).toBe("ka");
  });

  it("throws on a missing file", () => {
    expect(() => readFleetFile(join(dir, "nope.json"))).toThrow(/cannot read/i);
  });

  it("throws when there are no valid nodes (never a silent empty fleet)", () => {
    const p = write("empty.json", JSON.stringify({ nodes: [] }));
    expect(() => readFleetFile(p)).toThrow(/no valid nodes/i);
  });

  it("throws when the nodes array is missing", () => {
    const p = write("bad.json", JSON.stringify({ version: 1 }));
    expect(() => readFleetFile(p)).toThrow(/nodes/i);
  });

  it("cleanup", () => {
    rmSync(dir, { recursive: true, force: true });
    expect(true).toBe(true);
  });
});

describe("readFleetFromEnv (the one-command, no-file hand-off)", () => {
  const b64 = (obj: unknown): string => Buffer.from(JSON.stringify(obj), "utf8").toString("base64");

  it("decodes a base64 fleet with each drone's host + key", () => {
    const nodes = readFleetFromEnv(
      b64({
        version: 1,
        nodes: [
          { deviceId: "a", name: "Alpha", host: "http://10.0.0.10:8080", apiKey: "ka", profile: "drone" },
          { deviceId: "b", host: "http://10.0.0.11:8080", apiKey: "kb" },
        ],
      }),
    );
    expect(nodes).toHaveLength(2);
    expect(nodes[0]).toMatchObject({ deviceId: "a", name: "Alpha", apiKey: "ka" });
    expect(nodes[1]).toMatchObject({ deviceId: "b", apiKey: "kb" });
  });

  it("round-trips the file format (same parser)", () => {
    const doc = { version: 1, nodes: [{ deviceId: "x", host: "http://drone.local:8080", apiKey: "kx" }] };
    expect(readFleetFromEnv(b64(doc))[0]?.deviceId).toBe("x");
  });

  it("throws on non-JSON base64 and on an empty fleet", () => {
    expect(() => readFleetFromEnv(Buffer.from("not json", "utf8").toString("base64"))).toThrow(
      /valid JSON/i,
    );
    expect(() => readFleetFromEnv(b64({ nodes: [] }))).toThrow(/no valid nodes/i);
  });
});
