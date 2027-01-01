# Feature Specification: Enable TypeScript strict mode

**Feature Branch**: `dev`  
**Created**: 2026-12-26  
**Status**: Draft  
**Input**: “I want to enable strict = true for TypeScript and fix all the warnings alerts step by step”

## User Scenarios & Testing

### User Story 1 - Establish the starting point (Priority: P1)

A maintainer needs to see every finding in both projects before choosing the first batch of fixes. The ordinary check runs the root project first and reaches the browser project only when the root check passes.

**Independent test.** Run each project’s check separately with strict mode enabled and compare the results with the migration inventory.

**Acceptance scenarios**

1. **Given** both projects contain findings, **when** a maintainer records the baseline, **then** the inventory identifies each finding by project, file, location and diagnostic code and gives separate totals.
2. **Given** the inventory, **when** a reviewer selects a batch, **then** they can identify its affected files and the findings it aims to resolve.

### User Story 2 - Resolve a reviewable batch (Priority: P2)

A contributor fixes one group of related findings at a time. Reviewers need to verify progress and check that operators can still schedule and run jobs as before.

**Independent test.** Compare both projects’ strict reports before and after a batch and exercise the affected behavior through its normal entry point.

**Acceptance scenarios**

1. **Given** a batch of related findings, **when** the batch is complete, **then** its targeted findings are resolved, the total decreases and neither project gains new findings.
2. **Given** a correction affects how a missing or optional value is handled, **when** the existing workflow receives that value, **then** its documented result, including any rejection, is preserved.

### User Story 3 - Enforce strict checking by default (Priority: P3)

A contributor needs the ordinary project check to catch future strict-mode violations in either project without extra flags.

**Independent test.** Run the ordinary check on the clean migration, then introduce a temporary strict-mode violation in each project separately and repeat the check.

**Acceptance scenarios**

1. **Given** the backlog is clear, **when** a contributor runs `npm run typecheck`, **then** both projects pass with strict mode effective by default.
2. **Given** either project contains a new strict violation, **when** a contributor runs the same command, **then** it fails and identifies the affected file.

### Edge Cases

- A shared declaration change can clear many findings or introduce new ones in another file. Compare individual findings as well as totals across both projects.
- A legacy stored record may omit a field that newer records contain. Verify the existing read path against both forms when correcting affected code.
- A browser-only finding must remain visible in the migration inventory even while the root project still fails.

## Requirements

### Functional Requirements

- **FR-001** Maintainers must be able to reproduce the strict baseline and identify a bounded batch from its inventory.
- **FR-002** Each completed batch must record its scope, findings resolved, remaining count per project and verification results.
- **FR-003** Fixes must retain current type-check coverage, including checked JavaScript. New exclusions, disabled strict checks, diagnostic suppressions or catch-all types used to silence findings cannot count as fixes.
- **FR-004** Batches must preserve documented scheduler, API, CLI, browser, storage and plugin behavior. Contributors must verify affected entry points and follow the project’s existing test and build requirements.
- **FR-005** The final project configuration must set `strict` to `true`, with all strict checks effective in both projects. The ordinary type check must pass on clean code and fail on a new violation in either project.

## Success Criteria

### Measurable Outcomes

- **SC-001** A reviewer can account for every baseline finding in the two project inventories and reproduce each total on the same revision with the same dependencies.
- **SC-002** Every accepted remediation batch resolves its targeted findings and introduces zero new findings across both projects.
- **SC-003** At completion, both projects report zero diagnostics. The ordinary check detects a temporary violation in each of two independent trials.
- **SC-004** At completion, the required test and build checks pass, and affected workflows produce their documented results for supported inputs.

## Assumptions

- “Warnings alerts” means diagnostics from the repository’s TypeScript checks. Dependency audit, lint and runtime alerts have separate sources and fall outside this migration.
- Scope follows the existing root and browser project configurations. The initial strict check on 2026-12-26 reported 2,466 root diagnostics and 527 browser diagnostics. Reconfirm the baseline at the start of implementation.
- Verification uses the repository’s compiler, dependencies and existing project verification requirements. The order and size of batches can follow the findings and their dependencies.
