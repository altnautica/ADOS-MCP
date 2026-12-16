// Command-line parsing. Uses Node's built-in parseArgs (no dependency). The launch
// shapes are `--target agent <host>` (one drone) and `--target local-fleet
// <fleet.json>` (many drones). Both reach the drones directly, on the LAN or over
// the operator's Tailscale tailnet.

import { parseArgs } from "node:util";

export interface CliArgs {
  target: "agent" | "local-fleet";
  host?: string;
  /** The local-fleet file path (positional after `--target local-fleet`). */
  fleetFile?: string;
  token?: string;
  transport: "auto" | "stdio" | "http" | "unix";
  httpPort?: number;
  httpHost?: string;
  nodeId?: string;
  /** Override the local audit file path. */
  auditPath?: string;
  sim: boolean;
  flightEnforced: boolean;
  mdns: boolean;
  /** local-fleet: browse the LAN and auto-adopt UNPAIRED drones (opt-in). */
  discover: boolean;
  /** HTTP: sit behind a trusted reverse proxy (bind loopback, read forwarded IP). */
  trustProxy?: boolean;
  /** Connect, verify auth/reachability, print the result, and exit (no server). */
  verify: boolean;
  help: boolean;
  version: boolean;
}

const USAGE = `ados-mcp - Model Context Protocol server for the ADOS drone platform

Usage:
  ados-mcp --target agent <host> [options]              Connect to one drone (LAN host or tailnet URL)
  ados-mcp --target local-fleet <fleet.json> [options]  Connect to many drones from a fleet file

Options:
  --target <agent|local-fleet>   Deployment mode (required)
  --fleet-file <path>      The local-fleet file (default: ~/.ados/mcp/fleet.json; local-fleet)
  --token <token>          An agent token for the launch principal (needed for a
                           public host, or for the flight tier)
  --transport <mode>       auto | stdio | http | unix  (default: auto)
  --http-port <port>       Streamable HTTP port in agent-mode (default: 8091)
  --http-host <addr>       HTTP bind address (default: :: , or 127.0.0.1 with --trust-proxy)
  --node-id <id>           This node's device id (agent-mode)
  --audit-path <file>      Local audit file (default: ~/.ados/mcp/audit.ndjson)
  --sim                    Opt in to the SITL safety waiver (the server refuses
                           to start unless the target reports a simulated FC)
  --flight-enforced        The MAVLink proxy enforce flag is confirmed on
  --trust-proxy            HTTP: the listener sits behind a trusted reverse proxy.
                           Binds 127.0.0.1 and reads the client IP from
                           cf-connecting-ip, else the right-most X-Forwarded-For
                           hop. Off by default (binds ::, socket peer only).
  --no-mdns                Disable mDNS advertisement (agent-mode)
  --discover               local-fleet: browse the LAN and auto-adopt UNPAIRED
                           drones (self-claims their key). Off by default.
  --verify                 Connect, check auth + reachability, print the result,
                           and exit 0 (ok) or 1 (not ok). Does not start a server.
  --help                   Show this help
  --version                Show the version

Environment:
  ADOS_MCP_FLEET           The whole local-fleet inline as base64 (host+key per drone)
  ADOS_MCP_DISCOVER        Set to 1 to auto-adopt unpaired LAN drones (local-fleet)
  ADOS_MCP_TOKEN           An agent token (alternative to --token)
  ADOS_MCP_AUDIT_PATH      Local audit file (alternative to --audit-path)
  ADOS_MCP_HTTP_HOST       HTTP bind address (alternative to --http-host)
  ADOS_MCP_LOG_LEVEL       debug | info | warn | error  (default: info)
`;

export function usage(): string {
  return USAGE;
}

export function parseCli(argv: string[]): CliArgs {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      target: { type: "string" },
      "fleet-file": { type: "string" },
      token: { type: "string" },
      transport: { type: "string", default: "auto" },
      "http-port": { type: "string" },
      "http-host": { type: "string" },
      "node-id": { type: "string" },
      "audit-path": { type: "string" },
      sim: { type: "boolean", default: false },
      "flight-enforced": { type: "boolean", default: false },
      "trust-proxy": { type: "boolean", default: false },
      "no-mdns": { type: "boolean", default: false },
      discover: { type: "boolean", default: false },
      verify: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
      version: { type: "boolean", default: false },
    },
  });

  const target = values.target as CliArgs["target"] | undefined;
  const transport = (values.transport as string) ?? "auto";
  const validTransports = ["auto", "stdio", "http", "unix"];
  if (!values.help && !values.version) {
    if (target !== "agent" && target !== "local-fleet") {
      throw new Error("--target must be 'agent' or 'local-fleet'");
    }
    if (!validTransports.includes(transport)) {
      throw new Error(`--transport must be one of ${validTransports.join(", ")}`);
    }
  }

  // agent: host positionally after `agent` (or --host). local-fleet: the fleet
  // file positionally after `local-fleet` (or --fleet-file).
  let host: string | undefined;
  let fleetFile: string | undefined;
  if (target === "agent") {
    host = positionals[0] ?? undefined;
  } else if (target === "local-fleet") {
    fleetFile = (values["fleet-file"] as string | undefined) ?? positionals[0] ?? undefined;
  }

  return {
    target: (target ?? "agent") as CliArgs["target"],
    host,
    fleetFile,
    token: values.token as string | undefined,
    transport: transport as CliArgs["transport"],
    httpPort: values["http-port"] ? Number(values["http-port"]) : undefined,
    httpHost: values["http-host"] as string | undefined,
    nodeId: values["node-id"] as string | undefined,
    auditPath: values["audit-path"] as string | undefined,
    sim: Boolean(values.sim),
    flightEnforced: Boolean(values["flight-enforced"]),
    mdns: !values["no-mdns"],
    discover: Boolean(values.discover),
    trustProxy: Boolean(values["trust-proxy"]),
    verify: Boolean(values.verify),
    help: Boolean(values.help),
    version: Boolean(values.version),
  };
}
