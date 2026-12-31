# Implementation Plan: Migrate Cronicle’s reference unit tests

**Git branch**: `dev` | **Spec Kit feature**: `003-migrate-unit-tests` | **Date**: 2026-12-30 | [Feature specification](spec.md)

## Summary

Port the ordered reference array in twelve contiguous groups. Keep every reference scenario executable on pixl-unit while the native command grows by one verified group at a time. Each group requires six observed run results, including two failures at the corresponding deliberately changed assertion. Switch the default command only after the final group’s restored runs pass and the assertion inventory reconciles.

## Technical Context

| Area | Design |
| --- | --- |
| Language and platform | CommonJS JavaScript on the project’s Node.js 26+ POSIX test environment. Native files participate in strict TypeScript checking through JSDoc and the existing `test/unit/**/*.js` include. |
| Dependencies | Use `node:test`, `node:assert/strict` and async/await. Keep the existing pixl-unit development dependency until handover. |
| Storage and processes | Fresh staged filesystem storage, localhost server, job subprocesses and queues for each runner invocation. Preserve account-dependent branches in the private queue scenario. |
| Scale and verification | 82 named scenarios, 12 groups, 72 parity runs. Intermediate native runs include all earlier groups. The acceptance measure is detection of the wrong result at the intended assertion. |
| Existing work | The working tree already supplies the native command, staging path and typecheck include. The native entry file still needs implementation. |

## Constitution Check

| Gate | Before research | After design |
| --- | --- | --- |
| Maintenance and interface compatibility | Test migration fits maintenance scope. | Contributor commands follow the explicit transition. Application runtime and public interface changes are outside scope. |
| Scheduling and recovery | Preserve current timing, ordering and queue checks. | One fixture per runner retains real job progression, manual ticks, detached completion and polling. Preserve existing mocked outcomes and identify them in review. |
| Privileges and credentials | Preserve rejection checks, side-effect checks and redaction. | Port every assertion, including direct assertions in imported modules. Record only redacted failure excerpts. |
| Verification | Private unit installations with the service stopped and a separate build installation are required. | Both commands use staged installations. Implementation validation includes typecheck, default tests and build. Distribution publication and browser workflow changes are outside this migration. |

Both design reviews pass. The run results are implementation deliverables.

## Project Structure

| Location | Responsibility |
| --- | --- |
| `lib/test.js`, `lib/test-{chain,queue,storage-probes}.js` | Independent reference. The migration leaves these sources intact through final verification. |
| `test/unit/index.js`, native group and fixture modules under `test/unit/` | Serial suite, ordered test registration, setup, shared run state, teardown and awaited scenario assertions. Keep scenario names identical to the inventory. |
| `lib/test-fixtures.js` | Existing runner-independent input builders for API requests and jobs. |
| `scripts/unit.js`, `scripts/installation.js` | Existing staged launcher and installation helpers. Preserve isolation across both commands. |
| `package.json`, `package-lock.json`, `docs/Development.md` | Command routing, dependency removal and contributor guidance at handover. |
| Feature documents | [Research](research.md), [data model](data-model.md), [command contract](contracts/test-commands.md), [validation guide](quickstart.md). |

## Migration order and verification targets

Ordinals refer to entries in the [reference array](../../lib/test.js), counting each imported scenario once. Use each reference function name as its native test name. The table gives proposed deliberate changes to expectations in disposable copies. Preserve the underlying inputs. Each target observes an asynchronous result.

| Ordinals | Functional group and state | Corresponding expectation to change |
| --- | --- | --- |
| 1–3 | Build copy, compression and minification | In `testOptionalMinification`, expect the bundled script to evaluate to 43 instead of 42 after bundling. |
| 4–13 | Server startup, diagnostics, seeded storage, primary election and cluster checks | In `testStorage`, expect the retrieved username to be a different string from admin. |
| 14–21 | Ping, rejected logins, CLI access, successful login, token endpoints and config | In `testAPIPing`, expect HTTP 201 from the completed ping request. Carry the administrative session forward. |
| 22–30 | Plugin, category and server-group create/update/delete | In `testAPICreatePlugin`, expect a different username in the stored record. |
| 31–40 | API key lifecycle, attribution and disclosure | In `testAPICreateAPIKey`, expect a different username in the storage callback. |
| 41–52 | Event creation, updates, visibility, run privileges and chain restrictions | In `testAPICreateEvent`, expect a different stored username. Retain the event ID for later job runs. |
| 53–59 | Job launch, active status, update, completion and logs | In `testWaitJobComplete`, invert the final check that the completed job’s PID is dead. |
| 60–63 | Event history, global history, category isolation and activity | In `testAPIGetEventHistory`, expect a different action on the polled history record. |
| 64–68 | Timing rules, imported chain/queue/storage scenarios and chain enablement | In `testPermanentChainAuthorization`, invert the check that a dequeued launch retains its restriction after awaiting launch. |
| 69–74 | Scheduled launch, successful webhook, failed launch and webhook result | In `testLaunchJobStripsEventLaunchContext`, expect two launched jobs where the callback receives one. |
| 75–78 | Detached launch, queue completion and webhook data | In `testRunDetachedEvent`, expect two launched jobs where the callback receives one. Ensure teardown can reap the detached fixture on failure. |
| 79–82 | Event deletion, scheduler state and logout | In `testAPIUserLogout`, invert the final storage check for absence of the deleted session. |

For each row, reconcile the source branches and assertions, port the group and run the [six-run procedure](quickstart.md) before proceeding. Preserve each reference condition’s accepted values. A native test that resolves before its last callback has made its observation fails review even if its baseline is green.

## Cutover

Review the 82 ordered names, assertion correspondence and all 12 group records. Keep the reference command available through the last restored pair. Then route both commands to the full native suite, remove the legacy launcher path and pixl-unit manifest and lockfile entries, and update the developer guide. Validate from a clean install through the normal commands. Preserve independent cluster and browser test workflows.
