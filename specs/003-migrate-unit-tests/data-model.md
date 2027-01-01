# Scenario inventory, run state and verification record

These records describe the review evidence and the lifetime of test data. The migration needs no new application storage.

| Record | Fields and relationships | Validity |
| --- | --- | --- |
| Scenario | Reference ordinal, function name, source file, native group and test name, corresponding assertions | Each ordinal 1–82 belongs to one contiguous group. Use the reference function name as the native scenario name. Review each predicate, branch and side-effect check in source order. |
| Group | First and last ordinal, purpose, prior state consumed, state produced, selected scenario and expectation | Successive ranges cover the inventory exactly once. Native runs include the entire prefix through the group. Select an observable assertion reached through asynchronous work whenever available. |
| Run | Group, source revision or working-copy diff, runner, phase, command, reference count or native scenario names, exit status, target diagnostic | Six runs per group, two at each phase. Record only the diagnostic needed to identify the failed check. Exclude credentials and request bodies from review evidence. |
| Verification decision | Target’s normal and deliberately wrong expectations, six run results, review of assertion correspondence, verdict | Mark verified only after the restored pair passes and both changed runs demonstrably failed at the target. An incomplete or ambiguous result leaves the group pending. |

## State within one suite run

Create one server, storage fixture and request client per run. Seed storage in reference order, substitute the staged host and IP, and suppress automatic ticks. Share that fixture across the ordered scenarios. Carry the administrative session from login to logout. Carry resource IDs across create/update/read/delete operations and the event and job IDs through launch, history, scheduler and cleanup checks.

Register each webhook waiter before the action that can deliver the event. Capture the matching payload once and acknowledge the request. The owning scenario awaits delivery, and the next scenario reads the captured payload. Keep separate state for the detached job. Release temporary overrides, timers and listeners on failure and await shutdown before removing the staged installation.

## Group lifecycle

An inventoried group becomes ported after the assertion review. Passing baselines make it eligible for the deliberate change. Two matching failures make it eligible for restoration. Two passing restored runs complete verification. Repair incidental failures and repeat the six runs on the corrected version before crediting the group.
