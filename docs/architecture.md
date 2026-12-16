# Architecture

ADOS MCP is a thin Model Context Protocol server over interfaces that already
exist on an ADOS drone or ground station. It reimplements no flight, telemetry,
or administration logic; it calls the platform's own surfaces and presents them
through MCP.

## One core, two modes

A single TypeScript core runs in one of two modes, chosen at launch with
`--target`. The operator runs the server on their own machine in both. Both are
local-first: the server reaches the drones directly, on the LAN or over the
operator's Tailscale tailnet, with no cloud and no login.

- **agent-mode** (`--target agent <host>`) is the direct pathway, and the
  default. It reaches one drone — its HTTP control surface, its local state and
  MAVLink sockets, its MAVLink WebSocket — authorized by the drone's own pairing
  key. The host is a LAN name or address (`drone.local`, `192.168.1.50`, which
  mean `http://<host>:8080`) or the node's tailnet HTTPS address
  (`https://drone-1.example-tailnet.ts.net`), which is used as given.
- **local-fleet mode** (`--target local-fleet <fleet.json>`) reaches many drones.
  It reads an operator-exported fleet file (each drone's host + its own pairing
  key) and composes one direct adapter per drone, so a single server drives a
  whole fleet, LAN and tailnet nodes alike.

Both modes expose the identical tool, resource, and prompt catalog. What differs
is the adapter behind a `PlatformPlane` interface: a direct adapter for
agent-mode, a composed multi-node direct adapter for local-fleet. A tool is
written once against the interface and runs on either.

Targets on the operator's tailnet (`100.64.0.0/10`, `fd7a:115c:a1e0::/48`, and
`.ts.net` names) count as local, exactly like loopback, RFC 1918, link-local and
mDNS `.local` targets.

Because the server runs on the operator's machine, its durable audit store is a
local newline-delimited JSON file the operator owns, alongside the always-on
stderr sink.

## Transports

- **Streamable HTTP** at `POST /mcp` (a single endpoint, upgraded to an SSE
  stream when a response needs to stream), the primary networked transport.
- **stdio**, the local one-liner an AI client spawns.
- A **Unix socket** on-box in agent and local-fleet modes, where local presence
  is the credential.

A `GET /healthz` probe reports readiness for load balancers.

## Deployment

The server ships as one container image, `ghcr.io/altnautica/ados-mcp`, with
`node dist/index.js` as its entrypoint. Every mode and transport runs from it.

- **Transport choice.** With no `--transport`, the server speaks stdio. That is
  right for a client that spawns `docker run -i --rm IMAGE ...`, and wrong for a
  detached container or a Compose service. A long-lived service must pass
  `--transport http`; `compose.yaml` does.
- **Client lifetime.** Over stdio the server shuts down when stdin closes, so a
  client-spawned container exits with its client.
- **Data mount.** Audit, activity, owner id and the fleet file live in
  `~/.ados/mcp`, which is `/home/node/.ados/mcp` in the image. Bind-mount the
  host folder there so the audit trail persists and Mission Control's live
  activity view can read it.
- **Bind address.** HTTP binds `::` by default and `127.0.0.1` with
  `--trust-proxy`. An explicit `--http-host` (or `ADOS_MCP_HTTP_HOST`) always
  wins, so a container behind a reverse proxy binds `0.0.0.0` and still trusts
  forwarded headers.

## The gate

Every tool call passes one chokepoint, in order: token verify, scope check,
route-to-capability, a class-specific safety gate (a confirmation for admin
actions, a typed phrase for destructive ones, an operator-present signal for
flight), a per-token rate limit, and an audit record. Reading is open within a
token's scope; writing is gated; flight and destructive actions are off unless
the operator granted the scope and confirms at call time. Tool annotations
(`readOnlyHint`, `destructiveHint`) are advertised honestly but are hints, never
the enforcement point. The server enforces.

## Credentials

A connection that carries a token uses a self-contained, scoped, revocable HMAC
token whose signing key derives at request time from the node's pairing key. The
repository holds no secret material and the token verifies offline.

Two principals carry no token at all, and neither is trusted past the safety gate:

- **local presence over stdio** — an MCP client on the operator's own machine
  pointed at a LAN or tailnet drone. It holds every scope except `flight` and
  `destructive`, because presence on the laptop is not presence on the aircraft;
  the flight tier needs a flight-scoped `--token`.
- **the on-box Unix socket** — a caller on the node itself. Presence on that
  socket waives the scope check only; the confirmation, typed phrase and
  operator-present checks still apply.

## Audit

Every call, allowed or denied, produces one redacted event in the platform's
durable logging store, so an operator can review exactly what an AI client did.
