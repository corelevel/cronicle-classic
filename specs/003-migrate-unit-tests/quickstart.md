# Verify the native unit suite

Both `npm test` and `npm run test:node` run the same 82 scenarios in reference order. Each invocation stages a private installation. See the [command contract](contracts/test-commands.md) for details.

Use Node 26 or later and npm on a host that can bind loopback ports and launch local job processes. From the root of a clean checkout, run the following checks.

```bash
CRONICLE_BOOTSTRAP_INSTALL=1 npm ci
npm run typecheck
npm test
npm run test:node
npm run build
```

Each test run should report 82 passes with zero failures, cancellations or skips. Check that `npm ls pixl-unit --all` reports an empty tree. npm can return a nonzero exit code when the requested package is absent.

## Historical parity checks

Before retirement, each group ran on both runners with the original expectations, a deliberately wrong expectation and the restored expectations. The [parity record](parity.md) lists the targeted assertions and all six outcomes per group.
