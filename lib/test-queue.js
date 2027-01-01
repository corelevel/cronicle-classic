// Private queue and detached plugin regression tests.
// Run with the normal suite, or in a disposable Linux container as root to also
// exercise real access checks between the daemon and an unprivileged account.

var assert = require('assert');
var cp = require('child_process');
var fs = require('fs');
var os = require('os');
var path = require('path');
var Class = require('pixl-class');
var Tools = require('pixl-tools');
var Engine = require('./engine.js');
const { localJob } = require('./test-fixtures');
var App = Class.create({ __mixins: [require('./job.js'), require('./queue.js')] });

/** @param {import("./test").UnitTest} test */
module.exports = function testPrivateQueue(test) {
	async function run() {
		var temp_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cronicle-private-queue-'));
		var queue_dir = path.join(temp_dir, 'queue');
		/** @type {Record<string, string | undefined>} */
		var config = { log_dir: temp_dir, queue_dir: queue_dir };
		var stop = new Error('Stop after directory setup');
		/** @type {{helper?: import('child_process').ChildProcess, temp_file?: string}} */
		const handoff = {};
		assert(process.getuid, 'POSIX credentials required');
		const daemon_uid = process.getuid();
		var other_user = (daemon_uid === 0) ? Tools.getpwnam('nobody', true) : null;
		
		// Stop startup immediately after its real directory initialization.  No
		// sockets, storage services or scheduler are needed for these checks.
		var app = Object.assign(new App(), {
			server: {
				debug: true,
				hostname: 'queue-test',
				config: { get: /** @param {string} key */ function(key) { return config[key]; } },
				Storage: { addRecordType: function() { throw stop; } }
			},
			multi: {master: false},
			logDebug() {},
			logError: /** @param {string} code @param {string} message */ function(code, message) { throw new Error(message); },
			deleteExpiredJobData() {},
			/** @param {{data: {value: string}}} task */
			masterSocketEmit(task) { received = task.data.value; }
		});
		var startup = function() {
			assert.throws(function() { Engine.prototype.startup.call(app, function() {}); }, function(err) { return err === stop; });
		};
		/** @param {() => boolean} check */
		var waitFor = async function(check) {
			var deadline = Date.now() + 10000;
			while (!check()) {
				assert(Date.now() < deadline, 'Timed out waiting for detached helper');
				await new Promise(function(resolve) { setTimeout(resolve, 25); });
			}
		};
		
		try {
			// The parent remains traversable so a denied access comes from the queue
			// itself, rather than from mkdtemp's private parent directory.
			fs.chmodSync(temp_dir, 0o755);
			startup();
			test.ok((fs.statSync(queue_dir).mode & 0o777) === 0o700, 'New queue is daemon-private');
			fs.chmodSync(queue_dir, 0o777);
			startup();
			test.ok((fs.statSync(queue_dir).mode & 0o777) === 0o700, 'Startup tightens an existing world-writable queue');
			
			if (daemon_uid === 0) {
				assert(other_user, 'The privileged test requires the nobody account');
				// This branch runs in the Linux container, using nobody as the local
				// attacker and as the optional configured daemon account.
				config.uid = 'nobody';
				app.server.debug = false;
				startup();
				test.ok(fs.statSync(queue_dir).uid === other_user.uid, 'Queue ownership follows the configured daemon UID');
				var access_script = "require('fs').writeFileSync(process.argv[1] + '/allowed.tmp', 'ok')";
				var result = cp.spawnSync(process.execPath, ['-e', access_script, queue_dir], { uid: other_user.uid, gid: other_user.gid });
				test.ok(result.status === 0, 'Configured daemon account can write its queue after dropping privileges');
				fs.unlinkSync(path.join(queue_dir, 'allowed.tmp'));
				delete config.uid;
				app.server.debug = true;
				startup();
				
				result = cp.spawnSync(process.execPath, ['-e', access_script, queue_dir], { uid: other_user.uid, gid: other_user.gid });
				test.ok(result.status !== 0 && /EACCES/.test(result.stderr.toString()), 'Another local account cannot plant queue files');
			}
			
			// Check normal daemon writes, restart persistence and delayed dispatch
			// through the real queue methods, without launching an arbitrary command.
			app.internalQueue = { saved: { action: 'masterSocketEmit', key: 'queue-test', when: 1, data: {value: 'saved'} } };
			/** @type {string | null} */
			var received = null;
			app.shutdownQueue();
			await waitFor(function() { return fs.readdirSync(queue_dir).some(function(file) { return /\.json$/.test(file); }); });
			app.internalQueue = {};
			app.monitorExternalQueue();
			await waitFor(function() { return Object.keys(app.internalQueue || {}).length > 0; });
			app.monitorInternalQueue();
			test.ok(received === 'saved', 'Persisted delayed queue task is recovered and dispatched');
			
			// A plugin preload records its UID.  It must run only inside the plugin,
			// never inside the helper, which retains the daemon's privileges.
			var marker = path.join(temp_dir, 'preload.log');
			var preload = path.join(temp_dir, 'preload.js');
			var plugin = path.join(temp_dir, 'plugin.js');
			fs.writeFileSync(marker, '', { mode: 0o666 });
			fs.chmodSync(marker, 0o666);
			fs.writeFileSync(preload, "require('fs').appendFileSync(" + JSON.stringify(marker) + ", process.getuid() + '\\n');\n");
			fs.writeFileSync(plugin, [
				"var fs = require('fs');",
				"var job = JSON.parse(fs.readFileSync(0, 'utf8'));",
				"var data = { uid: process.getuid(), gid: process.getgid(), cwd: process.cwd(), token: process.env.TOKEN, arg: process.argv[2], job: job.id };",
				"process.stdout.write('plugin stdout\\n');",
				"process.stderr.write('plugin stderr\\n');",
				"process.stdout.write(JSON.stringify({ complete: 1, code: 0, description: JSON.stringify(data) }) + '\\n');"
			].join('\n'));
			
			/** @type {LocalLaunch} */
			var job = {
				...localJob('private-queue-detached'), log_file: undefined, detached: 1, cwd: temp_dir,
				command: process.execPath + ' ' + plugin + ' $TOKEN',
				env: { PATH: '/nonexistent', NODE_OPTIONS: '--require=' + preload },
				params: { token: 'plugin-parameter' }
			};
			if (other_user) { job.uid = other_user.username; job.gid = other_user.gid; }
			
			// Inspect the private handoff and helper options, then invoke the actual
			// spawn.  Restore immediately so no unrelated process launch is affected.
			var spawn = cp.spawn;
			const observer = require('node:test').mock.method(cp, 'spawn',
				/** @param {string} command @param {string[]} args @param {import('child_process').SpawnOptions} options */
				function(command, args, options) {
				test.ok(command === process.execPath, 'Helper uses the daemon Node executable');
				test.ok(!options.env && !options.cwd && !('uid' in options) && !('gid' in options), 'Helper inherits the daemon identity, environment and working directory');
				const temp_file = handoff.temp_file = args[2];
				test.ok((fs.statSync(temp_file).mode & 0o777) === 0o600, 'Helper job file is private');
				if (daemon_uid === 0) {
					assert(other_user);
					var denied = cp.spawnSync(process.execPath, ['-e', "require('fs').readFileSync(process.argv[1])", temp_file], { uid: other_user.uid, gid: other_user.gid });
					test.ok(denied.status !== 0 && /EACCES/.test(denied.stderr.toString()), 'Plugin account cannot read or replace the private helper job');
				}
				var proc = spawn(command, args, options);
				handoff.helper = proc;
				return proc;
			});
			try { app.launchLocalJob(job); }
			finally { observer.mock.restore(); }
			
			var completion = path.join(queue_dir, job.id + '-complete.json');
			await waitFor(function() { return fs.existsSync(completion); });
			var update = JSON.parse(fs.readFileSync(completion, 'utf8'));
			test.ok(update.action === 'detachedJobUpdate' && update.complete && update.code === 0, 'Detached helper writes successful completion into the private queue');
			var data = JSON.parse(update.description);
			var plugin_uid = other_user ? other_user.uid : daemon_uid;
			test.ok(data.uid === plugin_uid, 'Plugin keeps its configured UID');
			const pluginUser = other_user || Tools.getpwnam(plugin_uid, true);
			assert(pluginUser, 'Plugin user must resolve');
			test.ok(data.gid === pluginUser.gid, 'Plugin keeps its configured GID');
			test.ok(data.cwd === fs.realpathSync(temp_dir) && data.token === 'plugin-parameter' && data.arg === data.token && data.job === job.id, 'Plugin keeps its working directory, environment, parameters, argument expansion and job input');
			test.ok(fs.readFileSync(marker, 'utf8') === plugin_uid + '\n', 'Plugin NODE_OPTIONS runs only under the plugin account');
			assert(job.log_file && handoff.temp_file, 'Launch must provide both log and handoff paths');
			var log = fs.readFileSync(job.log_file, 'utf8');
			test.ok(/plugin stdout/.test(log) && /plugin stderr/.test(log), 'Detached stdout and stderr still reach the job log');
			test.ok(!fs.existsSync(handoff.temp_file), 'Detached helper removes its private handoff file');
		}
		finally {
			if (handoff.helper) { try { handoff.helper.kill('SIGTERM'); } catch (err) {} }
			if (handoff.temp_file) fs.rmSync(handoff.temp_file, { force: true });
			fs.rmSync(temp_dir, { recursive: true, force: true });
		}
	}
	
	run().then(function() { test.done(); }, function(err) {
		test.ok(false, err.stack || String(err));
		test.done();
	});
};
