The baseline reports are indexed by project filename and compiler location. Each header starts an occurrence and subsequent indented lines belong to that occurrence. Both independent reruns matched their saved reports byte for byte and returned the same statuses. The totals match the planning revision (2,466 root and 527 browser).

The first T006 batch targets the root TS7016 at lib/engine.js(134,11). The installed uncatch module forwards exceptions and arbitrary rejection reasons to the same event listener. Describe that registration in types/node.d.ts.

The uncatch batch cleared exactly the selected diagnostic. All other report bytes matched (2,465 root, 527 browser, no introduced findings). Project file coverage and compiler options stayed the same. The ordinary check and staged build passed. The sandbox denied a loopback bind on the first unit run. The isolated retry passed all 76 tests and 1,546 assertions. With logging and job cancellation mocked, the actual installed event emitter delivered an Error, a string and an undefined reason to Engine.emergencyShutdown. All three produced the expected log message and invoked cancellation.

The next T006 batch targets the UglifyJS dependency in bin/build-tools.js at (17,24), TS7016. Its default minify call consumes JavaScript source strings and returns code on success or an error on failure. The bundler also builds an array of string paths in a replacement callback. Give that array its element type where it originates.

UglifyJS verification is blocked at the optional minification entry point. The strict comparison removed exactly five root findings (TS7016 on line 17, TS7034 on 231 and TS7005 on 239, 249 and 255). Every survivor matched byte for byte after accounting for the inserted comment. Root has 2,460 findings and browser 527. The ordinary check passed, the private unit wrapper passed 76 tests with 1,546 assertions, and all 12 packaged Playwright cases passed across Chromium, Firefox and WebKit. The build initially failed to find COMBINE_SCRIPT and passed on retry. The default distribution disables minification.

A valid one-file JavaScript fixture passed to bundleCompress with uglify enabled produced “Failed to bundle script: Uglify failure”. The identical fixture failed against the original build-tools.js from b38a97a with the same dependencies. The bundler passes filenames to minify, whose string-array inputs are source text. The type-only change preserves the failure. Repairing this optional runtime behavior would expand the planned compatibility-preserving migration. T006 is open pending a decision on the scope of that repair.

The maintainer approved the optional minification repair. The new unit regression failed on the previous bundler and passed once bundleCompress supplied the source text of each asset in HTML order. It executes the generated JavaScript, checks removal of a source comment, and verifies the replacement script tag. Separate checks exercised missing input and malformed JavaScript. Both reported an error through the callback before writing the bundle or rewriting the HTML.

The UglifyJS batch passes. The ordinary type check, distribution build, all 77 unit tests (1,550 assertions), and all 12 packaged tests across Chromium, Firefox and WebKit succeeded. Full strict reports in uglify-fix match the preceding reports after line shifts, with 2,460 root and 527 browser findings. T006 remains open for its other dependency families.

The next T006 batch targets the single TS7016 for netmask at lib/discovery.js(7,23). The installed constructor accepts a CIDR string and assigns an undefined broadcast for /31 and /32.

The netmask batch passed. Exactly the selected root finding cleared. The other 2,459 root and 527 browser occurrences matched byte for byte. The ordinary type check, private build and all 77 unit tests passed (1,550 assertions). The actual discovery method returned the expected broadcast for a /24 and the existing fallback for /31, /32 and missing masks using mocked interface data.

The mail batch targets both pixl-mail imports and the err/raw_email callback parameters at lib/job.js:1543 and lib/scheduler.js:301. Both callers use the three-argument template form. A file read failure supplies only an error, template validation supplies the rendered text, and nodemailer completion supplies the rendered text on success or transport failure.

The mail batch removed exactly six target findings. All remaining report bytes matched (2,453 root, 527 browser). Ordinary typecheck, private build and all 77 unit tests passed. The scheduler entry point logged a missing template with absent rendered text and incremented the success count after rendering through the Nodemailer stream transport. Delivery was in memory.

The async batch targets the 18 TS7016 imports and the callback parameters those imports contextually type. The installed v2 implementation uses synchronous whilst predicates and an assignable queue drain callback. Check the matching v2 declaration package before introducing local copies of its overloads.

Async verification passed. The pinned development dependency supplies v2 callback contracts absent from the runtime package. The local ensureAsync overload preserves argument tuples as verified from its implementation. The build and storage dispatchers separate the operation name from its arguments. The repair path uses its original STOP/BAD sentinels. Source changes around callbacks account for shifted locations. Comparing diagnostic multiplicity by project, path, code and message found 203 removals and no additions. Remaining totals are 2,250 root and 527 browser. The ordinary check and staged build passed, as did 77 unit tests and 12 packaged browser tests. In a separate temporary distribution, storage setup and dry-run repair passed, reporting zero repairs. The sandbox denied interface enumeration on the first storage setup attempt.

The performance batch targets TS7016 at bin/test-plugin.js:8 and the two TS7006 parameters on its random metric generator at line 87. The runtime exposes numeric elapsed values and serializes completed metrics to a query string.

The perf batch cleared its three targets with no introduced findings (2,247 root and 527 browser). Ordinary typecheck, unit (77 passing) and distribution build passed. The test plugin ran from stdin for both Success and Failure. Its completion records carried the expected codes and included the scale, total elapsed time and sample metric.

The JSON stream batch targets the five pixl-json-stream imports and their json, text and error listeners in the three bundled plugins, detached runner and server job manager. Model separate reader/writer pipes, plugin-specific job parameters, text including its newline, and the optional offending input on a parse error.

The JSON stream batch resolved 23 findings with no additions. Both reports retained 2,224 root and 527 browser occurrences. The ordinary check, build and 77 unit tests passed. A standalone shell job reported 25% progress, logged ordinary and malformed JSON lines, and returned its exit code. The URL plugin rejected a missing URL. The test plugin accepted a string duration, and a detached child produced the expected progress, exit code and completion file.

The request batch targets both pixl-request imports and the request callback/output record in bin/url-plugin.js. Inspect the buffered request path for the success tuple, early failure without response or buffer, HTTP status errors, timing data and headers.

The HTTP request batch cleared all 17 targets, with no additions. Remaining totals are 2,207 root and 527 browser. Ordinary typecheck, isolated build and 77 unit tests passed. Real loopback requests verified header and body substitutions, a missing POST body, JSON chain data, timing metrics, a 404, both content matching rules and a refused connection. The first refusal check incorrectly expected ECONNREFUSED. The installed transport wraps it in an Error whose descriptive message contains Connection Refused, and the plugin returns code 1. The corrected test passed.

The tools batch targets the pixl-tools missing-module diagnostics and contextual types for its file-search callbacks. Model the consumed utility surface from the installed implementation, including missing search/account results, right-biased merges, and the two glob completion forms.

The tools batch cleared 57 occurrences with no introduced findings (2,150 root and 527 browser). Ordinary typecheck and distribution build passed, Playwright recorded a pass in all three projects, and the isolated unit retry passed 77 tests and 1,550 assertions. The first unit invocation was blocked by the approval service limit.

The logger batch targets the three pixl-logger imports and the arguments of the two CLI logging adapters. The installed logger applies a numeric debug threshold, merges named log columns and accepts optional structured data. Verify through the test plugin and CLI loggers.

The logger batch cleared 17 occurrences with no additions (2,133 root and 527 browser). Ordinary typecheck, private build and all 77 unit tests passed. A standalone plugin run wrote the configured hostname and success message to its private log. Disposable installations exercised the migration CLI’s missing NewStorage diagnostic and the repair CLI’s startup logging.

The CLI argument batch targets the pixl-args import in bin/storage-cli.js and both pixl-cli imports in storage-migrate and storage-repair. Both packages use the same array of command-line strings and support repeated options and numeric conversion. Keep defaults and option truthiness compatible.

Before accepting the CLI flags batch, the required build failed twice because copyFile advanced the series on input end, before the next stage could read the destination. The same completion issue affects compressFile. Target these two T007 callbacks as a build prerequisite. A copyCompress regression reading the gzip from its completion callback failed with unexpected end of file on the original code.

The CLI argument batch cleared 31 occurrences and the copy/gzip correction cleared a further nine. Neither introduced a finding. Root now has 2,093 occurrences and browser has 527. The focused gzip check passed after the stream fix. Eight consecutive staged builds and the final build after declaration placement passed. The ordinary typecheck, 78 unit tests (1,552 assertions) and 12 packaged browser cases passed. Storage setup, quiet get and the dry_run alias ran successfully in disposable storage.

The timezone batch targets the jstimezonedetect import at lib/engine.js:9. Use the same package declaration for the corresponding browser global. Its detector prefers Intl and falls back to a lookup table; missing lookup entries can leave the name undefined.

The timezone batch cleared one root import with no additions (2,092 root and 527 browser). Ordinary typecheck, isolated build, 78 unit tests and all 12 packaged browser tests passed. The master transition selected America/New_York with that TZ environment and mocked cluster/storage startup.

The sanitizer batch targets TS7016 at lib/job.js:12. The checked caller passes report markup and optional configured HTML rules, with explicit tag and attribute allowlists in its fallback.

The sanitizer batch removed the selected root diagnostic with zero additions (2,091 root and 527 browser). Ordinary typecheck, private build and all 78 unit tests passed. The job output handler preserved benign inline markup under its defaults and applied a custom tag allowlist with a mock configuration provider.

The component registration batch targets the shared server base and its web, API and user component class imports. These constructors are passed to PixlServer during startup. The user component also supplies its requireParams method to the chain test fixture.

The component registration declarations cleared eight imports without introducing findings (2,083 root and 527 browser). Ordinary typecheck, isolated build and 78 unit tests passed, including startup, API dispatch and session tests with the installed components.

The storage batch targets both Storage component imports, three standalone imports, and their CLI callback consumers. The CLI passes positional keys directly from commands.shift(). Verify existing missing-key outcomes on isolated records before typing these calls.

Storage validation found an existing data-loss case. In a disposable packaged installation, a record explicitly written under the literal key "undefined" was readable. Running bin/storage-cli.js delete with no positional key returned status 0 and deleted that record. A subsequent explicit get returned status 1. Storage.normalizeKey coerces its argument to a string. Rejecting omitted operands before dispatch would change the observed CLI behavior, while an explicit literal key can remain supported. No operator data was used. The storage batch remains open pending compatibility review.

The CLI now rejects a missing key before opening storage. The new isolated regression failed against the earlier CLI and passed with the guard. It verifies that a record explicitly named "undefined" survives the omitted-key command and remains available for explicit deletion. The ordinary typecheck, production build and all 79 unit tests passed (1,556 assertions). The strict inventory remains at 2,083 root and 527 browser diagnostics.

The storage package and standalone constructor declarations cleared five import findings and typed their CLI callers. The storage-key and storage snapshots show 47 root findings resolved, zero introduced and all 527 browser findings retained. The remaining root count is 2,036. The ordinary typecheck, production build and all 79 unit tests passed. A disposable packaged installation exercised setup, list_get, list_info and export and returned status 1 for a missing list.

The next batch targets the two pixl-server constructor imports, including the configuration override receiver used during normal startup.

Both server imports cleared. The storage and server snapshots differ by exactly those two findings. Root has 2,034 and browser 527. Ordinary typecheck, production build, all 79 unit tests and 12 packaged browser cases passed, including startup with isolated configuration overrides.

The next batch covers file paths, modes, glob operations and completion callbacks shared by build-tools and the private installation wrappers. The wrappers pass string paths to stage and configureTestServer. The build runner supplies paths and an async.series-compatible callback to the file actions.

The next build action batch targets the bundler and generated secret config action. The options come from sample_conf/setup.json. Optional minification is also exercised through the two-file unit fixture.

The server and build-files snapshots show 28 root diagnostics cleared without additions. Both wrapper files and the selected filesystem actions cleared. Ordinary typecheck, production build, all 79 unit tests and 12 packaged browser cases passed.

A printMessage followed by an additional action in async.series printed its text and exited without invoking either the next step or the build completion callback. The maintainer approved fixing this behavior and adding regression coverage. Exercise it through the real build runner with a message followed by an action with an observable result.

The build-files and build-options snapshots show four more root findings cleared and zero introduced. The ordinary typecheck, production build and all 79 unit tests passed. Missing and malformed minification inputs reported errors without modifying the HTML or creating a bundle. In the first browser run WebKit canceled a reload in the logout test and 11 of 12 cases passed. The full packaged suite passed on the next run after the printMessage repair.

The build runner regression failed before the printMessage fix: it printed the message, skipped the following copy and exited successfully without completing the series. Passing the series callback to stdout.write satisfied all three assertions in the isolated runner. The build-message snapshot cleared the two printMessage parameter findings without additions, leaving 2,000 root and 527 browser diagnostics. Ordinary typecheck, production build, all 80 unit tests (1,559 assertions) and all 12 packaged browser cases passed.

The installer batch targets the remaining diagnostics in bin/install.js and the addToServerStartup build helper. Check optional unit file handling, privilege and filesystem failures, release selection, and legacy config migration using isolated installer inputs and mocked host commands.

The installer snapshot clears all 28 targeted findings without introducing any, leaving 1,972 root and 527 browser. The ordinary typecheck, production build, 80 unit tests and all 12 packaged browser cases passed. In a disposable bootstrap copy with local installation paths and mocked external commands, fresh installation forwarded the custom unit path and selected the requested release. Legacy upgrade preserved a large numeric literal and removed the default client title. Old versions, non-root UID, missing unit operands, missing releases and malformed PID files all returned the expected failures. The startup helper reported an absent init directory. T007 is complete.

The next batch targets the remaining storage-cli diagnostics in network and environment discovery, UID switching, editor selection and optional import/export filenames.

The storage-cli snapshot cleared all 14 remaining storage-cli diagnostics without additions, leaving 1,958 root and 527 browser. Ordinary typecheck, production build and all 80 unit tests passed. A disposable packaged installation exercised setup, list reads, import and export with files and streams, a no-change editor, missing EDITOR and a missing list.

Both storage-repair and storage-migrate write and delete a fixed probe key even during --dryrun. In a separate disposable installation each returned status 0 and deleted a pre-existing test/test1 marker from the repair source or migration destination, respectively. Awaiting a scope decision on the behavioral repair.

The changelog batch targets the commit-header read at bin/changelog.js:49. Exercise empty commit ranges, version bodies and no-tag errors in a disposable repository using debug mode.

The changelog diagnostic cleared with zero additions, leaving 1,957 root and 527 browser. A disposable tagged repository exercised a commit with a body, an empty tag range and the no-tag error. Typecheck, production build and all 80 unit tests passed.

The maintainer approved fixing both maintenance write probes. The regression failed before the repair in all four cases. Both live and dry commands deleted the existing record. Both dry commands issued storage mutations, and both live commands reused the fixed key. Verify both tools against isolated filesystem storage and inspect storage transactions as well as record contents.

Both tools now skip the write probe during dry runs and use a UUID-based key during live runs. The same four-case regression passed after the repair. The transaction logs showed no dry-run writes or deletions, and live runs deleted the matching temporary keys. The original record remained readable in every case. Injected write and delete errors reached the probe callback. The storage-probes snapshot cleared six root findings with zero additions, leaving 1,951 root and 527 browser. Typecheck, production build, all 81 unit tests (1,578 assertions) and 12 packaged browser cases passed.

The migration-command batch targets the remaining storage-migrate diagnostics. Exercise ordered startup, queued JSON and binary copies, list-page enumeration and completion in isolated stores.

The repair batch targets the remaining diagnostics in bin/storage-repair.js. Verify missing optional lists, damaged pages, dry-run counts and live rebuilds against disposable storage. Check the installed list methods before typing the repair path.

The migration snapshot cleared all 71 storage-migrate diagnostics without additions. Typecheck, production build and 81 unit tests passed. A disposable completed job stayed absent from the destination in dry mode. Live migration copied its JSON and all bytes of its binary log. The repair snapshot cleared the 73 remaining storage-repair diagnostics without additions. Its ordinary typecheck, production build and 81 unit tests also passed.

A simulated read failure during the old rebuild deleted valid records. The maintainer approved reading the entire list before deletion and a regression. The two-page test failed against the earlier implementation. With the fix, an EIO on the second page leaves both pages and the header intact and reports the cause with exit status 1. A separate disposable run verified dry-run reporting, a successful live rebuild and recovery of an empty list with a missing page. The repair-read snapshot retains 1,807 root and 527 browser diagnostics with no additions. Typecheck, production build and 81 unit tests (1,585 assertions) passed. T008 is complete.

All 12 packaged browser cases passed on a full rerun. The first run passed 11 cases; WebKit canceled the reload in the logout test.

The plugin runner batch targets the remaining detached command arguments, timers, shell completion report and test-plugin memory buffer. Exercise child completion and the JSON protocol through the executables.

The log helper batch targets formatter inputs, captured offsets, streamed chunks and credential method parameters. Check byte preservation across chunk boundaries, formatting, and scoped token behavior through existing unit tests.

The runners snapshot cleared 15 root diagnostics and introduced none. Ordinary typecheck, distribution build and 81 unit tests passed. A standalone shell plugin job emitted progress, an exit code of 3 and a stderr report. The detached runner preserved a quoted argument and produced a complete JSON queue record.

The unit-context batch targets implicit test arguments and the suite receiver in lib/test.js. pixl-unit calls each test with the suite as its receiver and the assertion object as its argument. Fields shared across test steps are optional until their fixtures are created.

The browser callback batch targets app.confirm and app.api.post success and error callbacks. pixl-webapp calls confirm handlers with a boolean, invokes success handlers with one decoded response, and passes errors with a code and description to the optional error handler.

The browser timing batch targets the shared schedule formatter and crontab parser in app.js and the calendar predicate in home-worker.js. Verify integer ranges, aliases, wraparound and timezone formatting.

The log helper batch cleared 22 root diagnostics. The one-byte stream fixture preserved UTF-8 and formatted a split timestamp. Unit-context cleared another 171 root diagnostics. Each passed typecheck, production build and 81 unit tests. The browser callbacks cleared 75 diagnostics, and account and administration pages cleared 159 more. The integrated pages passed typecheck, production build, all 81 unit tests and all 12 packaged browser cases. Both strict reports for account-screens retain 1,599 root and 293 browser diagnostics with zero additions.

The timing snapshot cleared 46 browser occurrences. Both strict reports gained zero findings. Ordinary typecheck, build, 81 unit tests and 12 packaged browser cases passed. The browser base batch targets the remaining app.js and Base.class.js diagnostics in navigation, session and configuration callbacks, controls and display helpers.

The browser-base snapshot cleared 67 browser diagnostics, leaving 180 browser and 1,599 root findings with zero additions. Typecheck, build, 81 unit tests (1,585 assertions) and all 12 packaged browser cases passed. The dashboard batch targets the 24 Home.class.js diagnostics in upcoming events, queued events, job rows and dashboard update callbacks.

The history batch targets all 38 diagnostics in History.class.js, covering paginated job records, routes, chart series and Chart.js callback inputs.

Dashboard cleared 24 browser diagnostics with zero additions. Typecheck, build, 81 unit tests and all 12 packaged cases passed. The job log batch targets the live watcher, URL callbacks, navigation and notification controls in JobDetails.class.js.

History cleared all 38 History.class.js findings and one schedule-history response finding (117 browser and 1,599 root remaining), with no additions. Typecheck, build, 81 unit tests and 12 packaged cases passed. The schedule batch targets the remaining Schedule.class.js findings in navigation, event actions, grouping and the timing editor.

Job-log cleared 35 browser findings with zero additions and passed typecheck, build, 81 unit tests and 12 packaged cases. The archive batch targets the six residual JobDetails findings in archived job responses, report formatters and live progress.

Schedule cleared 76 browser findings with zero additions. Typecheck, build, 81 unit tests and all 12 packaged cases passed. The discovery batch targets ten UDP and interface diagnostics in lib/discovery.js plus the platform-dependent UID check in lib/main.js.

Archive cleared the last six browser diagnostics. Both ordinary checks, the production build, all 81 unit tests and all 12 packaged cases passed. The scheduler queue batch targets queue inputs, persisted queue counts, queue list reads and completion callbacks, and minute and timezone arguments in lib/scheduler.js and lib/queue.js.

Discovery cleared 11 root findings (1,588 root, zero browser) with zero additions and passed typecheck, unit and build. The session batch targets the shared loadSession callback and its consumers in the API modules. Storage errors return an Error and two null values. Successful sessions identify a user account or an API key.

Scheduler-queues cleared 39 root findings, leaving 1,549 root and zero browser. Both reports gained zero findings, and typecheck, build and all 81 unit tests passed. The administration storage batch targets reads, updates and deletions in the category, plugin, API key and group handlers. Check empty lists, missing records and successful mutation results against the installed list implementation.

The session batch cleared 140 root findings, leaving 1,409 root and zero browser. Both reports gained zero findings, and typecheck, build and all 81 unit tests passed. The administration API batch targets the remaining method parameters and response callbacks in the group, category, plugin and API key handlers.

Administration storage cleared 40 root findings; administration endpoints cleared 36 more. Both snapshots gained zero findings, leaving 1,333 root and zero browser. Both batches passed typecheck, unit and build. The unit storage batch targets the shared storage fixture and callbacks for stored records in lib/test.js.

Unit-storage cleared 129 root findings, leaving 1,204 root and zero browser. Both reports gained zero findings, and typecheck, build and all 81 unit tests passed. The unit-server batch targets the shared server fixture in lib/test.js, startup-time component fields, and transport request options.

Unit-server cleared 37 root findings with zero additions, leaving 1,167 root and zero browser. Typecheck, build and all 81 unit tests passed. The API helper batch targets validation, privilege and visibility helpers, audit context and response signatures in lib/api.js.

The scheduler notification batch targets remaining scheduler state, web hook, email and chain lookup callbacks. Verify job execution and failure notification through the unit suite.

API helpers cleared 74 root diagnostics, leaving 1,093 root and zero browser. Both reports gained zero findings; typecheck, build and all 81 unit tests passed. The engine lifecycle batch targets startup, eligibility, failover, maintenance and shutdown callbacks, including interfaces for local IDs and peer health.

Scheduler-notifications cleared 17 root findings, leaving 1,076 root and zero browser. All 81 unit tests passed. The ordinary compiler needed an explicit HTTP response type on the error path, which was corrected during integrated communication verification. The engine client-data batch targets the remaining socket update, login, activity and config handler inputs.

Engine-lifecycle cleared 56 root diagnostics with no additions. The communication batch targets the lib/comm.js peer, transport, event callback and server listing diagnostics. Verify socket lifecycle and master eligibility through the unit suite.

Engine-client-data cleared 22 root findings and communication cleared 34, leaving 964 root and zero browser. The integrated ordinary typecheck and build passed. The cluster API batch targets the remaining 30 endpoint and service callback parameters in lib/api/admin.js.

The event storage batch targets storage reads, writes, callback results and optional queue and job response fields in lib/api/event.js. The integrated communication unit run passed all 81 tests.

Cluster-api cleared 30 root findings with zero additions. A delayed schedule read previously let enable return success before storage failed. The isolated regression failed before the fix and passed afterward, with 82 tests and 1,589 assertions. Typecheck and build passed. The event request batch targets the nine event endpoints and their request and response contracts.

Event-storage cleared 43 root findings with zero additions and passed typecheck, build and 82 unit tests. The job API batch targets the remaining method and callback parameters, stream headers and watch lookup in lib/api/job.js.

Event-api cleared 18 root findings and job-api cleared 49. Both passed typecheck, build and all 82 tests with zero new strict diagnostics. The resource monitoring and log watcher batch targets the process table, monitor callback, socket input and asynchronous file descriptor lifecycle in lib/job.js.

The job control batch targets server selection and usage maps, lookup, update, abort and rewind arguments, and the callback boundaries for storing and fetching logs.

Job-monitor cleared 29 root findings with zero additions and passed typecheck, build and all 82 tests. The job dispatch batch targets loaded scheduling resources, the queue callback, storage tasks and job start and completion web hook responses.

Job-control cleared 31 root findings with zero additions and passed typecheck, build and all 82 tests. The local execution batch targets child process options, descriptors, parameters, completion messages and detached updates.

Job-dispatch cleared 47 root findings with zero additions and passed typecheck, build and all 82 tests. The completion batch targets the remaining launch, retry, completion and shutdown rerun contracts in lib/job.js.

Job-local cleared 18 root findings with zero additions and passed typecheck, build and all 82 tests. The queue fixture batch targets the disposable configuration, process identity, spawn observation, job file and cleanup state in lib/test-queue.js.

Job-completion cleared nine root findings. Queue-fixture cleared 26 more. Both batches gained zero findings, passed typecheck, build and all 82 tests. The standalone HTTP assertion batch targets direct unit checks of authentication, configuration, creation, mutation, listing and job status responses. Keep transport failure distinct from an application error returned with HTTP 200.

The HTTP transport batch targets the shared pixl-request fixture, its JSON and buffered methods, the remaining nested response callbacks and poll results in lib/test.js. Check the three- and four-argument JSON forms and preserve cleanup through async callbacks.

Http-direct cleared 129 root findings and passed typecheck, build and all 82 tests. Http-transport cleared another 132, leaving 403 root and zero browser. Both reports gained zero findings. The unit communication batch targets the outgoing mock client, in-memory socket handlers, test clock, configuration lookup and email limit callbacks in lib/test.js.

The unit API fixture batch targets session transport maps, activity attribution, captured launch arguments, bootstrap results and socket visibility payloads. Check the original assertions with the ordinary isolated suite.

Http-transport passed all 82 tests. Unit-communication cleared 76 root findings and passed typecheck, build and all 82 tests. The history and scheduler fixture batch targets the remaining method callback and result diagnostics in lib/test.js outside the engine reference.

Unit-api-fixtures cleared 84 root findings with zero additions and passed typecheck, build and all 82 tests. The chain fixture batch targets the in-memory lists, capture arrays, user identity and callback contracts in lib/test-chain.js.

Unit-history cleared 22 root findings with zero additions and passed typecheck, build and all 82 tests. The shared class batch targets the remaining pixl-class imports, mixin composition, service state and the engine reference in lib/test.js. Verify actual inherited and mixed-in members against the installed class factory.

The callback adapter batch targeted the TS2345 findings at the list trim in lib/engine.js and scheduled dispatch in lib/scheduler.js. The iterators consume the error argument. Compare callback-input with callback-adapters. All 105 surviving root occurrences match exactly and the browser report stays empty. The private unit wrapper passed all 82 tests (1,589 assertions) and the distribution build passed. The ordinary type check failed with 78 diagnostics across lib/api/job.js, lib/job.js and the three server test files. See callback-adapters/ordinary-typecheck.txt. T006 remains open because the ordinary verification gate failed.

### Shared server declarations and callers

The integrated shared-class batch resolved all 105 root occurrences from `callback-adapters`. The two independent reports in `shared-class-final` have no surviving or introduced occurrences. The browser stayed at zero. This batch ties together dependency return types, local and queued jobs, socket interfaces and fixtures for the real engine methods. The ordinary check passed, the private unit wrapper passed all 82 tests with 1,589 assertions, and the distribution build passed. Chain fixture storage and process launch are simulated. The suite also exercises disposable filesystem storage, real daemon HTTP requests and a local detached helper.

### Default enforcement

The `enforcement` directory records the uncommitted source snapshot on top of the revision in `revision`. Both disposable copies used the inputs in `source.sha256` and the installed locked dependencies. The first clean-copy attempt found a missing generated `conf/setup.json` (TS2307). A declaration now describes that installation file from the shipped setup template. The CLI continues to read the installed file at runtime.

The root sets `strict` and the browser inherits it. Both effective configurations retain checked JavaScript and no emit, with no strict-family option disabled. The root retained all 296 original compiler inputs and now checks 307. The browser retained all 110 and now checks 111. Each disposable copy passed the ordinary check before and after its single TS7006 failure trial. The trial logs and exit statuses are in `enforcement`.

Final verification passed the ordinary type check, 82 unit tests (1,589 assertions), the distribution build and all 12 packaged Playwright tests. Each of Chromium, Firefox and WebKit exercised invalid login, dashboard and logout, event creation through execution and deletion, and duplicate plugin parameter validation against a disposable server. The unit wrapper ran as a regular user, so its root-only ownership checks did not execute.
