# Research findings

## Measure both projects independently

**Decision.** Use the locked TypeScript 7.1.2 compiler with each existing project and an explicit strict override during remediation. Keep the ordinary contributor command for the final gate.

**Rationale.** At revision `b38a97a` with Node 26.9.0, the ordinary check passes. The strict override reports 2,466 root and 527 browser diagnostics. The ordinary command chains the checks with `&&`, so a root failure would hide the browser backlog. The root includes checked JavaScript as well as the Playwright configuration and tests. The browser project inherits strictness and supplies its own global types and file selection.

**Alternatives considered.** Turning on the flag immediately would leave the ordinary check failing across multiple batches. Enabling one strict subflag at a time would miss interactions visible under full strict checking.

## Choose batches by shared cause and affected workflow

**Decision.** Start with a narrow callback or dependency boundary. Confirm its actual calling convention from installed source and callers. Prefer existing package types and precise JSDoc for checked JavaScript. For an untyped dependency, describe only its verified surface where needed. Recount before selecting the next batch.

**Rationale.** Implicit parameter errors (TS7006) account for 1,516 root and 424 browser findings. The root has 98 occurrences of missing module declarations. Of its 2,466 diagnostics, 2,015 occur in `lib/`, 449 in `bin/` and two in `scripts/`. The 1,002 in `lib/test.js` merit several batches. Browser concentrations include Schedule (103), app.js (77) and JobDetails (52). A corrected callback signature can supply types to multiple consumers, but can also reveal previously hidden mistakes.

**Alternatives considered.** A bulk JavaScript-to-TypeScript conversion would change build and packaging assumptions. Blanket module declarations and catch-all callback types would hide findings without validating callers.

## Verify findings and behavior separately

**Decision.** Compare full diagnostic sets and check the affected public entry point. Keep raw reports for review, including related multiline messages. Reconcile moved lines against the source diff and preserve duplicate counts.

**Rationale.** A smaller total can hide a new error, and adding a JSDoc block can shift many unchanged locations. Existing unit and build wrappers stage private installations. Browser fixtures copy the distribution for each worker and use local storage.

**Alternatives considered.** Totals alone cannot establish that neither project gained findings. Checking the development UI alone would miss differences in the bundled assets.
