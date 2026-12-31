# Tasks: Migrate Cronicle’s reference unit tests

Use the [specification](spec.md), [plan](plan.md), [research](research.md), [data model](data-model.md), [command contract](contracts/test-commands.md) and [validation guide](quickstart.md). Paths in tasks are relative to the repository root.

## Phase 1 — Setup

- [X] T001 [P] Check the existing command routing in `package.json` and `scripts/unit.js` and strict JS inclusion in `tsconfig.json`. Preserve the reference default, native entry path and independent temporary installation per invocation.
- [X] T002 [P] Create `specs/003-migrate-unit-tests/parity.md` from the ordered `lib/test.js` array. List each ordinal, source name and file, planned native file/name, group, state dependencies and space for assertion correspondence. Capture the starting revision and any working-copy differences affecting the four reference files. “Each ordinal 1–82 belongs to one contiguous group. Use the reference function name as the native scenario name. Review each predicate, branch and side-effect check in source order.”

## Phase 2 — Shared prerequisites

- [X] T003 Implement the staged server lifecycle in `test/unit/fixture.js` using the setup and teardown in `lib/test.js` as the reference. Await startup, ordered storage seeding and shutdown, substitute staged host values, disable automatic ticks and clean up partially initialized resources on failure. Reuse runner-independent inputs from `lib/test-fixtures.js` where applicable.
- [X] T004 Create the serial suite entry in `test/unit/index.js` using native hooks and the fixture from T003. Register groups explicitly in reference order and share run-local state. Use native test functions directly without a legacy test-object adapter.

## Phase 3 — US1: Run the next group against the reference (P1)

**Independent test.** From separate fresh installations, `npm test` passes all 82 reference scenarios and `npm run test:node` passes the first three by name in order. The baseline pair in T006 supplies this evidence.

**Porting rule for every group.** Register each named scenario through `test/unit/index.js`, using `node:test`, `node:assert/strict` and async/await. Assert in the owning test after awaiting every required result. Retain intentional loose expressions, for example `assert.ok(data.code == 0, message)`, and preserve strict comparisons, truthiness, presence checks and compound predicates. Reconcile every source assertion and conditional branch with its native counterpart in the parity record.

- [X] T005 [US1] Port 1–3 (build copy, compression and minification) from `lib/test.js` into `test/unit/build.js` and register the group. Await compression and bundling callbacks before inspecting files and evaluating the bundled script.

## Phase 4 — US2: Prove each group detects a wrong result (P1)

**Independent test.** In the ping group, both suites pass normally, both identify the deliberately wrong ping status, and both pass after restoring the original expectation.

**Verification procedure for every verification task below.** Follow [quickstart.md](quickstart.md) in a disposable copy of the current source, including the new native files. Run the full reference and full native prefix with correct expectations. Change only the selected expectation in each copy, run both commands, restore both files byte-for-byte, and run both again. Keep the service stopped in each private test installation. Inspect the runner diagnostics and reject a timeout, setup error or unrelated exception as evidence. Repair incidental failures and repeat the six runs before porting the next group.

Record the source version or diff, expected and altered predicate, commands, phase, runner, exit status, reference count or native names, redacted failure excerpts and verdict in `specs/003-migrate-unit-tests/parity.md`. The [data model](data-model.md) sets the following constraints.

- “Successive ranges cover the inventory exactly once. Native runs include the entire prefix through the group. Select an observable assertion reached through asynchronous work whenever available.”
- “Six runs per group, two at each phase. Record only the diagnostic needed to identify the failed check. Exclude credentials and request bodies from review evidence.”
- “Mark verified only after the restored pair passes and both changed runs demonstrably failed at the target. An incomplete or ambiguous result leaves the group pending.”

- [X] T006 [US2] Verify 1–3 with the six-run procedure targeting `testOptionalMinification` in disposable copies of `lib/test.js` and `test/unit/build.js`. Expect the bundled script to evaluate to 43 instead of 42 after bundling. Record the result before advancing.

- [X] T007 [US2] Port 4–13 (server startup, diagnostics, seeded storage, primary election and cluster checks) from `lib/test.js` into `test/unit/server.js` and register the group. Preserve seeded storage and the transition to primary. Restore temporary server and socket overrides.

- [X] T008 [US2] Verify 4–13 with the six-run procedure targeting `testStorage` in disposable copies of `lib/test.js` and `test/unit/server.js`. Expect the retrieved username to be a different string from admin. Record the result before advancing.

- [X] T009 [US2] Port 14–21 (ping, rejected logins, CLI access, successful login, token endpoints and config) from `lib/test.js` into `test/unit/session.js` and register the group. Capture status, body and expected errors. Retain the successful administrative session for later scenarios.

- [X] T010 [US2] Verify 14–21 with the six-run procedure targeting `testAPIPing` in disposable copies of `lib/test.js` and `test/unit/session.js`. Expect HTTP 201 from the completed ping request. Record the result before advancing.

- [X] T011 [US2] Port 22–30 (plugin, category and server-group create/update/delete) from `lib/test.js` into `test/unit/resources.js` and register the group. Carry each created ID through its update and deletion.

- [X] T012 [US2] Verify 22–30 with the six-run procedure targeting `testAPICreatePlugin` in disposable copies of `lib/test.js` and `test/unit/resources.js`. Expect a different username in the stored record. Record the result before advancing.

- [X] T013 [US2] Port 31–40 (API key lifecycle, attribution and disclosure) from `lib/test.js` into `test/unit/api-keys.js` and register the group. Preserve checks for denied actions, attribution and credential omission.

- [X] T014 [US2] Verify 31–40 with the six-run procedure targeting `testAPICreateAPIKey` in disposable copies of `lib/test.js` and `test/unit/api-keys.js`. Expect a different username in the storage callback. Record the result before advancing.

- [X] T015 [US2] Port 41–52 (event creation, updates, visibility, run privileges and chain restrictions) from `lib/test.js` into `test/unit/events.js` and register the group. Carry the event ID forward and check persisted state after rejected requests.

- [X] T016 [US2] Verify 41–52 with the six-run procedure targeting `testAPICreateEvent` in disposable copies of `lib/test.js` and `test/unit/events.js`. Expect a different stored username. Record the result before advancing.

- [X] T017 [US2] Port 53–59 (job launch, active status, update, completion and logs) from `lib/test.js` into `test/unit/jobs.js` and register the group. Poll for the matching job and preserve its ID and log token across scenarios.

- [X] T018 [US2] Verify 53–59 with the six-run procedure targeting `testWaitJobComplete` in disposable copies of `lib/test.js` and `test/unit/jobs.js`. Invert the final check that the completed job’s PID is dead. Record the result before advancing.

- [X] T019 [US2] Port 60–63 (event history, global history, category isolation and activity) from `lib/test.js` into `test/unit/history.js` and register the group. Await history insertion before checking the job, event and category visibility.

- [X] T020 [US2] Verify 60–63 with the six-run procedure targeting `testAPIGetEventHistory` in disposable copies of `lib/test.js` and `test/unit/history.js`. Expect a different action on the polled history record. Record the result before advancing.

- [X] T021 [US2] Port 64–68 (timing rules, imported chain/queue/storage scenarios and chain enablement) from `lib/test.js` into `test/unit/scheduler-rules.js` and register the group. Port the bodies of `lib/test-chain.js`, `lib/test-queue.js` and `lib/test-storage-probes.js` in positions 65–67, including direct assertions and account-dependent cases.

- [X] T022 [US2] Verify 64–68 with the six-run procedure targeting `testPermanentChainAuthorization` in disposable copies of `lib/test-chain.js` and `test/unit/scheduler-rules.js`. Invert the check that a dequeued launch retains its restriction after awaiting launch. Record the result before advancing.

- [X] T023 [US2] Port 69–74 (scheduled launch, successful webhook, failed launch and webhook result) from `lib/test.js` into `test/unit/scheduled-jobs.js` and register the group. Arm each webhook waiter before the trigger, acknowledge delivery and await both the trigger and matching payload.

- [X] T024 [US2] Verify 69–74 with the six-run procedure targeting `testLaunchJobStripsEventLaunchContext` in disposable copies of `lib/test.js` and `test/unit/scheduled-jobs.js`. Expect two launched jobs where the callback receives one. Record the result before advancing.

- [X] T025 [US2] Port 75–78 (detached launch, queue completion and webhook data) from `lib/test.js` into `test/unit/detached-jobs.js` and register the group. Track the detached ID separately, await queue completion and webhook delivery, and release job resources on failure.

- [X] T026 [US2] Verify 75–78 with the six-run procedure targeting `testRunDetachedEvent` in disposable copies of `lib/test.js` and `test/unit/detached-jobs.js`. Expect two launched jobs where the callback receives one. Record the result before advancing.

- [X] T027 [US2] Port 79–82 (event deletion, scheduler state and logout) from `lib/test.js` into `test/unit/cleanup.js` and register the group. Verify event removal, scheduler state and session deletion before suite shutdown.

- [X] T028 [US2] Verify 79–82 with the six-run procedure targeting `testAPIUserLogout` in disposable copies of `lib/test.js` and `test/unit/cleanup.js`. Invert the final storage check for absence of the deleted session. Record the result before advancing.

## Phase 5 — Switch the default and retire pixl-unit

**Default switch completed.** `npm test` and `npm run test:node` run all 82 native entries. The [command contract](contracts/test-commands.md) documents the current commands.

**Retirement completed.** T013 (scenario 40) and T015 (scenario 51) passed the [six-run verification](parity.md) on both runners before retirement. All 82 scenarios reconciled, `pixl-unit` and `npm run test:reference` were retired, and clean-install validation passed.

- [X] T029 [US3] Reconcile all 82 entries against the four original reference files. Confirm the files match their starting versions, every reference assertion has a native counterpart, and all 12 groups have accepted verification evidence for the completed ports.
- [X] T030 [US3] After T029 passes, remove the reference command, its launcher branch, the pixl-unit development dependency and its lockfile entries. Preserve both native commands, staged isolation, cleanup and failure reporting.
- [X] T031 [US3] At removal, update the contributor guide, command contract and quickstart to describe the two native commands.
- [X] T032 [US3] Run a clean locked install, verify pixl-unit is absent from the installed dependency tree, run both native commands and record their 82-scenario results in the parity record.

## Phase 6 — Final verification

- [X] T033 Run `npm run typecheck` and `npm run build` through the repository scripts in `package.json`, with the build in its own private installation. Record results, mocked outcomes and any unresolved failures in `specs/003-migrate-unit-tests/parity.md`. Confirm the contributor guide and recorded commands agree.

## Status

All tasks (T001–T033) are complete. Typechecking, private distribution build, clean locked install without `pixl-unit`, `npm test`, and `npm run test:node` all passed against the final dependency tree.
