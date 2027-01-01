# Research decisions

### Preserve one ordered suite per invocation

**Decision.** Use `test/unit/index.js` as the sole runner entry. Register one named native test per reference scenario, in array order, inside a serial suite. Group modules register tests synchronously in that order. Suite hooks own one private fixture. Resolve build tools, configuration and source fixtures from the staged installation root. Moving tests from lib to test/unit changes the meaning of paths relative to the test file.  
**Rationale.** The reference promotes the server to primary, logs in, creates records, launches jobs and reads their history across test boundaries. Three imported functions occupy positions 65–67. The current native launcher already copies this directory and runs this entry.  
**Alternatives considered.** Automatic discovery of independent group files would give them separate processes and break shared state. A legacy test-object adapter would keep completion and failure reporting coupled to pixl-unit. [Reference inventory](../../lib/test.js) · [Launcher](../../scripts/unit.js)

### Await results at the boundary

**Decision.** Convert callback operations into promises that deliver the values needed by the original assertion, including response metadata, body and expected errors. Assert in the awaited test body. For serial loops, consume one result at a time. For webhooks, arm the waiter before triggering work, and await both trigger completion and delivery. Keep bounded waits and clean up timers and overrides in finally blocks or hooks.  
**Rationale.** A generic error-first conversion can discard response values or reject an error that the reference intentionally inspects. An exception thrown by a later event handler can escape the owning test. The webhook handler spans multiple scenarios.  
**Alternatives considered.** Callback-local assertions and arbitrary extra delays cannot establish when the runner observed the result. [Reference lifecycle and assertions](../../lib/test.js)

### Preserve individual predicates

**Decision.** Translate strict comparisons to equivalent strict assertions. For intentional loose comparisons, retain the exact expression, such as `assert.ok(data.code == 0, message)`. Preserve compound predicates, truthiness, presence checks, conditional cases, and direct assertions in the three imported scenarios. Reuse runner-independent request and job fixtures. Port the imported test bodies as native tests.  
**Rationale.** Strict equality changes the accepted set for a numeric string. Numeric conversion also changes equality behavior, for example for null. A matching scenario count alone cannot detect those differences.  
**Alternatives considered.** A mechanical replacement of equality operators or a shared assertion implementation could conceal a change in both suites. [Shared fixtures](../../lib/test-fixtures.js) · [Imported chain scenario](../../lib/test-chain.js)

### Use the existing staging boundary for verification

**Decision.** Edit the corresponding reference and native expectations in a private copy of the current source, then invoke each normal npm command. Keep logs outside the runner’s temporary installation. Inspect the runner diagnostic inside the npm output.  
**Rationale.** Each invocation stages fresh inputs and removes its installation on exit. Editing a previous run’s stage cannot affect the next run. The reference runner records a failed assertion and may continue. A native assertion throws immediately, so choose an observation that avoids disrupting later prerequisites where possible.  
**Alternatives considered.** A name-filtered run can omit prerequisites, and changing a shared fixture could make both suites fail before the target. [Staging](../../scripts/installation.js) · [Command contract](contracts/test-commands.md)
