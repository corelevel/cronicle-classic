# Feature Specification: Worker dispatch and log retrieval

**Feature branch** `dev`  
**Created** 2026-12-30  
**Status** Ready for planning  
**Input** “A job targeted at the worker runs there and its log is available from the master.”

## User Scenarios & Testing

### User Story 1 - Verify where a job ran (Priority: P1)

A maintainer runs `npm run test:cluster` to check that two Cronicle Classic servers can register, exchange status, and complete a job. A successful job alone cannot establish where it ran. The maintainer needs evidence produced by the running job and retrieved through the master.

**Independent test.** Start with a clean environment and invoke the command once.

**Acceptance scenarios**

1. Given a fresh master and worker, when the master registers the worker, the test waits until the master receives a status update from that worker before submitting work.
2. Given a ready worker, when the test requests a job targeting its hostname, the master reports successful completion for the returned job ID. The log fetched from the master for that ID contains the OS hostname reported by the running job and this run’s unique marker.
3. Given a completed job, when its log reports the master hostname, omits the marker, or contains a marker from a previous run alone, the command fails even if the exit code is zero.

### User Story 2 - Diagnose a failed run and retry (Priority: P1)

A maintainer investigating a failure can inspect what each daemon observed before the test environment disappears. Cleanup allows an immediate retry with fresh storage.

**Independent test.** Prevent worker readiness or job completion and inspect the failed command’s output and remaining resources.

**Acceptance scenarios**

1. Given either timeout, when the deadline expires, the command identifies the failed stage and captures both daemon logs and the last known job state. If submission never occurred, it says so.
2. Given partial startup, a failed assertion, or success, when the run ends, cleanup removes the containers and volumes created by that run.

### Edge Cases

- A registration acknowledgement alone leaves the readiness wait pending.
- A completed job whose log has yet to reach the master remains pending until the log is available or the log deadline expires.
- If a daemon never starts or job state cannot be retrieved, diagnostics identify the missing evidence and preserve what is available.

## Requirements

### Functional Requirements

- **FR-001** Expose the multi-server check through the requested maintainer command, `npm run test:cluster`. Use a disposable master and worker with distinct hostnames, the same internal Cronicle Classic port, a shared test-only secret, and isolated disposable storage.
- **FR-002** Register the worker through the master’s normal authenticated registration interface and poll the master for a status update from that worker within a finite deadline.
- **FR-003** Explicitly target the worker. Have the job report its execution host from the operating system and print a marker unique to the submission.
- **FR-004** Track completion through the master by the submitted job ID. Require exit code 0 and retrieve the corresponding log through the master. Match the reported hostname exactly to the worker and verify the submitted marker.
- **FR-005** Bound waits for startup, readiness, completion and log availability. Return a failing command status on timeout or a failed assertion. On timeout, capture the failed stage, both daemon logs and the most recent job observation before teardown, excluding authentication credentials.
- **FR-006** Arrange teardown before startup. Remove this run’s containers and test volumes on success, assertion failure, timeout or partial startup.

### Key Entities

- **Worker status update** — evidence at the master that the registered worker has communicated during this run.
- **Job record and log** — the master’s completion record and output for one job ID. The marker identifies this submission and the reported hostname identifies the execution host.

## Success Criteria

### Measurable Outcomes

- **SC-001** One command on a clean environment yields a pass only when all three observations agree for one job ID: zero exit code, exact worker hostname, and matching run marker.
- **SC-002** A wrong-host result, a stale log, and a nonzero exit each produce a failure when tested individually.
- **SC-003** Every timed-out wait ends at its declared deadline and identifies the failed stage, the last job observation, and available evidence from both servers.
- **SC-004** After each successful or failed run, zero containers and zero storage volumes belonging to that run remain.

## Assumptions

- The requested test environment provides Docker Compose and can run two services. The master’s existing worker-registration operation is `add_server`.
- The first milestone covers one worker-targeted job. After that passes, the next scenario stops the worker, observes it offline at the master, restarts it, waits for fresh worker status and repeats the targeted job and log checks with a new marker.
- Master failover belongs to a separate test configuration with a second master-eligible node and shared storage.
