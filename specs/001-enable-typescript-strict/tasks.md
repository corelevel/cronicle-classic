# Tasks: Enable TypeScript strict mode

Use the [specification](spec.md), [plan](plan.md), [research](research.md), [review data model](data-model.md), [type-check contract](contracts/typecheck.md) and [validation guide](quickstart.md). Source paths are relative to the repository root. Store snapshots and batch notes as review evidence. The migration needs no new runtime service.

## Phase 1 — Setup

- [X] T001 Confirm Node 26+ and the local compiler version against `package-lock.json`. Use the locked development dependencies and record the ordinary `npm run typecheck` result from `package.json` before edits.

## Phase 2 — Foundational prerequisites

- [X] T002 Record the source revision, local changes and lockfile revision. Capture effective options and covered files for `tsconfig.json` and `tsconfig.browser.json` using the snapshot procedure in `specs/001-enable-typescript-strict/quickstart.md`. Retain this evidence for the final coverage comparison. “One report per project at the same source state. Record initialization or compiler failures explicitly. An absent report cannot represent zero.”

## Phase 3 — US1 · Establish the starting point (P1, MVP)

**Goal and independent test.** A reviewer can reproduce both full reports at the recorded revision, account for each finding and select a first batch without changing source code.

- [X] T003 [P] [US1] Capture root strict diagnostics and exit status with the installed compiler against `tsconfig.json`. Index each occurrence by project, path, line, column, code and full message. “One occurrence per diagnostic header in a snapshot. Preserve continuation text and identical occurrences. Retain project-wide diagnostics even if they have no location.”
- [X] T004 [P] [US1] Independently capture browser strict diagnostics and exit status against `tsconfig.browser.json`, using the same finding fields and occurrence rules as T003. Keep the report even when the root check fails.
- [X] T005 [US1] Reproduce both inventories using `specs/001-enable-typescript-strict/quickstart.md`. Reconcile counts against 2,466 root and 527 browser at the planning revision. For a changed revision, explain the difference. Select the first callback or dependency boundary by naming affected files and target occurrences in the review notes.

## Phase 4 — US2 · Resolve reviewable batches (P2)

**Goal and independent test.** A reviewer can verify a single accepted batch from its before/after reports and its affected entry point. The story finishes when this process has cleared both inventories.

**Apply this acceptance rule to every batch in T006–T018.** Select targets before editing. Work one related finding family at a time, even where one task spans several families. Use precise declarations or JSDoc grounded in actual callers. Retain checked JavaScript, existing file coverage and strict checks. Reject suppressions, new exclusions and catch-all types used to silence diagnostics. If an earlier correction clears a later target, record the resolving batch and verify the residual scope before editing.

For each batch record scope, targets, both snapshots, resolved, surviving and introduced occurrences, remaining counts and verification results. “Reviewers match survivors using file, code, message and nearby source across edits. Count multiplicity and explain ambiguous matches or deliberately moved files.” Accept only when all targets clear, the combined count falls, and neither project gains a finding. Run the ordinary type check, unit wrapper and build wrapper. Use the separate private installations provided by the wrappers and keep the unit installation stopped before the test. Exercise the affected entry point, including optional or legacy values when applicable. Add a regression test when existing coverage cannot distinguish a behavior fix. For packaging and affected browser workflows, verify the built distribution on isolated storage in Chromium, Firefox and WebKit.

- [X] T006 [US2] Resolve the first selected server dependency or callback family at its verified boundary in `types/node.d.ts` or its checked JS caller. Inspect installed signatures and real success/error arguments. Repeat for remaining shared server declarations in separate batches, checking consumers after each.
- [X] T007 [US2] Clear staging and distribution findings in `scripts/installation.js`, `scripts/build.js`, `scripts/unit.js`, `bin/build-tools.js`, `bin/build.js` and `bin/install.js` as indicated by the inventory. Verify filesystem, child-process and callback outcomes through the existing wrappers.
- [X] T008 [US2] Clear operational CLI findings by command in `bin/storage-cli.js`, `bin/storage-repair.js`, `bin/storage-migrate.js` and `bin/changelog.js`. Exercise affected commands with disposable records and verify argument handling, output and exit behavior.
- [X] T009 [US2] Resolve plugin and detached-runner findings in `bin/shell-plugin.js`, `bin/url-plugin.js`, `bin/test-plugin.js` and `bin/run-detached.js`. Verify affected line-delimited JSON inputs, completion records and failure paths.
- [X] T010 [US2] Resolve server API findings by endpoint, starting with shared request and callback types in `lib/api.js` and following the inventory into `lib/api/event.js`, `lib/api/job.js` and the other reported handlers. Verify session and API-key access, existing restrictions, credential redaction and legacy attribution where affected. For authorization fixes verify both rejection and absence of the prohibited side effect.
- [X] T011 [US2] Clear cluster startup, communication and discovery findings in `lib/main.js`, `lib/engine.js`, `lib/comm.js` and `lib/discovery.js`. Check role-specific behavior and worker disconnect/recovery where touched.
- [X] T012 [US2] Clear scheduling, queue and execution findings by workflow in `lib/scheduler.js`, `lib/queue.js` and `lib/job.js`. Verify event timing and timezone, retry versus duplicate execution, and chain restrictions through affected paths. Clear related test callbacks in `lib/test-queue.js` and `lib/test-chain.js`.
- [X] T013 [US2] Resolve reported log-handling findings in `lib/log-display.js` and `lib/log-token.js`. Check affected log responses and token binding and expiry through the existing entry points.
- [X] T014 [US2] Clear `lib/test.js` by test subject alongside the corresponding production batches. Type fixture data and callback contracts from their actual values. Preserve assertions and ensure the private unit wrapper still exercises them.
- [X] T015 [US2] Resolve shared browser callback and global types in `types/browser.d.ts`, `htdocs/js/app.js` and `htdocs/js/pages/Base.class.js`. Verify the legacy script loading model and shared navigation before applying the types to screens.
- [X] T016 [US2] Clear findings by workflow in `htdocs/js/pages/Schedule.class.js`, `htdocs/js/pages/JobDetails.class.js`, `htdocs/js/pages/History.class.js`, `htdocs/js/pages/Home.class.js` and `htdocs/js/home-worker.js`. Verify the affected schedule, execution, history or dashboard flow using packaged assets.
- [X] T017 [US2] Resolve remaining account and administration findings by screen in `htdocs/js/pages/Login.class.js`, `htdocs/js/pages/MyAccount.class.js`, `htdocs/js/pages/Admin.class.js` and reported modules such as `htdocs/js/pages/admin/Users.js`. Verify the affected account or admin workflow for the applicable privileges.
- [X] T018 [US2] Refresh both reports for `tsconfig.json` and `tsconfig.browser.json`. Assign any residual findings, including any in `playwright.config.ts` or `e2e/cronicle.spec.ts`, to bounded batches under the same acceptance rule. Confirm both commands succeed with zero diagnostics before cutover.

## Phase 5 — US3 · Enforce strict checking by default (P3)

**Goal and independent test.** The ordinary check passes on clean code, rejects a temporary strict violation in either project alone, and passes again after cleanup.

- [X] T019 [US3] Set `compilerOptions.strict` to true in `tsconfig.json`. Confirm inheritance in `tsconfig.browser.json`, all strict-family checks effective in both projects, baseline file coverage retained and the ordinary command in `package.json` passing.
- [X] T020 [P] [US3] In a disposable clean copy of the cutover revision, use the root probe from `specs/001-enable-typescript-strict/quickstart.md` under `scripts/`. Capture the ordinary check failing with TS7006 at the probe, remove the probe and confirm a clean pass.
- [X] T021 [P] [US3] In a separate disposable clean copy of the same revision, use the browser probe from `specs/001-enable-typescript-strict/quickstart.md` under `htdocs/js/`. Capture the ordinary check failing with TS7006 at that file, remove the probe and confirm a clean pass.
- [X] T022 [US3] Assemble enforcement evidence per `specs/001-enable-typescript-strict/data-model.md`, including effective options, coverage comparison, clean statuses and both failure and recovery trials. “Recorded after both project inventories reach zero. Each trial starts from the same clean state.”

## Phase 6 — Final verification

- [X] T023 Run the final clean type check, isolated unit tests and distribution build via `package.json`, then the three-engine packaged browser suite in `e2e/cronicle.spec.ts`. Record outcomes, including affected workflows, failures and any mocked results. If a distribution will be published, separately verify its asset links against a clean installation of the locked production dependencies as described in `docs/Development.md`.

## Dependencies and parallel execution

Setup → foundational snapshot → US1 inventory → US2 remediation → US3 enforcement → final verification.

| Story | Parallel opportunity | Integration point |
| --- | --- | --- |
| US1 | Run T003 and T004 at the same source revision with separate outputs. | T005 uses both reports. |
| US2 | After their shared types settle, separate contributors can prepare a root CLI batch and a browser screen batch in isolated checkouts. Coordinate edits to shared declarations and the unit harness. | Accept batches one at a time and rerun both strict reports on the integrated revision. |
| US3 | After T019, run T020 and T021 in separate clean copies. In a single checkout, run them sequentially. | T022 needs both failure and recovery results. |

## Implementation strategy

Deliver T001–T005 first. The reproducible inventory and selected first batch constitute the MVP. Deliver US2 incrementally, refreshing the target list after each accepted change. Enable strict mode by default only after both projects reach zero. Use T023 to verify the complete migration from the normal contributor entry points.
