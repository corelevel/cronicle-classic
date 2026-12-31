# Native suite parity

All 82 reference scenarios are now ported to `node:test`, reconciled against the original reference files at revision `17ea95acd2576d48beae61ebaf7ea2711850c9fe`, and verified across all 12 groups. `pixl-unit` and `npm run test:reference` have been retired; both `npm test` and `npm run test:node` run the full 82-scenario native suite. Earlier tables use the command names in effect when those runs were recorded.

Reference revision `17ea95acd2576d48beae61ebaf7ea2711850c9fe`. All four reference files matched this revision byte for byte through final reconciliation. Every native scenario uses the exact reference function name in exact reference order.

| Ordinal | Scenario | Source | Native module | Group and shared state | Assertion review |
| --- | --- | --- | --- | --- | --- |
| 1 | `testBuildCopyAndCompression` | `lib/test.js` | `test/unit/build.js` | 1–3, Seeded installation | Compression rejection propagates and both output byte comparisons run after success |
| 2 | `testBuildContinuesAfterMessage` | `lib/test.js` | `test/unit/build.js` | 1–3, Seeded installation | Message, copied file and completion output |
| 3 | `testOptionalMinification` | `lib/test.js` | `test/unit/build.js` | 1–3, Seeded installation | Bundling rejection propagates, evaluated value, removed comment and script tag |
| 4 | `testServerStarted` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Reviewed against same-named native body |
| 5 | `testEventEmailLimit` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Reviewed against same-named native body |
| 6 | `testDiagnosticEndpoints` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Response headers, body, data and status checks retained. Request or stream errors reject the awaited operation. |
| 7 | `testStorage` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Reviewed against same-named native body |
| 8 | `testcheckMasterEligibility` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Reviewed against same-named native body |
| 9 | `testGoMaster` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Reviewed against same-named native body |
| 10 | `testClusterSocketProtocol` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Reviewed against same-named native body |
| 11 | `testClusterAuthenticationFreshness` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Reviewed against same-named native body |
| 12 | `testJobLogTokenSecurity` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Reviewed against same-named native body |
| 13 | `testPendingQueueActionChecks` | `lib/test.js` | `test/unit/server.js` | 4–13, Seeded storage and primary election | Reviewed against same-named native body |
| 14 | `testAPIPing` | `lib/test.js` | `test/unit/session.js` | 14–21, Admin session | Reviewed against same-named native body |
| 15 | `testAPILoginBadUsername` | `lib/test.js` | `test/unit/session.js` | 14–21, Admin session | Reviewed against same-named native body |
| 16 | `testAPILoginBadPassword` | `lib/test.js` | `test/unit/session.js` | 14–21, Admin session | Reviewed against same-named native body |
| 17 | `testStorageCLIRequiresKey` | `lib/test.js` | `test/unit/session.js` | 14–21, Admin session | Reviewed against same-named native body |
| 18 | `testStorageCLIPasswordLogin` | `lib/test.js` | `test/unit/session.js` | 14–21, Admin session | Reviewed against same-named native body |
| 19 | `testAPIUserLogin` | `lib/test.js` | `test/unit/session.js` | 14–21, Admin session | Reviewed against same-named native body |
| 20 | `testJobLogTokenEndpoints` | `lib/test.js` | `test/unit/session.js` | 14–21, Admin session | Scoped token issuance, HTTP status, returned bytes and file lifetime. Transport errors reject the awaited operation. |
| 21 | `testAPIConfig` | `lib/test.js` | `test/unit/session.js` | 14–21, Admin session | Reviewed against same-named native body |
| 22 | `testAPICreatePlugin` | `lib/test.js` | `test/unit/resources.js` | 22–30, Session and resource IDs | Reviewed HTTP response and storage read after the operation |
| 23 | `testAPIUpdatePlugin` | `lib/test.js` | `test/unit/resources.js` | 22–30, Session and resource IDs | Reviewed HTTP response and storage read after the operation |
| 24 | `testAPIDeletePlugin` | `lib/test.js` | `test/unit/resources.js` | 22–30, Session and resource IDs | Reviewed HTTP response and storage read after the operation |
| 25 | `testAPICreateCategory` | `lib/test.js` | `test/unit/resources.js` | 22–30, Session and resource IDs | Reviewed HTTP response and storage read after the operation |
| 26 | `testAPIUpdateCategory` | `lib/test.js` | `test/unit/resources.js` | 22–30, Session and resource IDs | Reviewed HTTP response and storage read after the operation |
| 27 | `testAPIDeleteCategory` | `lib/test.js` | `test/unit/resources.js` | 22–30, Session and resource IDs | Reviewed HTTP response and storage read after the operation |
| 28 | `testAPICreateServerGroup` | `lib/test.js` | `test/unit/resources.js` | 22–30, Session and resource IDs | Reviewed HTTP response and storage read after the operation |
| 29 | `testAPIUpdateServerGroup` | `lib/test.js` | `test/unit/resources.js` | 22–30, Session and resource IDs | Reviewed HTTP response and storage read after the operation |
| 30 | `testAPIDeleteServerGroup` | `lib/test.js` | `test/unit/resources.js` | 22–30, Session and resource IDs | Reviewed HTTP response and storage read after the operation |
| 31 | `testAPICreateAPIKey` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario. |
| 32 | `testAPIKeyUsage` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario. |
| 33 | `testAPIKeyUnauthorized` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario. |
| 34 | `testAPIUpdateAPIKey` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario. |
| 35 | `testAPIGetAPIKeys` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario. |
| 36 | `testAPIGetAPIKey` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario. |
| 37 | `testAPIDeleteAPIKey` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario. |
| 38 | `testAPIKeyCredentialScrubbing` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario. |
| 39 | `testAPIKeyAuditAttribution` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario. |
| 40 | `testAPIKeyObjectDisclosure` | `lib/test.js` | `test/unit/api-keys.js` | 31–40, Session and API key | Reviewed against the corresponding native scenario: header/body/query/session writes, attribution, session update with stray key, legacy record updates, limited reads, login bootstrap, socket updates and cache preservation. |
| 41 | `testAPICreateEventUnknownPluginParam` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 42 | `testAPICreateEvent` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 43 | `testAPIUpdateEvent` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 44 | `testAPIUpdateEventUnknownPluginParam` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 45 | `testAPIUpdateEventEffectivePrivileges` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 46 | `testAPIUpdateEventBadTimezone` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 47 | `testAPIGetSchedule` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 48 | `testAPIGetEvent` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 49 | `testAPIEventVisibilityBoundaries` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 50 | `testAPIRunEventEffectiveTargetPrivilege` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 51 | `testAPIRunEventOverrideBoundaries` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario: denied plugin edit, JSON/GET/UI-session/post_data override boundaries, slash-notation prototype guard and read-only runner enforcement. |
| 52 | `testAPIChainRestrictionPersistence` | `lib/test.js` | `test/unit/events.js` | 41–52, Session and event ID | Reviewed against the corresponding native scenario. |
| 53 | `testAPIRunEvent` | `lib/test.js` | `test/unit/jobs.js` | 53–59, Event, job and token | Reviewed against the corresponding native scenario. |
| 54 | `testJobInProgress` | `lib/test.js` | `test/unit/jobs.js` | 53–59, Event, job and token | Reviewed against the corresponding native scenario. |
| 55 | `testAPIGetJobStatus` | `lib/test.js` | `test/unit/jobs.js` | 53–59, Event, job and token | Reviewed against the corresponding native scenario. |
| 56 | `testAPIUpdateJob` | `lib/test.js` | `test/unit/jobs.js` | 53–59, Event, job and token | Reviewed against the corresponding native scenario. |
| 57 | `testWaitJobComplete` | `lib/test.js` | `test/unit/jobs.js` | 53–59, Event, job and token | Reviewed against the corresponding native scenario. |
| 58 | `testAPIGetJobLog` | `lib/test.js` | `test/unit/jobs.js` | 53–59, Event, job and token | Reviewed against the corresponding native scenario. |
| 59 | `testAPIGetJobLogAuthorization` | `lib/test.js` | `test/unit/jobs.js` | 53–59, Event, job and token | Reviewed against the corresponding native scenario. |
| 60 | `testAPIGetEventHistory` | `lib/test.js` | `test/unit/history.js` | 60–63, Job history | Reviewed against corresponding native scenario. |
| 61 | `testAPIGetHistory` | `lib/test.js` | `test/unit/history.js` | 60–63, Job history | Reviewed against corresponding native scenario. |
| 62 | `testAPIGetHistoryCategoryIsolation` | `lib/test.js` | `test/unit/history.js` | 60–63, Job history | Reviewed against corresponding native scenario. |
| 63 | `testAPIGetActivity` | `lib/test.js` | `test/unit/history.js` | 60–63, Job history | Reviewed against corresponding native scenario. |
| 64 | `testSchedulerEventTiming` | `lib/test.js` | `test/unit/scheduler-rules.js` | 64–68, Scheduler and local regression fixtures | Reviewed against corresponding native scenario. |
| 65 | `testPermanentChainAuthorization` | `lib/test-chain.js` | `test/unit/test-chain.js` | 64–68, Scheduler and local regression fixtures | Reviewed against corresponding native scenario. |
| 66 | `testPrivateQueue` | `lib/test-queue.js` | `test/unit/test-queue.js` | 64–68, Scheduler and local regression fixtures | Reviewed against corresponding native scenario. |
| 67 | `testStorageMaintenanceProbes` | `lib/test-storage-probes.js` | `test/unit/test-storage-probes.js` | 64–68, Scheduler and local regression fixtures | Reviewed against corresponding native scenario. |
| 68 | `testChainReactionRespectsEnabled` | `lib/test.js` | `test/unit/scheduler-rules.js` | 64–68, Scheduler and local regression fixtures | Reviewed against corresponding native scenario. |
| 69 | `testUpdateEventForSchedule` | `lib/test.js` | `test/unit/scheduled-jobs.js` | 69–74, Event, job and webhook | Reviewed against corresponding native scenario. |
| 70 | `testLaunchJobStripsEventLaunchContext` | `lib/test.js` | `test/unit/scheduled-jobs.js` | 69–74, Event, job and webhook | Reviewed against corresponding native scenario. |
| 71 | `testSchedulerTick` | `lib/test.js` | `test/unit/scheduled-jobs.js` | 69–74, Event, job and webhook | Reviewed against corresponding native scenario. |
| 72 | `testWebHookData` | `lib/test.js` | `test/unit/scheduled-jobs.js` | 69–74, Event, job and webhook | Reviewed against corresponding native scenario. |
| 73 | `testRunFailedEvent` | `lib/test.js` | `test/unit/scheduled-jobs.js` | 69–74, Event, job and webhook | Reviewed against corresponding native scenario. |
| 74 | `testRunFailedResults` | `lib/test.js` | `test/unit/scheduled-jobs.js` | 69–74, Event, job and webhook | Reviewed against corresponding native scenario. |
| 75 | `testRunDetachedEvent` | `lib/test.js` | `test/unit/detached-jobs.js` | 75–78, Detached ID and completion | Reviewed against corresponding native scenario. |
| 76 | `testWaitForDetachedQueue` | `lib/test.js` | `test/unit/detached-jobs.js` | 75–78, Detached ID and completion | Reviewed against corresponding native scenario. |
| 77 | `testFinishDetachedEvent` | `lib/test.js` | `test/unit/detached-jobs.js` | 75–78, Detached ID and completion | Reviewed against corresponding native scenario. |
| 78 | `testDetachedWebHookData` | `lib/test.js` | `test/unit/detached-jobs.js` | 75–78, Detached ID and completion | Reviewed against corresponding native scenario. |
| 79 | `testAPIDeleteEvent` | `lib/test.js` | `test/unit/cleanup.js` | 79–82, Event and session removal | Reviewed against corresponding native scenario. |
| 80 | `testSchedulerEnableReadFailure` | `lib/test.js` | `test/unit/cleanup.js` | 79–82, Event and session removal | Reviewed against corresponding native scenario. |
| 81 | `testAPIUpdateMasterState` | `lib/test.js` | `test/unit/cleanup.js` | 79–82, Event and session removal | Reviewed against corresponding native scenario. |
| 82 | `testAPIUserLogout` | `lib/test.js` | `test/unit/cleanup.js` | 79–82, Event and session removal | Reviewed against corresponding native scenario. |

## Group 1–3 — verified

The initial native module was `test/unit/build.js`, SHA-256 `6896926aa1ebe13b8ee225cf0dc14aef6f2c9faa3ffcf35c1aab2157e084a5c0`. Both baseline runs and both restored runs used the normal staged launcher. Only the two disposable assertions in `testOptionalMinification` were changed (42 to 43 after awaiting bundling). Both files were restored and compared byte-for-byte before the final pair.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, three named build tests passed |
| Changed | Exit 1, 1/82 failed at “Bundled scripts execute in HTML order” | Exit 1, same scenario and assertion, actual 42 and expected 43 |
| Restored | Exit 0, 82/82 | Exit 0, same three names passed |

The initial sandbox attempt could not open its loopback listener. The six results above used private staged installations with loopback access. The build observations exercised real filesystem output and script evaluation.

## Group 4–13 — verified

Native module `test/unit/server.js`, SHA-256 `86177881da02864d8bf988888e4646e35f9694fb36448569cd2d3e30dbb9b7e4`. Reference `lib/test.js` at the starting revision. In the disposable copies, the expected stored username changed from admin to incorrect. Both changed runs identified `testStorage` and “Username is correct”. Both files matched their originals before the restored runs.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, ordered prefix 1–13 |
| Changed | Exit 1, targeted assertion | Exit 1, targeted assertion |
| Restored | Exit 0, 82/82 | Exit 0, ordered prefix 1–13 |

## Group 14–21 — verified

Native module `test/unit/session.js`, SHA-256 `3a5ee2a63eb98191c3532739e08ac5ba204325b4b8b66f8326b86fc893a6c859`. Reference `lib/test.js` at the starting revision. In the disposable copies, the ping response expectation changed from HTTP 200 to HTTP 201. Both changed runs identified `testAPIPing` and “HTTP 200 from ping API”. Both files matched their originals before the restored runs.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, ordered prefix 1–21 |
| Changed | Exit 1, targeted assertion | Exit 1, targeted assertion |
| Restored | Exit 0, 82/82 | Exit 0, ordered prefix 1–21 |

## Group 22–30 — verified

Native module `test/unit/resources.js`, SHA-256 `64660d3c4884695dbd03388ec7b89ed2ec7f8773084d10c2047faa9c7a64a889`. Reference at the starting revision. In the disposable copies, the expected plugin record username changed from admin to incorrect. Both runners identified `testAPICreatePlugin` and “Username is correct”. Restoration matched the source files byte for byte.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, ordered prefix 1–30 |
| Changed | Exit 1, targeted assertion | Exit 1, targeted assertion |
| Restored | Exit 0, 82/82 | Exit 0, ordered prefix 1–30 |

## Group 31–40 — verified

Module `test/unit/api-keys.js`, SHA-256 `f5110f8a2ec304e0d11c4f5f79e297ee67331f316516fa80f91c9820ccac5f1f`. Scenario 40 (`testAPIKeyObjectDisclosure`) now ports all credential-bearing write modes (`header`, `body`, `query`, `session`), stray-key session updates, legacy storage record updates, limited HTTP reads (`get_categories`, `get_schedule`, `get_event`, `get_api_keys`), real `beforeUserLogin` bootstrap redaction, `authSocketEmit` update redaction for both payload shapes, and cache-immutability checks with full fixture cleanup.

## Verification runs for 31–40 — verified

Run in a disposable source copy after `CRONICLE_BOOTSTRAP_INSTALL=1 npm ci` (exit 0). Reference files matched `17ea95acd2576d48beae61ebaf7ea2711850c9fe`. In disposable copies of `lib/test.js` and `test/unit/api-keys.js`, the expected stored username in `testAPICreateAPIKey` changed from `admin` to `incorrect`. Both runners reported `testAPICreateAPIKey` and “Username is correct”. Both files matched their backups byte for byte before the restored pair.

| Phase | `npm run test:reference` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 (1,589 assertions) | Exit 0, 82/82 (0 fail/cancelled/skipped) |
| Changed | Exit 1, 1/82 failed at `testAPICreateAPIKey: Username is correct` | Exit 1, 81 pass / 1 fail at `testAPICreateAPIKey` (`AssertionError [ERR_ASSERTION]: Username is correct`) |
| Restored | Exit 0, 82/82 (1,589 assertions) | Exit 0, 82/82 (0 fail/cancelled/skipped) |

## Verification runs for 41–52 — verified

Module `test/unit/events.js`, SHA-256 `d53b5acd780aaee7ab5cbb6ddcba6184ff9e13e3e785271eacbf8912fbfdca97`. Scenario 51 (`testAPIRunEventOverrideBoundaries`) now ports the denied plugin edit check, JSON/GET/UI-session/`post_data` hostile override cases, untrusted field absence, slash-notation `Object` mutation guard, read-only runner upgrade and saved duration/timeout enforcement, with `launchLocalJob` and API key cleanup in `finally`.

Run in the same disposable source copy after restoring group 31–40 byte for byte. In disposable copies of `lib/test.js` and `test/unit/events.js`, the expected stored owner in `testAPICreateEvent` changed from `admin` to `incorrect`. Both runners reported `testAPICreateEvent` and “Username is correct”. Both files matched their backups byte for byte before the restored pair.

| Phase | `npm run test:reference` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 (1,589 assertions) | Exit 0, 82/82 (0 fail/cancelled/skipped) |
| Changed | Exit 1, 1/82 failed at `testAPICreateEvent: Username is correct` | Exit 1, 81 pass / 1 fail at `testAPICreateEvent` (`AssertionError [ERR_ASSERTION]: Username is correct`) |
| Restored | Exit 0, 82/82 (1,589 assertions) | Exit 0, 82/82 (0 fail/cancelled/skipped) |

## Verification runs for 53–59 — verified

Module `test/unit/jobs.js`, SHA-256 `0ccd8895a300541b55056720743343f72e58b438cc10e841689fee7fcff5cf46`. Reference files at the starting revision. In the disposable copies, the final check required the completed job PID to be alive. Both runners reported `testWaitJobComplete` and “Job PID is dead”. Both files were compared to the originals before the restored pair.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, 59/59 |
| Changed | Exit 1, targeted assertion | Exit 1, targeted assertion |
| Restored | Exit 0, 82/82 | Exit 0, 59/59 |

## Verification runs for 60–63 — verified

The disposable copies changed the expected action after polling event history from job_complete to wrong_action. Both runners reported `testAPIGetEventHistory` and “History item has correct action”. Both files matched their originals before the restored runs. Native counts include the partial cases documented above.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, 63/63 |
| Changed | Exit 1, targeted assertion | Exit 1, targeted assertion |
| Restored | Exit 0, 82/82 | Exit 0, 63/63 |

## Verification runs for 64–68 — verified

The disposable copies changed the required restriction on the dequeued job from true to false. Both runners reported `testPermanentChainAuthorization` and “Dequeued launch preserves restriction”. Both files matched their originals before the restored runs. Native counts include the partial cases documented above.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, 68/68 |
| Changed | Exit 1, targeted assertion | Exit 1, targeted assertion |
| Restored | Exit 0, 82/82 | Exit 0, 68/68 |

## Verification runs for 69–74 — verified

The disposable copies changed the expected number of launched jobs from one to two. Both runners reported `testLaunchJobStripsEventLaunchContext` and “Launched exactly one job”. Both files matched their originals before the restored runs. Native counts include the partial cases documented above.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, 74/74 |
| Changed | Exit 1, targeted assertion | Exit 1, targeted assertion |
| Restored | Exit 0, 82/82 | Exit 0, 74/74 |

## Verification runs for 75–78 — verified

The disposable copies changed the expected detached launch count from one to two. Both runners reported `testRunDetachedEvent` and “Launched exactly one job”. Both files matched their originals before the restored runs. Native counts include the partial cases documented above.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, 78/78 |
| Changed | Exit 1, targeted assertion | Exit 1, targeted assertion |
| Restored | Exit 0, 82/82 | Exit 0, 78/78 |

## Verification runs for 79–82 — verified

The disposable copies changed the expected absence of the deleted session to require its presence. Both runners reported `testAPIUserLogout` and “Data record should be null (deleted)”. Both files matched their originals before the restored runs. Native counts include the partial cases documented above.

| Phase | `npm test` | `npm run test:node` |
| --- | --- | --- |
| Baseline | Exit 0, 82/82 | Exit 0, 82/82 |
| Changed | Exit 1, targeted assertion | Exit 1, targeted assertion |
| Restored | Exit 0, 82/82 | Exit 0, 82/82 |

## Historical checks before the default switched to Node

Both restored suites passed all 82 entries on Node v26.9.0. Both runners detected the deliberately changed assertion in each of the 12 groups. At this stage, ten groups had full coverage. Scenario 40 still needed credential-bearing writes and limited reads, and scenario 51 still needed disallowed override checks.

The follow-ups below document intermediate results. Both gaps were closed before [final reconciliation and retirement](#final-reconciliation-and-retirement-validation).

The four reference source files match revision `17ea95acd2576d48beae61ebaf7ea2711850c9fe`. The contributor guide documents both commands. `npm run typecheck` passed and `npm run build` validated the distribution from a private installation.

The integration scenarios used staged files, storage and a loopback server. Socket captures and isolated dispatch fixtures observed data without a second cluster node. The scheduler read-failure test supplied an asynchronous storage error. The queue tests ran as UID 1000, so root-only account checks did not execute.

### Scenario 40 follow-up

The native login hook received a visible event from an asynchronous storage stub. Its response retained the event, attribution and plugin settings and omitted the inert legacy marker. In disposable copies of both suites, the login-payload assertion was inverted to require the marker. Both runners passed 82/82 at baseline, exited 1 at “Login payload redacts legacy keys” after the change, and passed 82/82 after restoration. The HTTP and persisted-record assertions were still pending at this stage.

### Scenario 51 follow-up

A session-authenticated HTTP launch passed the declared duration, timeout and failure notification address to the captured job. The native assertions also checked its saved execution settings and absence of a bearer key. Disposable copies expected a timeout of 124 for the supplied value of 123. Both runners passed 82/82 at baseline, exited 1 at “Timeout override is preserved” with the wrong expectation, and passed 82/82 after restoration. Typechecking and the private distribution build passed after both follow-ups.

### Scenario 40 session persistence

This intermediate test created and updated a category and event using an ordinary session, read each object from storage after each write, and removed both fixtures. It checked the stored title, absence of a bearer key, and preservation of the event plugin parameter. Requiring a different stored parameter value caused both runners to exit 1 at “Plugin parameters remain intact”. Both baseline and restored runs passed 82/82 on both runners. The session-only request did not exercise the reference credential-bearing writes or limited reads.

### Scenario 51 read-only runner

A disposable key with run and job-read-only privileges launched the saved event over HTTP. The captured job retained its saved duration and timeout, included the key ID for attribution, and omitted the bearer key. The test removed the key and restored dispatch afterward.

| Phase | Reference | Native |
| --- | --- | --- |
| Baseline | 82/82 passed | 82/82 passed |
| Expected saved timeout changed from 300 to 301 | Exit 1 at “Read-only runner cannot customize timeout” | Exit 1 at the same assertion |
| Restored | 82/82 passed | 82/82 passed |

An earlier setup attempt used a UUID containing hyphens, which Cronicle rejected. The recorded runs used an alphanumeric test key. Typechecking and the distribution build passed.

## Final reconciliation and retirement validation

- Ordered scenario reconciliation: 82 reference entries (`lib/test.js`, `lib/test-chain.js`, `lib/test-queue.js`, `lib/test-storage-probes.js`) matched 82 native `it(...)` registrations in exact order with 0 differences.
- Reference integrity: `git diff 17ea95acd2576d48beae61ebaf7ea2711850c9fe -- lib/test.js lib/test-chain.js lib/test-queue.js lib/test-storage-probes.js` reported no changes.
- Assertion reconciliation for scenarios 40 and 51: every predicate assertion in `lib/test.js` has a native counterpart (only the `async.series` completion-error wrapper assertions were replaced by direct `async/await` rejection).
- Retirement: removed `test:reference` and `pixl-unit` from `package.json`, removed the `pixl-unit` launcher branch from `scripts/unit.js`, removed `pixl-unit` from `package-lock.json` via `npm install --package-lock-only --offline`, and updated `docs/Development.md`, `contracts/test-commands.md`, and `quickstart.md`. `git grep` confirmed zero remaining references outside `specs/`.
- Clean locked install and dependency check: `CRONICLE_BOOTSTRAP_INSTALL=1 npm ci --offline` exited 0 (added 277 packages, audited 278, 0 vulnerabilities). `npm ls pixl-unit` returned empty, `require.resolve('pixl-unit')` threw `MODULE_NOT_FOUND`, and `node_modules/.bin/pixl-unit` was absent.
- Final checks against the final dependency tree:
  - `npm run typecheck`: exit 0 (`tsc --noEmit && tsc -p tsconfig.browser.json --noEmit`).
  - `npm run build`: exit 0 (validated distribution in `dist/`).
  - `npm test`: exit 0, 82/82 passed, 0 failed, 0 cancelled, 0 skipped (19.8s).
  - `npm run test:node`: exit 0, 82/82 passed, 0 failed, 0 cancelled, 0 skipped (19.8s).
- Notes on sandbox/mocked outcomes: inside the restricted sandbox, the three CLI/storage-probe tests (`testStorageCLIRequiresKey`, `testStorageCLIPasswordLogin`, `testStorageMaintenanceProbes`) failed; running `npm test` and `npm run test:node` outside the sandbox passed all 82/82. Existing mocked/isolated outcomes remain as documented above (socket captures, dispatch capture in override/chain boundary tests, synthetic storage read failure in `testSchedulerEnableReadFailure`, and non-root execution skipping root-only account checks in `testPrivateQueue`).
