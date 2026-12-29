# Migration review data

These records describe review evidence. Contributors can attach reports to a change or save them with its review notes.

| Record | Fields | Relationships and validation |
| --- | --- | --- |
| Snapshot | Source revision and local changes, compiler version, lockfile revision, effective configurations, covered file lists, reports and exit statuses | One report per project at the same source state. Record initialization or compiler failures explicitly. An absent report cannot represent zero. |
| Finding | Project, repository-relative path, line, column, diagnostic code and full message | One occurrence per diagnostic header in a snapshot. Preserve continuation text and identical occurrences. Retain project-wide diagnostics even if they have no location. |
| Batch | Scope, target findings, before and after snapshots, resolved, surviving and introduced findings, both remaining counts, verification commands and results | Reviewers match survivors using file, code, message and nearby source across edits. Count multiplicity and explain ambiguous matches or deliberately moved files. |
| Enforcement result | Effective strict settings, file coverage comparison, clean exit statuses, per-project failure trials and restored clean result | Recorded after both project inventories reach zero. Each trial starts from the same clean state. |

A proposed batch becomes verified when all targets are resolved, its combined count falls, both projects have zero introduced findings and required behavior checks pass. A failed gate returns the batch to remediation. Reviewers retain the starting inventory and each accepted batch, so they can trace progress even when one correction removes findings in several files.
