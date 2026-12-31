# Validate worker dispatch and archived log retrieval

Use a disposable checkout with Node.js 26 or later, npm and a reachable Docker daemon that can build Linux images. The first run needs access to the base image and locked packages.

## Run the end-to-end check

From the repository root:

```sh
node --version
docker info
docker compose version
CRONICLE_BOOTSTRAP_INSTALL=1 npm ci
npm run test:cluster
```

Expect a project name, a ready worker, one job ID, successful execution and log assertions, and successful teardown. Run the command a second time and check that its project and marker differ. After either run, substitute its printed project name below. Both commands should produce empty output.

```sh
docker ps -aq --filter "label=com.docker.compose.project=PROJECT_NAME"
docker volume ls -q --filter "label=com.docker.compose.project=PROJECT_NAME"
```

## Exercise the failure paths

Repeat the main command in a disposable copy for each change below. Restore the fixture between runs. Each run must exit nonzero, identify the relevant stage and leave zero project containers or volumes.

| Temporary change to the test fixture | Expected observation |
| --- | --- |
| Change only the event target to the master, keeping the expected hostname as worker | Completed job exits zero. Master-served log reports master and the hostname assertion fails |
| Replace only the UUID printed by the probe with the previous run’s UUID | Hostname matches, but the marker assertion fails |
| Exit the probe with status 7 after printing the correct evidence | Job completion reports 7 and fails the run |
| Prevent the worker daemon from starting after the master starts | Startup expires or reports a terminal startup error. Diagnostics identify both services and report no submission |
| Make the probe sleep beyond the completion deadline while leaving its job timeout longer | Completion times out. Both daemon log tails, the job ID and its last observation appear before teardown |

Inspect diagnostic output for leaked login credentials, session IDs, log tokens and the cluster secret. Validate credential filtering against known fixture values without printing them. See the [command contract](contracts/cluster-test.md) for time bounds and the [data model](data-model.md) for expected observations.

## Repository verification

Run the repository checks in the disposable checkout and retain the results alongside the live cluster result. The unit and build scripts stage separate private installations. Keep the unit installation’s daemon stopped.

```sh
npm run typecheck
npm test
npm run build
```
