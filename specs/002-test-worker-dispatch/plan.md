# Implementation Plan: Worker dispatch and log retrieval

**Date** 2026-12-30  
**Git branch** `dev`  
**Spec Kit feature** `002-test-worker-dispatch`  
**Input** [Feature specification](spec.md)

## Summary

Implement one opt-in command that exercises two real Cronicle Classic daemons. The master registers a worker, observes its status, dispatches one manual job and serves the archived log. A pass requires the job’s own output to identify the worker and the submission. Capture failure evidence while the environment is still available.

## Technical Context

| Area | Design |
| --- | --- |
| Runtime | POSIX host, Node.js 26+, npm, Docker Engine with Linux containers and Compose. Node built-ins drive the fixture and HTTP requests |
| Distribution | Build the current checkout once per run in a private working directory using the existing builder. Both services use the same test image |
| Network | Unique Compose project network, service names and OS hostnames master and worker, internal HTTP port 3012 on both. Publish only the master to a dynamically allocated loopback port and discover it with Compose |
| Storage | Separate project-scoped filesystem volumes for master and worker data. Keep queue, logs and PID files local to each service. Generate the same per-run secret for both at startup |
| Verification | One worker, one manual event, one submission, one archived log. The [command contract](contracts/cluster-test.md) defines budgets and observable outcomes |
| Scope | The test harness owns fixture configuration. The existing scheduler, plugin and API contracts provide every operation |

## Constitution Check

| Gate | Before research | After design |
| --- | --- | --- |
| Maintenance and compatibility | Test-only feature, opt-in Compose dependency | One new npm command. Existing runtime and test entry points retain their behavior |
| Scheduling and recovery | Active master must assign the job | Seed only the master. Submit once after positive worker uptime. Disable scheduled execution, queueing and retries |
| Privileges and credentials | Exercise authenticated interfaces with disposable credentials | Use the seeded administrator through the master. Isolate the network, pass a session header, sanitize diagnostic output and discard the per-run secret |
| Verification | Exercise the packaged system in private installations | Run typecheck, unit tests and distribution build through existing scripts, then exercise the live cluster and negative controls. Record actual outcomes and any unavailable checks |

Both reviews pass. The plan changes no browser workflow or packaging contract. Any later change to packaging or browser behavior must run the applicable three-engine distribution checks.

## Project Structure

### Documentation

[Research decisions](research.md) · [Data model](data-model.md) · [Command and API contract](contracts/cluster-test.md) · [Validation guide](quickstart.md)

### Proposed files and responsibilities

| Path | Responsibility |
| --- | --- |
| package.json | Add the test:cluster script |
| scripts/cluster.js | Create the isolated build context, own the Compose project, drive the master API, validate evidence and handle cleanup |
| test/cluster/compose.yaml | Define the two services, private storage, network, startup health probes and master loopback port |
| test/cluster/Dockerfile | Install the built distribution and locked production dependencies, prepare writable runtime directories for the unprivileged user |
| test/cluster/start.js | Apply the per-run config, seed storage only on master and launch the selected daemon in foreground with log echo |

### Implementation sequence

1. Allocate a unique project and private working directory. Install failure and signal handlers before creating resources. Use the existing installation helper to strip operator Cronicle Classic environment overrides. Stage the distribution and only the required fixture files in the Docker context.
2. Start the master and worker with distinct writable storage and disabled discovery. Bind both listeners to their container interfaces and enable hostname-based peer communication. Probe both listeners before registration.
3. Follow the [request sequence](contracts/cluster-test.md). Keep the last safe observation per stage. Distinguish application errors from transient missing records. Validate the returned job ID and exact output line.
4. Before teardown, collect bounded, redacted daemon log tails through Compose log echo, including startup output from exited containers. On partial startup identify each unavailable source. Always run project-scoped `down --volumes --remove-orphans`, check for residual labeled containers and volumes, and release the private directory and run-specific image. Handle normal completion, exceptions, SIGINT and SIGTERM through the same cleanup path.
5. Exercise the [validation scenarios](quickstart.md). After the first milestone passes, plan reconnection using an observed offline transition and advancing post-restart uptime before submitting a fresh job. Master failover requires a separate environment with shared storage and two eligible nodes.
