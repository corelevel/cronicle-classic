# Strict migration validation

Use Bash in the repository root with Node.js 26 or newer. In a clean development checkout, install the locked dependencies with `npm ci` as a regular user. Browser checks also need the Playwright browser binaries and their host libraries.

## Capture a snapshot

Run this block before and after each batch, keeping both output directories. It invokes the installed compiler independently for each project. During migration a diagnostic exit is expected. Check each log for setup failures before interpreting its count.

```bash
(
  set -eu
  report_dir=$(mktemp -d)
  echo "Snapshot saved in $report_dir"
  git rev-parse HEAD > "$report_dir/revision"
  git status --short > "$report_dir/worktree"
  node_modules/.bin/tsc --version > "$report_dir/compiler"
  for project in tsconfig.json tsconfig.browser.json; do
    prefix="$report_dir/$project"
    node_modules/.bin/tsc -p "$project" --showConfig > "$prefix.config"
    node_modules/.bin/tsc -p "$project" --strict --listFilesOnly > "$prefix.files"
    status=0
    node_modules/.bin/tsc -p "$project" --strict --noEmit --pretty false > "$prefix.log" 2>&1 || status=$?
    echo "$status" > "$prefix.status"
    count=$(awk '/(^|: )error TS[0-9]+:/ {n++} END {print n+0}' "$prefix.log")
    echo "$project  exit=$status  diagnostics=$count"
  done
)
```

At the planning revision, expect 2,466 root and 527 browser diagnostics. Identify the target findings from the logs. After editing, compare the two file lists and reports per project with `diff -u` and inspect the source diff for moved lines. Document each resolved or introduced finding and the remaining totals using the [review data model](data-model.md). A drop in the count alone does not establish that the batch passes.

## Verify the affected workflow

```bash
npm run typecheck
npm test
npm run build
```

Expect all three commands to succeed. The unit wrapper creates a private test installation with the service initially stopped. The builder stages a separate installation and writes a validated distribution to `dist/`. Use the project wrappers for these checks.

After building, run the packaged workflow tests when browser or packaging behavior is affected.

```bash
npx playwright install chromium firefox webkit
npx playwright test --project=chromium --project=firefox --project=webkit
```

Expect each engine to pass against its own disposable installation and storage. For an affected entry point beyond existing coverage, exercise representative valid, missing-value and rejection cases as applicable. Before publishing, also validate relative asset links in a clean distribution copy installed with locked production dependencies, as described in [Development](../../docs/Development.md).

## Verify final enforcement

Both strict reports must show zero diagnostics and successful exits. Inspect both saved effective configurations for `strict: true` without strict subflags disabled. Compare coverage with the original snapshot. Then run the following in a disposable checkout with dependencies installed. Each probe must fail with TS7006 in the newly added file. The ordinary check must pass before and after the trials.

```bash
(
  set -eu
  npm run typecheck
  log=$(mktemp)
  probe=''
  trap 'rm -f -- "$log"; if [ -n "$probe" ]; then rm -f -- "$probe"; fi' EXIT
  for dir in scripts htdocs/js; do
    probe=$(mktemp "$dir/strict-probe-XXXXXXXX.js")
    printf '%s\n' 'function strictModeProbe(value) { return value; }' > "$probe"
    if npm run typecheck > "$log" 2>&1; then
      echo "Expected the check to reject $probe" >&2
      exit 1
    fi
    grep -F "$probe(" "$log" | grep -F 'TS7006'
    rm -- "$probe"
    probe=''
  done
  npm run typecheck
)
```

Record the results with the clean test and build outcomes and any applicable browser verification.
