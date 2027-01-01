# Implementation Plan: Enable TypeScript strict mode

**Git branch** `dev` · **Feature directory** `001-enable-typescript-strict` · **Date** 2026-12-26 · [Specification](spec.md)

## Summary

Keep the ordinary type check usable while clearing 2,993 strict diagnostics. Run strict checks on both projects from the first batch. Enable the inherited default once both inventories are empty.

## Technical Context

Cronicle Classic is a Node.js 26+ scheduler with a browser UI. The locked compiler is TypeScript 7.1.2. The root project uses ES2022, Node16 module resolution, checked JavaScript and no emit. The browser project extends it with legacy script globals, jQuery and Moment Timezone types. Preserve the existing include and exclude patterns, declaration-checking policy and all application interfaces. No runtime storage migration or performance change is planned.

## Constitution Check

| Gate | Before research | After design |
| --- | --- | --- |
| Maintenance scope | Pass. The change addresses contributor verification. | Use existing compiler and tooling. Justify any proposed dependency separately. |
| Scheduling and recovery | Pass. Timing and dispatch semantics are fixed constraints. | Verify affected scheduling, retry, queue and recovery paths, including accepted work and duplicate prevention. |
| Server-enforced privileges | Pass. Existing access rules apply. | Preserve session and API-key checks, category and group limits and server-assigned chain restrictions. Exercise rejection and absence of side effects for authorization fixes. |
| Credential handling | Pass. Existing attribution and token rules apply. | Verify affected response and logging paths omit credentials, including legacy attribution. Preserve operation, resource, destination and expiry checks for log tokens. |
| Interface compatibility | Pass. Existing records and integrations remain supported. | Exercise documented inputs, optional fields, rejection paths, and executable plugin line-delimited JSON when affected. |
| Verification | Pass. The project already provides isolated test and build wrappers. | Apply the batch and final checks in the quickstart. Add regression coverage when existing tests cannot distinguish a fix. Record failures, mocked outcomes and any authorized live checks separately. |

## Project Structure

| Location | Role |
| --- | --- |
| `tsconfig.json`, `tsconfig.browser.json`, `package.json` | Compiler scope, inherited defaults and ordinary check |
| `types/node.d.ts`, `types/browser.d.ts` | Environment-specific declarations |
| `bin/`, `lib/`, `scripts/` | Operational commands, server, unit tests and verification wrappers |
| `htdocs/js/` | Browser globals, worker and page classes |
| `e2e/`, `playwright.config.ts` | Packaged browser workflows and engine selection |

Feature documents include the [research](research.md), [review data model](data-model.md), [type-check contract](contracts/typecheck.md) and [validation guide](quickstart.md).

## Implementation sequence

1. **Capture the inventory (FR-001).** Record revision, compiler, both effective configurations, covered files and complete diagnostic reports. Select a bounded family of findings and state its target before editing.
2. **Type shared boundaries (FR-002, FR-003).** Start with one verified dependency signature or callback family. Use the existing declaration files or local JSDoc as appropriate. Recheck consumers in both projects before expanding scope.
3. **Clear root findings in batches (FR-002–FR-004).** Work through tooling and CLI commands by entry point, then server APIs, scheduler, queue and job handling by workflow. Split the unit harness by test subject alongside the relevant production changes. Confirm absent values and callback error paths against existing behavior.
4. **Clear browser findings in batches (FR-002–FR-004).** Start with shared application and page callbacks, then group individual screens or worker findings by workflow. Reuse precise types across consumers where their runtime contracts match. Verify affected packaged workflows in all three engines.
5. **Enable the default (FR-005).** Once both strict reports are empty, set the root strict option to true and retain browser inheritance. Verify effective strict options, file coverage, ordinary checks, two independent negative trials and the clean final build and tests.

After each remediation batch, apply the comparison and acceptance rules in the contract. If a batch exposes a new finding, resolve it within the batch or narrow the change and rerun. Use the refreshed inventory to choose the next scope.
