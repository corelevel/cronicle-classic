# Research decisions

## Start two independent installations

**Decision.** Run the existing distribution builder with a private temporary working directory. Use its generated dist tree and fixture files as the entire Docker build context. Install locked production dependencies inside a Linux Node 26 image with `CRONICLE_BOOTSTRAP_INSTALL=1 npm ci --omit=dev`. Preserve relative asset symlinks. Derive per-run config at startup and start both daemons in foreground mode.

**Rationale.** The builder reads allowlisted sources and writes relative to its working directory. The private output permits concurrent runs and excludes operator config and storage. Seed only the master with `node bin/storage-cli.js setup` inside the running container so setup records its actual hostname. An unseeded worker can accept the master connection. [Distribution builder](../../scripts/build.js) · [Installation helpers](../../scripts/installation.js) · [Primary and worker setup](../../docs/Setup.md#single-primary-with-workers)

**Alternatives considered.** The browser fixture binds a different loopback port per server. The cluster needs peer-reachable interfaces and one internal port. Shared storage would hide whether the master actually obtained the worker log.

## Observe authenticated worker status

**Decision.** Use Compose DNS with service names equal to lower-case OS hostnames. Enable hostname-based peer communication and disable UDP discovery. Check the worker is absent from the master before registration. Poll for positive worker uptime afterward.

**Rationale.** Registration verifies peer identity and creates a stub. Its uptime defaults to zero until the socket status handler merges worker data. A fresh project and the pre-registration absence check exclude cached status. [Registration and server listing](../../lib/api/admin.js) · [Connection and status projection](../../lib/comm.js) · [Status producer](../../lib/engine.js)

**Alternatives considered.** HTTP ping measures listener readiness. A successful add measures registration. Neither establishes that the master received worker status.

## Correlate job output through the master

**Decision.** Save a shell probe on a manual event, submit it once and poll the returned job ID. Use the authenticated master session for status and archived text. Parse an exact output line with the runtime OS hostname and a random submission UUID.

**Rationale.** The seeded shell plugin can print this evidence without a new plugin. The run API restricts script overrides. Completion and archival are separate operations and the log includes a server-generated hostname header. [Seed data](../../defaults/setup.json) · [Event submission](../../lib/api/event.js) · [Status and log retrieval](../../lib/api/job.js) · [Job logging](../../lib/job.js)

**Alternatives considered.** The event target and a log substring could both match even when the probe fails. Reading a worker file would skip master-side retrieval.

## Own the lifecycle in one runner

**Decision.** Use a Node runner with a unique Compose project per invocation, finite stage deadlines, bounded requests and a single idempotent cleanup path registered before provisioning.

**Rationale.** Each failing stage can report its last observation and collect logs before its resources disappear. Project labels let cleanup verify ownership even after partial startup.

**Alternatives considered.** A chain of npm scripts can skip teardown on error. Fixed project names can tear down another maintainer’s run.
