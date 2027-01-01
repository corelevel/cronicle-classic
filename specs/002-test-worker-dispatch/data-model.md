# Test-run data model

All records below belong to a single disposable run. Only sanitized diagnostics survive teardown.

| Entity | Fields and relationships | Validation |
| --- | --- | --- |
| Run | Unique Compose project, master and worker names, stage, monotonic deadline, resource handles | Names differ, one project owns both services and all test volumes |
| Worker observation | Hostname, master flag, disabled flag, uptime from master server listing | Absent before registration, then present under the expected hostname with master flag 0, disabled false and uptime greater than zero |
| Submission | Event ID, target, submission UUID, returned job ID | One manual submission, one nonempty job ID, target equals the worker hostname |
| Job observation | Job ID, complete flag, exit code, reported host if available | ID matches submission, completion is explicit, numeric exit code equals zero |
| Execution evidence | Archived log for that job ID, exact probe line containing runtime hostname and UUID | One probe line matches both expected values together. Header text cannot satisfy the assertion |
| Diagnostic snapshot | Project, failed stage, last worker and job observations, bounded daemon output by service | Distinguish no submission, submission with unknown outcome, no observation yet and last observed state. Omit credentials, headers, raw config and token-bearing responses |

A run moves from provisioning to listener readiness, registration, worker status, submission, completion and log retrieval. A pass requires successful evidence validation and cleanup. Any failure moves directly to diagnostics and cleanup. An ambiguous submission response is terminal because replay could launch a second job.
