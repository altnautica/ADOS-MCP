// Live smoke against a real agent flying an ArduPilot SITL. Not part of the
// unit run (vitest.config.ts excludes test/e2e); an external harness starts the
// agent and runs this file with `vitest run --config vitest.e2e.config.ts`,
// naming the node through the environment:
//   ADOS_E2E_AGENT_HOST  the agent's address (a LAN host)
//   ADOS_E2E_AGENT_KEY   its pairing key (X-ADOS-Key)
//   ADOS_E2E_FC_MODE     the flight mode the SITL reports (e.g. ALT_HOLD)
//
// The server is the real stdio entry point, spawned the way an MCP client
// launches it, in agent mode with `--sim` (it refuses to start unless the
// agent reports a simulated flight controller).

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; run this file through the agent end-to-end harness`);
  return value;
}

describe("ADOS-MCP against a live agent on ArduPilot SITL", () => {
  const host = env("ADOS_E2E_AGENT_HOST");
  const key = env("ADOS_E2E_AGENT_KEY");
  const mode = env("ADOS_E2E_FC_MODE");
  const work = mkdtempSync(join(tmpdir(), "ados-mcp-e2e-"));
  const client = new Client({ name: "ados-e2e", version: "0.0.0" });

  /** Call a read tool and parse the JSON document in its first text block. */
  async function read(name: string): Promise<Record<string, unknown>> {
    const result = (await client.callTool({ name, arguments: {} })) as CallToolResult;
    expect(result.isError ?? false).toBe(false);
    const first = result.content[0];
    expect(first?.type).toBe("text");
    return JSON.parse(first?.type === "text" ? first.text : "null") as Record<string, unknown>;
  }

  beforeAll(async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ["--import", "tsx", "src/index.ts", "--target", "agent", host, "--transport", "stdio", "--sim", "--no-mdns"],
      cwd: fileURLToPath(new URL("../..", import.meta.url)),
      env: {
        ...(process.env as Record<string, string>),
        ADOS_MCP_AGENT_KEY: key,
        // Never read this machine's own /etc/ados pairing or /run/ados.
        ADOS_PAIRING_PATH: join(work, "pairing.json"),
        ADOS_RUN_DIR: work,
        ADOS_MCP_AUDIT_PATH: process.env.ADOS_MCP_AUDIT_PATH ?? join(work, "audit.ndjson"),
      },
      stderr: "inherit",
    });
    await client.connect(transport);
  }, 60_000);

  afterAll(async () => {
    await client.close();
    rmSync(work, { recursive: true, force: true });
  });

  it("status.get returns the SITL vehicle", async () => {
    const status = await read("status.get");
    expect(status.fc_connected).toBe(true);
    expect(status.fcFirmware).toBe("ardupilot");
    expect(status.fcSource).toBe("tcp");
    expect(String(status.fc_port)).toMatch(/^tcp:127\.0\.0\.1:\d+$/);
    expect(status.profile).toBe("drone");
    expect(status.mavlinkAlive).toBe(true);
  });

  it("telemetry.snapshot carries the SITL's flight mode, disarmed", async () => {
    const telemetry = await read("telemetry.snapshot");
    expect(telemetry.mode).toBe(mode);
    expect(telemetry.armed).toBe(false);
    expect(telemetry.autopilot).toBe(3); // MAV_AUTOPILOT_ARDUPILOTMEGA
  });
});
