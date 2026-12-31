# Contributor test commands

| Command | Runner |
| --- | --- |
| `npm test` | All 82 native entries in reference order (`node:test`) |
| `npm run test:node` | Same native suite as the default (`node:test`) |

Both commands start at the repository root, stage a fresh private installation and propagate the runner’s exit status as success or failure. A passing run executes all 82 scenarios in reference order. The native report names each scenario and identifies the scenario and check when an assertion fails.

Each command must work as the first command run. The test server, storage, session, queue, job logs and listener belong to that invocation. Preserve the launcher’s loopback setup, environment filtering, and cleanup on failure. Keep the service stopped in the unit installation.

`pixl-unit` and `npm run test:reference` were retired after all 82 scenarios reconciled and all 12 groups passed six-run verification. See the [parity record](../parity.md) for the recorded results.
