# Tasks: Worker dispatch and log retrieval

Implement the [feature specification](spec.md) using the [implementation plan](plan.md), [research](research.md), [data model](data-model.md), [command contract](contracts/cluster-test.md) and [validation guide](quickstart.md). Paths in tasks are relative to the repository root. A parallel marker applies once the task’s prerequisites are complete.

## Phase 1 — Setup

- [X] T001 [P] Add the opt-in `test:cluster` command to `package.json`, invoking `node scripts/cluster.js` with no arguments.
- [X] T002 [P] Create `test/cluster/Dockerfile` for the private build context containing the built distribution and fixture files. Preserve relative asset symlinks, install locked production dependencies under Linux Node 26 with `CRONICLE_BOOTSTRAP_INSTALL=1 npm ci --omit=dev`, and prepare writable runtime directories for the unprivileged daemon user.

## Phase 2 — Shared fixture and cleanup

- [X] T003 [P] Define master and worker in `test/cluster/compose.yaml` using one run-specific image, explicit roles, and service names matching their OS hostnames. “Names differ, one project owns both services and all test volumes”. Give each a separate data volume, use internal port 3012 for both, publish only the master on an ephemeral loopback port, and health-check each local `/api/app/ping` for code 0.
- [X] T004 [P] Write `test/cluster/start.js` to apply the shared per-run secret, enable hostname-based communication, disable discovery, bind the internal listener, and keep storage, queue, PID and logs local to each service. Seed only the master inside its container via `bin/storage-cli.js setup`. Launch both daemons in foreground with log echo and pass the master flag only on the master.
- [X] T005 [P] In `scripts/cluster.js`, allocate and print a unique Compose project name. Register one idempotent finalizer before provisioning for normal exit, exceptions, SIGINT and SIGTERM. Track acquired resources, stop in-flight provisioning before teardown, run project-scoped `down --volumes --remove-orphans`, check labeled containers and volumes, and release the run-owned image and temporary directory. Bound cleanup and propagate its failures.
- [X] T006 Implement provisioning in `scripts/cluster.js`. Reuse the sanitized environment from `scripts/installation.js`, invoke the existing builder with a private working directory, stage only its distribution and the required fixture files, build one image and inject the shared secret at runtime. Start both services, wait for their health checks and discover the master port through Compose.
- [X] T007 Implement monotonic stage deadlines in `scripts/cluster.js` covering preparation (10 min), startup (90 s), registration and status (30 s), job completion (90 s) and log retrieval (30 s). Bound submission, subprocesses, request bodies and sleeps. Poll at one-second intervals and cap HTTP calls at the lesser of 10 seconds and the remaining budget. Check both HTTP and application status and distinguish expected transient states from terminal errors.

## Phase 3 — US1: Verify where a job ran (P1, MVP)

**Independent test.** From a clean checkout, run one command. It must observe fresh worker status and retrieve the exact probe output for the successful job from the master. Each wrong-host, stale-marker and nonzero-exit control must fail independently.

- [X] T008 [US1] Write the pass assertions first in `scripts/cluster.js` using the contract’s log line format. “ID matches submission, completion is explicit, numeric exit code equals zero”. “One probe line matches both expected values together. Header text cannot satisfy the assertion”. Exercise with missing observations before connecting live inputs and confirm incomplete evidence cannot pass.
- [X] T009 [US1] Authenticate to the master in `scripts/cluster.js` through `/api/user/login`, send the session in the `x-session-id` header, verify master identity via `get_servers`, and call `add_server` once. Poll the master for this worker before creating work. “Absent before registration, then present under the expected hostname with master flag 0, disabled false and uptime greater than zero”.
- [X] T010 [US1] Create a manual event in `scripts/cluster.js` with `create_event`, a unique title, category `general`, enabled `shellplug`, literal worker target, no timing, queue, multiplex or retries. Save a shell script that prints one unannotated probe line with the OS hostname and submission UUID. Call `run_event` once by event ID. “One manual submission, one nonempty job ID, target equals the worker hostname”. Treat an ambiguous response as terminal.
- [X] T011 [US1] In `scripts/cluster.js`, poll master `get_job_status` by returned ID, tolerating the initial visibility delay. After confirmed successful completion, fetch master `get_job_log?id=JOB_ID` with the same session, allowing an archive-pending 404. Require HTTP 200 text/plain, decode once, normalize line endings and apply T008 to the entire probe line. Reject missing, conflicting or duplicate lines. Report job ID, marker and stage outcome.
- [ ] T012 [US1] Run `npm run test:cluster` on a clean disposable checkout and exercise the wrong-host, stale-marker and exit-7 controls from `specs/002-test-worker-dispatch/quickstart.md` in disposable copies. Verify the normal pass, expected failure stage for each control and empty project container and volume listings after every run.

## Phase 4 — US2: Diagnose a failed run and retry (P1)

**Independent test.** Prevent worker startup, then separately make a submitted job outlast its deadline. Each failure must identify the stage and available job state, retain both services’ available evidence through teardown, and permit an immediate clean run.

- [ ] T013 [US2] Establish the failure baseline in a disposable copy using the partial-startup and completion-timeout scenarios in `specs/002-test-worker-dispatch/quickstart.md`. Capture exit status and resource listings, and identify any missing evidence before implementing diagnostic collection.
- [X] T014 [US2] In `scripts/cluster.js`, maintain a bounded snapshot of project, stage, worker state, job ID and last job observation. “Distinguish no submission, submission with unknown outcome, no observation yet and last observed state. Omit credentials, headers, raw config and token-bearing responses”.
- [X] T015 [US2] Extend the existing finalizer in `scripts/cluster.js` to emit the snapshot and separately labeled, sanitized Compose daemon log tails before teardown on failure. Include startup output or a collection error for unavailable services, including exited containers. Bound collection independently, continue cleanup if collection fails, preserve the original error and report any teardown error with a nonzero exit.
- [ ] T016 [US2] Repeat T013 using `specs/002-test-worker-dispatch/quickstart.md`; verify no-submission versus last observed job state, both labeled log sources, credential filtering, nonzero exit and zero labeled containers and volumes. Interrupt one run during provisioning to exercise cleanup, then rerun the unmodified command immediately and verify fresh project and marker values.

## Phase 5 — Cross-cutting verification

- [X] T017 Verify the commands in `package.json` with `npm run typecheck`, `npm test` and `npm run build` in a disposable checkout. Use the existing scripts’ separate private installations and keep the unit installation’s daemon stopped. Record these results alongside the live cluster and negative-control results, including any check that could not run.

## Dependencies and parallel execution

Setup (T001–T002) → shared fixture (T003–T007) → worker execution (T008–T012) → failure diagnostics (T013–T016) → repository verification (T017). T006 integrates the three independently authored foundation components. T007 and subsequent runner edits are sequential because they share one file.

- **Setup and fixture.** T001 and T002 can run together. Then T003, T004 and T005 can run together against the agreed names, port and role contract.
- **US1.** After T011, the three T012 negative controls can run concurrently in separate disposable checkout copies. Each has its own mutation, Compose project and cleanup check.
- **US2.** After T015, the partial-startup and completion-timeout checks in T016 can run concurrently in separate copies. Run each recovery check after its own teardown has finished.

## Implementation strategy

Deliver phases 1–3 as the first working slice. The MVP already owns teardown and proves worker execution through the master. Complete phase 4 for failure diagnosis and repeatability, then run phase 5 before closing the milestone. Worker reconnection follows this milestone. Master failover requires a separate shared-storage configuration.

## Implementation verification

- The disposable checkout passed typechecking, the distribution build and all 82 unit tests (1,589 assertions). Docker Compose accepted the fixture configuration.
- The maintainer’s live Compose run passed for project `cronicle-test-0b7035ce-9715-4f57-8b8d-686d07572d42`. The master received worker status and served the archived log for job `jmya5uyjf02` with the worker hostname and marker `8334047c-5d68-4f91-8485-2d6ecf33c687`. The runner verified exit code 0 and found zero project containers and volumes after teardown.
- After the rename, live Compose project `cronicle-classic-test-1130a33e-c0f0-4c68-aa86-b8713d4e6254` passed worker dispatch, archived log retrieval and teardown for job `jmya5z6td02`. T012 still needs the three negative controls under Compose. T013 and T016 still need live failure, interruption, cleanup and retry checks.
- Two real Cronicle Classic daemons using the built distribution, private OS hostnames and separate loopback addresses exercised the job and log APIs. The temporary validation harness supplied the worker registration address and collected local daemon logs. Two fresh runs passed. Wrong-host execution, stale marker, exit code 7 and completion timeout each failed at the expected stage.
- A simulated Docker CLI exercised partial startup and interruption. Both paths reported no submission, redacted a seeded credential field, collected service output before issuing project-scoped teardown, and requested leftover-resource checks.
