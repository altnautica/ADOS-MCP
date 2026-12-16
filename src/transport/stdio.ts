// The stdio transport: the local one-liner Claude Code and Desktop spawn. The
// principal is resolved once at launch. LOCAL-FIRST: a client that spawns this
// server over stdio is the operator's own process on the operator's own box, so
// for a local target (loopback, RFC1918, an mDNS .local drone, or a node on the
// operator's Tailscale tailnet) local presence is the credential and NO token is
// needed — the drone's own pairing key (X-ADOS-Key) authorizes the data path
// separately.
//
// That presence is presence on the LAPTOP, not on the aircraft, so it resolves
// to the scoped local-presence principal (read / safe_write / admin / secret_read,
// never flight and never destructive), not the on-box principal that the node's
// own Unix socket mints. A client that needs the flight tier passes a
// flight-scoped --token. Only a PUBLIC/routable target needs a launch token at
// all.

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { ServerCore } from "../server.js";
import type { ServerConfig } from "../config.js";
import { logger } from "../util/logger.js";
import { isPrivateOrLocalHost } from "../util/cidr.js";

export async function startStdio(core: ServerCore, config: ServerConfig): Promise<void> {
  // local-fleet is always on-box over stdio: there is no single host to classify,
  // and every per-node call is authorized by that node's own pairing key from the
  // fleet file. agent-mode is on-box for a LAN target; a public host needs a token.
  const localTarget =
    config.mode === "local-fleet" ||
    (config.mode === "agent" && isPrivateOrLocalHost(config.agentHost));
  if (config.launchToken) {
    const principal = await core.authenticateBearer(config.launchToken);
    core.setFixedPrincipal(principal);
    logger.info("stdio principal resolved from launch token", { operator: principal.claims.operatorId });
  } else if (localTarget) {
    core.setFixedPrincipal(core.localPresenceContext());
    logger.info("stdio principal is local-presence (LAN target, no token)", {
      host: config.agentHost,
      note: "flight and destructive scopes are withheld; pass --token for the flight tier",
    });
  } else {
    throw new Error(
      "a bearer token is required for a public/remote target over stdio; pass --token or set ADOS_MCP_TOKEN. " +
        "A drone on your LAN or tailnet (loopback, RFC1918, an mDNS .local host, a 100.64.0.0/10 address, or a .ts.net name) connects with no token — its pairing key authorizes it.",
    );
  }

  const server = core.newServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("stdio transport connected");
}
