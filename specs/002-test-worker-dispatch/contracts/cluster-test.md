# Cluster test command and master API contract

Run `npm run test:cluster` from the repository root. No arguments or operator credentials are required. The runner prints its unique project name before provisioning and reports the job ID and stage outcome. Exit 0 requires verified execution and cleanup. Setup, assertion, timeout and cleanup failures return nonzero.

## Request sequence

Use JSON POSTs against the master unless the table specifies GET. Validate HTTP success and Cronicle Classic's application-level code on JSON responses. Use the disposable admin login and send its session only in the `x-session-id` header on authenticated requests.

| Operation | Input | Required observation |
| --- | --- | --- |
| GET /api/app/ping | Per-service listener probe within Compose | Each daemon returns code 0 |
| /api/user/login | Fixture admin credentials on master | Session ID |
| /api/app/get_servers | Authenticated master session | Master identifies itself as master and worker is absent |
| /api/app/add_server | hostname equal to worker service name | Code 0 from one registration |
| /api/app/get_servers | Poll master | Expected worker reports positive uptime, master flag 0 and disabled flag clear |
| /api/app/create_event | Unique title, enabled 1, category general, plugin shellplug, target worker, no timing, shell script in params.script | Returned event ID. Configure no retries, multiplexing or queuing |
| /api/app/run_event | Saved event ID | Exactly one ID in ids. Never resubmit after an ambiguous response |
| /api/app/get_job_status | Captured job ID | Matching job.id, truthy job.complete and job.code strictly equal to 0 |
| GET /api/app/get_job_log?id=JOB_ID | Same ID and session header, master origin | HTTP 200 text/plain. Decode content encoding once and check probe line |

The POSIX probe reads the hostname inside the job (for example via `uname -n`) and prints one unannotated line of the form `cluster-probe host=worker marker=<submission UUID>`. Match complete lines after normalizing line endings. Fail on missing, conflicting or duplicate probe lines.

## Timing and errors

Proposed budgets are 10 minutes for cold image preparation, 90 seconds for daemon startup, 30 seconds for registration and worker status, 90 seconds for completion and 30 seconds for archived log retrieval. Poll at one-second intervals. Cap individual HTTP calls at the lesser of 10 seconds and the remaining stage budget. Apply deadlines to subprocesses, polling sleeps and response bodies as well. Stop immediately for rejected authentication, malformed responses, terminal job failure or wrong evidence. Allow expected listener startup transients, job-record visibility delays and a temporarily missing archived log within their respective deadlines.

On failure print the last safe observation and labeled, sanitized tails from both daemon logs before teardown. For unavailable services include the collection error and any startup output. Bound collection and teardown independently. Preserve the initiating failure and also report cleanup errors.
