# Feature Specification: Migrate Cronicle’s reference unit tests

**Feature branch**: `dev`  
**Created**: 2026-12-30  
**Status**: Draft  
**Input**: Migrate 82 stateful reference scenarios in execution order and prove each functional group still detects an incorrect result.

## User Scenarios & Testing

### User Story 1 - Run the next group against the reference (Priority: P1)

A maintainer ports the next group and can run either suite. Each suite establishes its own state. Within each run, later scenarios can use results established by earlier ones.

**Why this priority**: A scenario that passes using state left behind by the other suite gives the maintainer little evidence about the port.

**Independent test**: Run each command from a clean test installation at an intermediate migration point.

**Acceptance scenarios**

1. **Given** a partial migration, **when** a contributor runs `npm test`, **then** the original pixl-unit suite runs all 82 scenarios.
2. **Given** that same migration, **when** the contributor runs `npm run test:node`, **then** the native suite runs every ported scenario in reference order, including the prerequisites for any shared state.

### User Story 2 - Prove that a wrong expectation fails (Priority: P1)

A reviewer can trace an observed failure in each suite to the same check, including checks whose results arrive after a request returns.

**Why this priority**: Two passing runs can conceal an assertion that the native runner never waited for.

**Independent test**: For a group containing the ping API scenario, use disposable copies to change the expected response status in both suites and compare all three runs below.

**Acceptance scenarios**

1. **Given** correct expectations, **when** both suites run, **then** both pass.
2. **Given** the same deliberately wrong expectation in disposable copies, **when** both suites run again, **then** each fails and identifies the targeted scenario and assertion.
3. **Given** the original expectation restored in each copy, **when** both suites rerun, **then** both pass again. The reviewer can identify the group, the changed expectation and all six outcomes.

### User Story 3 - Switch the default command (Priority: P2)

A contributor can continue using the familiar test command through the transition.

**Why this priority**: The default suite must cover every reference scenario at the point of handover.

**Independent test**: Compare the default command and dependency list at the last incomplete group and after final verification.

**Acceptance scenarios**

1. **Given** one missing scenario or one group without verified results, **when** the migration is reviewed, **then** pixl-unit remains installed and runs by default.
2. **Given** all 82 scenarios ported and every group verified, **when** the switch is made, **then** the default command runs the complete native suite and pixl-unit is removed.

### Edge Cases

- A callback that fires after a test reports success invalidates verification if it contains a required assertion. The scenario must await that result and report its failure.
- If a reference check accepts both numeric zero and the string `"0"` through loose comparison, the native check must accept both. A reference check that distinguishes them must retain that distinction.
- A timeout, setup failure, unrelated exception or failure in an earlier scenario leaves the group unverified, even if both commands exit unsuccessfully.
- A group with only synchronous assertions uses a synchronous target for the deliberate change.

## Requirements

### Functional Requirements

- **FR-001** Preserve [the original suite](../../lib/test.js) unchanged as an independently executable reference throughout migration. Confine deliberate edits to disposable copies.
- **FR-002** Port contiguous functional groups in reference execution order. Map each reference scenario to its native counterpart so that omissions and duplicate coverage are visible. Preserve the setup, state transitions and cleanup on which the checks depend.
- **FR-003** Place native tests under `test/unit/`. Use `node:test`, `node:assert/strict` and async/await directly, without a pixl-unit compatibility layer.
- **FR-004** Preserve what each assertion accepts and rejects, including intentional loose comparisons. Complete each native scenario only after its asynchronous checks have run, with assertion failures attributed to that scenario.
- **FR-005** For each group, run the full reference suite and the growing native suite with correct expectations. In disposable copies, change at least one corresponding expectation in each suite, targeting an asynchronous assertion whenever the group has one. Run both, restore the expectations and rerun both.
- **FR-006** Credit a group only when both baseline runs pass, both changed runs fail at the intended assertion, and both restored runs pass. Record the targeted assertion and results for each group so a reviewer can verify the decision.
- **FR-007** Keep `npm test` on pixl-unit and expose the growing native suite through `npm run test:node` during migration. Switch the default and remove pixl-unit only after all 82 scenarios and every group meet the verification requirements.

## Success Criteria

### Measurable Outcomes

- **SC-001** A reviewer can account for 82 of 82 reference scenarios in the final suite, in execution order, with every original assertion represented.
- **SC-002** Every functional group has six attributable outcomes. Both suites pass before and after the change, and both detect the deliberately wrong result at the selected assertion.
- **SC-003** Every group containing asynchronous assertions demonstrates a failure in one of those assertions.
- **SC-004** At every intermediate stage the default command exercises all 82 reference scenarios. After handover it exercises all 82 native counterparts.

## Assumptions

- The ordered scenario list in the reference suite defines the inventory. Group boundaries can follow related behavior within that order.
- As required by the [project constitution](../../.specify/memory/constitution.md), unit runs use private test installations with the service stopped and builds use a separate installation.
