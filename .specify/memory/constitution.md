<!--
Sync Impact Report
Version change: 1.1.0 → 1.2.0 (expanded distribution and browser verification)
Modified principles: none. Added or removed sections: none.
Modified section: Verification now requires private build and test installations, validation
of packaged asset links with locked production dependencies, and three-engine browser checks.
Deferred items: none.
-->

# Cronicle Classic Constitution

## Core Principles

### I. Maintenance scope

Cronicle Classic is a maintenance fork. Maintainers MUST prioritize security fixes. A proposal
to change runtime behavior MUST identify the security or operational problem it solves for
scheduler users. If it introduces a dependency, service, or configuration option, the proposal
MUST explain why the existing implementation cannot meet that need.

### II. Scheduling and recovery

Scheduler changes MUST preserve the documented event timing rules, including the event timezone
and the intersection of month-day and weekday filters. Cluster changes MUST preserve the active
primary's responsibility for scheduling and assigning jobs. Changes to queues, retries, or
failover MUST account for work already accepted when a worker disconnects or a primary restarts.
Verification MUST distinguish an intended retry or catch-up run from an unintended duplicate.

### III. Server-enforced privileges

The server MUST enforce the applicable privileges and category and server-group restrictions
before performing a protected action. These checks MUST cover API key and user-session access.
A job MUST retain its server-assigned chain restriction through queueing, retries, and execution.
Plugin output MUST NOT start a chain that the server would reject for that job.

### IV. Credential handling

Changes that record who created or modified an object MUST use non-secret identifiers for
attribution. Authentication credentials MUST be excluded from audit entries and diagnostic logs.
Responses that expose events, categories, or job details MUST omit raw API keys, including keys
stored as attribution by older releases. Job log access tokens MUST be checked for expiry and
bound to the intended operation, resource, and destination server.

### V. Interface compatibility

Changes MUST preserve documented API, CLI, configuration, storage, and plugin contracts unless
the change identifies the specific incompatibility and gives affected operators an upgrade path.
Plugins MUST remain usable as executables in any language through the documented line-delimited
JSON protocol on standard input and output. Changes to stored records MUST accept existing
records or provide a migration that operators can apply before the new format is required.

## Verification

Behavior changes MUST be verified through the affected entry point. Bug fixes MUST include a
regression test when the existing suite does not distinguish the faulty behavior from the fix.
For authorization fixes, that test MUST verify both rejection and the absence of the prohibited
side effect.

For code changes, contributors MUST run `npm run typecheck`, `npm test`, and `npm run build`.
The distribution builder writes secrets and changes asset links. Unit tests remove their data
directories. Contributors MUST run the builder and unit tests in separate private installations
and MUST keep the service stopped in the unit-test installation.

Before publishing a distribution, contributors MUST install its locked production dependencies
in a clean copy and verify that its relative asset links resolve within that installation.
Only a distribution that passes validation MAY be published.

Playwright checks for packaging and affected browser workflows MUST run against disposable
copies of the built distribution in Chromium, Firefox, and WebKit. Each engine MUST use its own
copy with isolated storage so the checks exercise the packaged assets and workflows together.

The review MUST record check results and explain any failures or checks that could not run.
Contributors MUST identify mocked outcomes and report any explicitly authorized live verification
separately. For documentation-only changes, contributors MUST verify links, document structure,
and consistency with the behavior described.

## Supporting Guidance

Supporting guidance is maintained in [Node.js guidelines](../../docs/engineering/nodejs-guidelines.md),
[security guidelines](../../docs/engineering/security-guidelines.md), and
[testing guidelines](../../docs/engineering/testing-guidelines.md). These documents and their
external references are advisory; only requirements stated in this constitution are mandatory
under this governance. Guidance MUST NOT override existing principles or introduce new mandatory
policy without the amendment process.

## Governance

Before accepting a change, maintainers MUST check it against the applicable principles and
verification requirements. If the change conflicts with a rule, maintainers MUST resolve the
conflict in the change or approve an amendment before accepting it.

An amendment MUST identify the affected rule, the proposed wording, the reason for the change,
and any transition required for existing work or installations. A project maintainer MUST
approve the amendment. Each amendment MUST update the version and last-amended date and retain
the original ratification date. Use a major version for removing or incompatibly redefining a
rule, a minor version for adding a principle or materially expanding requirements, and a patch
version for clarifications that leave obligations unchanged.

**Version**: 1.2.0 | **Ratified**: 2026-12-20 | **Last Amended**: 2026-12-20
