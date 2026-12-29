# Contributor type-check contract

| Entry point | Inputs and observable result |
| --- | --- |
| Migration check | From the repository root, run the installed compiler separately for each existing configuration with strict checking and no emit. Capture both exit statuses and complete output even if the first fails. A compiler failure or unavailable input invalidates the run. |
| Batch review | Compare individual occurrences for both projects and review the source diff. Preserve every previously checked source file and the effective strict family. Document any file move. Reject new suppressions, blanket declarations or catch-all types added to silence findings. |
| Ordinary check | After cutover, `npm run typecheck` succeeds on the clean checkout. A new violation in either project alone produces a nonzero exit and identifies the file. The command can stop on the first failing project. |

Runtime compatibility is part of batch acceptance. Check an affected server API or CLI through its documented entry point, including optional input and permission failures where relevant. Preserve existing config and storage formats, command results, browser behavior and plugin input/output. A correction that requires an observable change needs its own documented operational justification and compatibility review.
