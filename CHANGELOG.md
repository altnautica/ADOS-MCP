# Changelog

All notable changes to ADOS MCP are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/) and the project uses semantic
versioning.

## [Unreleased]

## [0.4.0] - 2026-11-30

### Added

- `vision.detections` (read): the latest detection batch per camera from the
  agent's `/api/vision/detections/latest`. Drone-direct only.
- `nav.status` (read): the agent's navigation, follow, lidar and live-map
  state from `/api/v1/nav/status`. Drone-direct only.
- `vision.designate` (flight): locks a camera's tracker onto a box through
  `/api/vision/designate`. An active follow retargets to it, so it carries the
  flight scope and the confirm/sim gate. Drone-direct only.
- `follow.beacon.read`, `vision.depth.read` and `vision.subject.read` are
  read-safe: a read-only token reaches the follow beacon, depth and subject
  reads.
- `sensor.stream.read` is read-safe: a read-only subscription to the sensor
  bus (IMU, GNSS bytes, triggers, clock) that writes nothing.
- An end-to-end smoke test against a live agent and SITL, run apart from the
  unit tests.

### Changed

- LAN calls take their paths from the agent's generated route table and
  validate the full status against the agent's generated schema. CI checks
  the generated files against the agent's latest release.
- `flight.motion` and the shared-memory voxel map seam require the flight
  scope.
- Capability ids the agent no longer has are dropped from the read-safe list,
  and the flight tool class has one spelling.
- Links point at the renamed Mission Control repository,
  `altnautica/ADOSMissionControlGCS`.

## [0.3.0] - 2026-10-22

### Added

- A container image, `ghcr.io/altnautica/ados-mcp`, for linux/amd64 and
  linux/arm64. An MCP client launches it with `docker run -i --rm`, so Node,
  git and pnpm are not needed. Tags: `X.Y.Z`, `X.Y` and `latest` from a
  release tag, `edge` from `main`.
- `compose.yaml` with the HTTP service (`mcp`) and contributor services
  (`check`, `dev`), plus a devcontainer.
- `--http-host` / `ADOS_MCP_HTTP_HOST` sets the HTTP bind address. An explicit
  value wins over the `--trust-proxy` loopback default, so a container behind
  a reverse proxy can bind `0.0.0.0`.

### Fixed

- A stdio server now exits when its client closes stdin. Before, an open
  connection to the target could keep it running after the client was gone.
- The Dockerfile's service image could never serve HTTP or pass its health
  check: with no TTY the auto transport picked stdio.

## [0.2.0] - 2026-10-11

### Added

- Local-fleet mode for many LAN drones with no cloud. The whole fleet can be
  given inline through `ADOS_MCP_FLEET`, with no config file.
- `--discover` (opt-in) browses the LAN and adopts unpaired drones.
- A best-effort local live activity feed that records a `started` marker and
  a `done` entry per call, separate from the durable audit log.

### Changed

- `--sim` is now an opt-in that is checked against the target: the server
  refuses to start unless the target reports a simulated flight controller.
- A stdio client on the operator's machine gets a local-presence principal
  that holds every scope except `flight` and `destructive` and requires an
  operator-present signal. Flight calls need a flight-scoped `--token`.

### Security

- A plugin tool's scope floor now comes from the agent capability catalog:
  every non-read flight-control capability (including `msp.write`,
  `estimator.pose.inject` and `vision.track.designate`) floors at `flight`,
  and every `hardware.*` capability floors at `admin`. A capability that is
  neither in the catalog floor nor on the read/safe-write allowlist is treated
  as `admin`.
- `vision.designate` is a `flight` tool that affects flight and maps to the
  `vision.track.designate` capability, because retargeting the tracker steers
  an active follow.
- New `--trust-proxy` flag. Forwarded client-IP headers are read only when it
  is set; the HTTP listener then binds `127.0.0.1` and takes the client from
  `cf-connecting-ip`, else the right-most `X-Forwarded-For` hop. Without it the
  listener binds `::` and uses the socket peer. Fleet mode no longer implies
  proxy trust.
- Plugin ids, parameter names and service unit names are pattern-checked, and
  agent route path segments containing `..` or `/` are refused with
  `invalid_arguments`.
- Calls over the node's own Unix socket skip only the scope check. They still
  pass the safety gate: admin calls need `confirm: true` and flight calls need
  an operator-present signal or a signed confirm.
