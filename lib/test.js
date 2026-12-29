// Unit tests for Cronicle (run using `npm test`)
// Copyright (c) 2016 - 2017 Joseph Huckaby
// Released under the MIT License

const { displayName } = require('../package.json');
var cp = require('child_process');
var fs = require('fs');
var async = require('async');
var moment = require('moment-timezone');

var Tools = require('pixl-tools');
var LogToken = require('./log-token');
var glob = Tools.glob;
var PixlServer = require("pixl-server");
var Engine = require('./engine.js');
var ACL = require('pixl-acl');
const { apiRequest, localJob } = require('./test-fixtures');

// we need a few config files
/** @type {CronicleConfig} */
var config = require('../sample_conf/config.json');
var setup = require('../sample_conf/setup.json');

// override things for the unit tests
config.debug = true;
config.echo = false;
config.color = false;
config.master = false;

config.WebServer.bind_address = "127.0.0.1";
config.WebServer.http_port = Number(process.env.UNIT_HTTP_PORT || 4012);
config.base_app_url = "http://127.0.0.1:" + config.WebServer.http_port;
config.udp_broadcast_port = 0;

config.email_from = "test@localhost";
config.smtp_hostname = "localhost";
config.secret_key = "UNIT_TEST";
config.log_filename = "unit.log";
config.pid_file = "logs/unit.pid";
config.debug_level = 10;
config.scheduler_startup_grace = 0;
config.job_startup_grace = 1;
config.Storage.Filesystem.base_dir = "data/unittest";
config.web_hook_config_keys = ["base_app_url", "something_custom"];
config.something_custom = "nonstandard property";
config.track_manual_jobs = true;
config.queue_dir = 'data/unitqueue';
config.User.use_csrf = false;

// chdir to the proper server root dir
process.chdir( require('path').dirname( __dirname ) );

// global refs
/** @typedef {import('pixl-server') & {Storage: import('pixl-server-storage'), WebServer: import('pixl-server-web'), API: import('pixl-server-api')}} UnitServer */
/** @type {UnitServer} */
var server;
/** @type {import('pixl-server-storage')} */
var storage;
/** @type {InstanceType<typeof Engine> & CronicleServices & {api_unit_test_web_hook?: (args: {params?: Record<string, unknown>}, callback: ApiReply) => void}} */
var cronicle;
/** @type {import('pixl-request')} */
var request;
var api_url = '';
var session_id = '';

/**
 * @template {object} [Fields=Record<never, never>]
 * @typedef {(...result: HttpJsonResult<{code: number | string} & Fields>) => void} UnitApiResponse
 */

/**
 * @typedef {{job?: JobIdentity & {pid?: number, complete?: boolean | number, code: number, perf?: object}, token?: string}} JobDetailsFields
 * @typedef {{rows?: {id: string, event: string, code: number, elapsed: number, action: string}[]}} HistoryFields
 * @typedef {{name: string, ok(value: unknown, message: string, data?: unknown): void,
 * debug(message: string, data?: unknown): void, done(): void}} UnitTest
 * @typedef {{plugin_id?: string, cat_id?: string, group_id?: string, apikey_id?: string,
 * apikey_key?: string, event_id?: string, job_id?: string, job_log_token?: string,
 * detached_job_id?: string, expect_web_hook?: boolean, current_test?: UnitTest,
 * web_hook_data?: Record<string, unknown> | null}} SuiteState
 */

module.exports = {
	/** @param {number} level @param {string} msg @param {unknown} [data] */
	logDebug: function(level, msg, data) {
		// proxy request to system logger with correct component
		if (cronicle && cronicle.logger) {
			cronicle.logger.set( 'component', 'UnitTest' );
			cronicle.logger.debug( level, msg, data );
		}
	},
	
	/** @param {() => void} callback */
	setUp: function (callback) {
		// always called before tests start
		var self = this;
		
		// make sure another unit test isn't running
		var pid = '';
		try { pid = fs.readFileSync('logs/unit.pid', { encoding: 'utf8' }); }
		catch (e) {;}
		if (pid) {
			var alive = true;
			try { process.kill(parseInt(pid), 0); }
			catch (e) { alive = false; }
			if (alive) {
				console.warn("Another unit test is already running (PID " + pid + "). Exiting.");
				process.exit(1);
			}
		}
		
		// clean out data from last time
		try { cp.execSync('rm -rf logs/unit.pid data/unittest data/unitqueue'); }
		catch (e) {;}
		
		// construct server object
		server = /** @type {UnitServer} */ (new PixlServer({
			
			__name: displayName,
			__version: require('../package.json').version,
			
			config: config,
			
			components: [
				require('pixl-server-storage'),
				require('pixl-server-web'),
				require('pixl-server-api'),
				require('pixl-server-user'),
				Engine
			]
			
		}));

		server.startup( function() {
			// server startup complete
			storage = server.Storage;
			const component = server.components.find(
				/** @returns {candidate is InstanceType<typeof Engine> & CronicleServices} */
				candidate => candidate instanceof Engine && 'storage' in candidate && candidate.storage === server.Storage
			);
			if (!component) throw new Error('Missing Cronicle engine in unit server');
			cronicle = component;
			
			// prepare to make api calls
			request = cronicle.request;
			api_url = server.config.get('base_app_url') + server.API.config.get('base_uri');
			
			// cancel auto ticks, so we can send our own later
			clearTimeout( server.tickTimer );
			delete server.tickTimer;
			
			// bootstrap storage with initial records
			async.eachSeries( setup.storage,
				function(params, callback) {
					const [func, ...values] = params;
					if (func !== 'put' && func !== 'listCreate' && func !== 'listPush') return callback(new Error('Unknown storage setup method: ' + func));
					
					// massage a few params
					if (typeof(values[1]) == 'object') {
						var obj = values[1];
						if ('created' in obj && obj.created) obj.created = Tools.timeNow(true);
						if ('modified' in obj && obj.modified) obj.modified = Tools.timeNow(true);
						if ('regexp' in obj && obj.regexp && (obj.regexp == '_HOSTNAME_')) obj.regexp = '^(' + Tools.escapeRegExp( server.hostname ) + ')$';
						if ('hostname' in obj && obj.hostname && (obj.hostname == '_HOSTNAME_')) obj.hostname = server.hostname;
						if ('ip' in obj && obj.ip && (obj.ip == '_IP_')) obj.ip = server.ip;
					}
					
					// call storage directly
					const [key, record] = values;
					if (typeof key !== 'string' || !record || typeof record !== 'object') return callback(new Error('Invalid storage setup record'));
					if (func === 'listCreate') storage.listCreate(key, record, (...[err]) => callback(err));
					else storage[func](key, record, callback);
				},
				function(err) {
					if (err) throw err;
					
					// begin unit tests
					callback();
				}
			); // async.eachSeries
		} ); // server.startup
	}, // setUp
	
	/** @param {UnitTest} test */
	beforeEach: function(test) {
		// called just before each test
		this.logDebug(10, "Starting unit test: " + test.name );
	},
	
	/** @param {UnitTest} test */
	afterEach: function(test) {
		// called after each test completes
		this.logDebug(10, "Unit test complete: " + test.name );
	},
	
	//
	// Tests Array:
	//
	
	tests: /** @satisfies {Array<(this: SuiteState, test: UnitTest) => void>} */ ([

		/** @param {{ok(value: boolean, message: string): void, done(): void}} test */
		function testBuildCopyAndCompression(test) {
			const path = require('node:path');
			const dir = fs.mkdtempSync(path.resolve('data', 'copy-'));
			const source = path.join(dir, 'source');
			const dest = path.join(dir, 'copy');
			const expected = Buffer.from('asset contents');
			fs.writeFileSync(source, expected);
			const tools = require('../bin/build-tools');
			tools.copyCompress(source, dest, function(err) {
				try {
					if (err) throw err;
					const compressed = fs.readFileSync(dest + '.gz');
					test.ok(require('node:zlib').gunzipSync(compressed).equals(expected), 'Compressed asset is complete at callback');
					test.ok(fs.readFileSync(dest).equals(expected), 'Copied asset is complete at callback');
				}
				catch (error) { test.ok(false, String(error)); }
				test.done();
			});
		},

		/** @param {{ok(value: boolean, message: string): void, done(): void}} test */
		function testBuildContinuesAfterMessage(test) {
			const path = require('node:path');
			const dir = fs.mkdtempSync(path.resolve('data', 'build-message-'));
			try {
				fs.mkdirSync(path.join(dir, 'bin'));
				fs.mkdirSync(path.join(dir, 'sample_conf'));
				fs.copyFileSync(require.resolve('../bin/build.js'), path.join(dir, 'bin/build.js'));
				fs.symlinkSync(require.resolve('../bin/build-tools.js'), path.join(dir, 'bin/build-tools.js'));
				const steps = [
					{ action: 'printMessage', lines: ['Starting [displayName]'] },
					['copyFile', 'sample_conf/setup.json', 'copied.json']
				];
				fs.writeFileSync(path.join(dir, 'sample_conf/setup.json'), JSON.stringify({ build: { dev: steps } }));
				const output = cp.execFileSync(process.execPath, ['bin/build.js', 'dev'], { cwd: dir, encoding: 'utf8' });
				test.ok(output.includes('Starting ' + displayName), 'Build printed the configured message');
				test.ok(fs.existsSync(path.join(dir, 'copied.json')), 'Build ran the step following the message');
				test.ok(output.includes('Build complete.'), 'Build reached the series completion callback');
			}
			finally { fs.rmSync(dir, { recursive: true, force: true }); }
			test.done();
		},

		/** @param {{ok(value: boolean, message: string): void, done(): void}} test */
		function testOptionalMinification(test) {
			const path = require('node:path');
			const dir = fs.mkdtempSync(path.resolve('data', 'minify-'));
			const html = path.join(dir, 'index.html');
			const bundle = path.join(dir, 'bundle.js');
			const tag = '<script src="bundle.js"></script>';
			const block = '<!-- BUILD: JS_START --><script src="first.js"></script><script src="second.js"></script><!-- BUILD: JS_END -->';
			fs.writeFileSync(html, block);
			fs.writeFileSync(path.join(dir, 'first.js'), '/* remove this comment */ globalThis.result = 6;');
			fs.writeFileSync(path.join(dir, 'second.js'), 'globalThis.result *= 7;');
			require('../bin/build-tools').bundleCompress({
				html_file: html, dest_bundle: bundle, dest_bundle_tag: tag, match_key: 'JS', uglify: true
			}, function(err) {
				test.ok(!err, err ? err.message : 'Minified both files');
				if (!err) {
					const code = fs.readFileSync(bundle, 'utf8');
					test.ok(require('node:vm').runInNewContext(code + '\nresult') === 42, 'Bundled scripts execute in HTML order');
					test.ok(!code.includes('remove this comment'), 'Minification removed the source comment');
					test.ok(fs.readFileSync(html, 'utf8') === tag, 'HTML references the minified bundle');
				}
				test.done();
			});
		},

		function testServerStarted(test) {
			test.ok( server.started > 0, displayName + ' started up successfully');
			test.done();
		},
		
		function testEventEmailLimit(test) {
			/** @type {string[]} */
			var errors = [];
			cronicle.sendEventErrorEmail.call({
				server: { config: { get: /** @param {string} key */ function(key) { return key == 'max_emails_per_day' ? 1 : null; } } },
				state: { stats: { emails_sent: 1 } },
				logError: /** @param {string} type @param {string} message */ function(type, message) { errors.push(message); },
				logActivity: /** @param {string} type @param {{description: string}} data */ function(type, data) { errors.push(data.description); }
			}, { id: 'limited', notify_fail: 'test@example.invalid' });
			test.ok(errors.length == 2 && errors[0] == errors[1] && /Maximum limit/.test(errors[0]),
				"Daily limit logged without referencing an unsent message");
			test.done();
		},

		function testDiagnosticEndpoints(test) {
			// Exercise the real HTTP router and ACL, including the socket IP.  A
			// forged private client header must not grant access to a denied peer.
			var original_acl = server.WebServer.defaultACL;
			var cases = [
				{ path: 'status', status: 200 },
				{ path: 'status/v1', method: 'POST', status: 200 },
				{ path: 'status', forwarded: '203.0.113.10', status: 403 },
				{ path: 'status/v1', method: 'POST', forwarded: '203.0.113.10, 10.0.0.2', status: 403 },
				{ path: 'status', forwarded: '10.0.0.2', ranges: ['10.0.0.0/8'], status: 403 },
				{ path: 'status', forwarded: '203.0.113.10', ranges: ['127.0.0.1', '::1/128', '203.0.113.10'], status: 200 },
				{ path: 'status', ranges: [], status: 403 },
				{ path: 'echo', status: 200 },
				{ path: 'echo/v1', method: 'POST', status: 200 }
			];
			
			async.eachSeries(cases, function(item, callback) {
				// Replace only the ACL object for each isolated request, then restore
				// the original before the remaining server tests run.
				server.WebServer.defaultACL = item.ranges ? new ACL(item.ranges) : original_acl;
				/** @type {{method: string, headers: Record<string, string>}} */
				var options = { method: item.method || 'GET', headers: {} };
				if (item.forwarded) options.headers['X-Forwarded-For'] = item.forwarded;
				var req = require('http').request(api_url + '/app/' + item.path, options, function(resp) {
					var body = '';
					resp.setEncoding('utf8');
					resp.on('error', callback);
					resp.on('data', function(chunk) { body += chunk; });
					resp.on('end', function() {
						var label = options.method + ' ' + item.path + ' (' + (item.forwarded || 'socket IP') + ')';
						test.ok(resp.statusCode == item.status, label + ' returns HTTP ' + item.status);
						
						if (item.status == 403) {
							test.ok(body == '403 Forbidden: ACL disallowed request.\n', label + ' returns no runtime details');
						}
						else {
							var data = JSON.parse(body);
							if (item.path.match(/^echo/)) {
								test.ok(data.code != 0 && data.description.match(/Unsupported API/), label + ' is no longer supported');
								test.ok(!('query' in data) && !('params' in data) && !('files' in data), label + ' does not echo request data');
							}
							else {
								test.ok(data.code === 0 && typeof(data.tick_age) == 'number', label + ' preserves the election health check');
								test.ok(data.hostname == server.hostname && data.version == server.__version && data.pid == process.pid, label + ' preserves runtime details');
							}
						}
						
						if (item.path.match(/^status/)) {
							test.ok((resp.headers['cache-control'] || '').match(/no-store/), label + ' is not cached');
						}
						callback();
					});
				});
				req.on('error', callback);
				req.end();
			}, function(err) {
				server.WebServer.defaultACL = original_acl;
				test.ok(!err, 'Diagnostic HTTP requests completed successfully');
				test.done();
			});
		},
		
		function testStorage(test) {
			storage.get( 'users/admin', function(...[err, user]) {
				test.ok( !err, "No error fetching admin user" );
				test.ok( !!user, "User record is non-null" );
				if (!user) return test.done();
				test.ok( user.username == "admin", "Username is correct" );
				test.ok( user.created > 0, "User creation date is non-zero" );
				
				test.done();
			} );
		},
		
		function testcheckMasterEligibility(test) {
			cronicle.checkMasterEligibility( function() {
				test.ok( cronicle.multi.cluster == true, "Server found in cluster" );
				test.ok( cronicle.multi.eligible == true, "Server is eligible for master" );
				test.ok( cronicle.multi.master == false, "Server is not yet master" );
				test.ok( cronicle.multi.slave == false, "Server is not a slave" );
				
				test.done();
			} );
		},
		
		function testGoMaster(test) {
			cronicle.goMaster();
			
			test.ok( cronicle.multi.master == true, "Server became master" );
			test.ok( cronicle.multi.slave == false, "Server is not a slave" );
			test.ok( cronicle.multi.cluster == true, "Server is still found in cluster" );
			test.ok( cronicle.multi.masterHostname == server.hostname, "Server masterHostname is self" );
			test.ok( !!cronicle.multi.lastPingSent, "Server lastPingSent is non-zero" );
			test.ok( !!cronicle.tz, "Server has a timezone set" );
			
			// need a rest here, so async sub-components can start up
			setTimeout( function() { test.done(); }, 500 );
		},
		
		function testClusterSocketProtocol(test) {
			// Load the real communication layer with an isolated Socket.IO client stub.
			// This exercises outgoing connection options without opening network sockets
			// or changing the running server's HTTPS configuration or module cache.
			/** @typedef {{hostname: string, ip: string, socket?: MockSocket}} MockPeer */
			/** @type {MockSocket[]} */
			var sockets = [];
			class MockSocket extends require('node:events').EventEmitter {
				/** @param {string} url @param {import('socket.io-client').ManagerOptions} options */
				constructor(url, options) {
					super();
					this.url = url;
					this.options = options;
					sockets.push(this);
				}
			}
			/** @typedef {{connectToSlave(peer: MockPeer): void, reconnectToSlave(peer: MockPeer): void,
			 * server: {config: {get(key: string): unknown}}, web: {config: {get(key: string): unknown}},
			 * logDebug(): void, logError(): void}} MockCommunication */
			/** @type {{exports?: new () => MockCommunication}} */
			var comm_module = {};
			require('vm').runInNewContext( fs.readFileSync(require.resolve('./comm.js'), 'utf8'), {
				module: comm_module,
				/** @param {string} name */
				require: function(name) {
					return (name == 'socket.io-client') ? { io: (/** @type {string} */ url, /** @type {import('socket.io-client').ManagerOptions} */ opts) => new MockSocket(url, opts) } : require(name);
				}
			}, { filename: require.resolve('./comm.js') } );

			if (!comm_module.exports) throw new Error('Communication module did not export its constructor');
			var comm = new comm_module.exports();
			/** @type {Record<string, number | boolean | undefined>} */
			var settings = {};
			/** @type {Record<string, number | boolean | undefined>} */
			var web_settings = {};
			comm.server = { config: { get: function(key) { return settings[key]; } } };
			comm.web = { config: { get: function(key) { return web_settings[key]; } } };
			comm.logDebug = comm.logError = function() {};

			// Retry synchronously so the test can inspect the next connection.
			comm.reconnectToSlave = function(slave) { this.connectToSlave(slave); };

			var cases = [
				{ title: 'Default HTTP', expected: 'http://192.0.2.10:3012' },
				{ title: 'HTTPS listener without force', https: true, expected: 'http://192.0.2.10:3012' },
				{ title: 'Force without HTTPS listener', force: true, expected: 'http://192.0.2.10:3012' },
				{ title: 'Forced HTTPS', https: true, force: true, expected: 'https://192.0.2.10:3013' },
				{ title: 'HTTPS hostname', https: true, force: true, hostnames: true, expected: 'https://worker.example.test:3013' },
				{ title: 'HTTP hostname', hostnames: true, expected: 'http://worker.example.test:3012' },
				{ title: 'HTTPS hostname fallback', https: true, force: true, no_ip: true, expected: 'https://worker.example.test:3013' },
				{ title: 'HTTP port override', port: 8012, expected: 'http://192.0.2.10:8012' },
				{ title: 'HTTPS port override', https: true, force: true, port: 8443, expected: 'https://192.0.2.10:8443' },
				{ title: 'Standard HTTPS port', https: true, force: true, https_port: 443, expected: 'https://192.0.2.10:443' }
			];
			
			cases.forEach( function(item) {
				settings = { remote_server_port: item.port, server_comm_use_hostnames: item.hostnames };
				web_settings = { https: item.https, https_force: item.force, http_port: 3012, https_port: item.https_port || 3013 };
				/** @type {MockPeer} */
				var slave = { hostname: 'worker.example.test', ip: item.no_ip ? '' : '192.0.2.10' };
				comm.connectToSlave(slave);
				if (!slave.socket) throw new Error("Missing worker socket");
				test.ok( slave.socket.url == item.expected, item.title + ' selects the expected URL and port' );
				
				if (item.https && item.force) {
					// Leave certificate verification and transport negotiation to Socket.IO.
					// Both polling and WebSocket use the HTTPS endpoint, with no HTTP fallback.
					test.ok( typeof(slave.socket.options.rejectUnauthorized) == 'undefined', item.title + ' preserves default certificate verification' );
					var count = sockets.length;
					slave.socket.emit('connect_error', new Error('TLS connection failed'));
					test.ok( sockets.length == count + 1, item.title + ' retries a failed connection' );
					test.ok( slave.socket.url == item.expected, item.title + ' retry retains HTTPS and the selected port' );
				}
			} );
			
			test.done();
		},
		
		function testClusterAuthenticationFreshness(test) {
			// The cluster wire format must remain compatible with older nodes, while
			// Workers reject expired packets and reuse of accepted authentication tokens.
			var old_multi = cronicle.multi;
			var old_sockets = cronicle.sockets;
			var old_socket_count = cronicle.numSocketClients;
			var old_check_master_eligibility = cronicle.checkMasterEligibility;
			var old_auth_window = server.config.get('remote_server_auth_window');
			var old_used_tokens = cronicle.usedMasterTokens;
			var old_time_now = Tools.timeNow;
			var old_launch_local_job = cronicle.launchLocalJob;
			var clock = Tools.timeNow(true);
			var launched = 0;
			var socket_counter = 0;
			
			try {
				// Isolate the socket handler's normal cluster state changes from the rest
				// of the unit suite.  Pretending to already be a Worker avoids invoking
				// the full goSlave transition when the fresh control is accepted.
				cronicle.multi = Tools.copyHash(old_multi, true);
				cronicle.multi.slave = true;
				cronicle.sockets = {};
				cronicle.numSocketClients = 0;
				cronicle.checkMasterEligibility = function() {};
				cronicle.usedMasterTokens = Object.create(null);
				cronicle.launchLocalJob = function() { launched++; };
				Tools.timeNow = function(floor) { return floor ? Math.floor(clock) : clock; };
				
				/** @param {number | string} now */
				var makeParams = function(now) {
					var params = {
						master_hostname: 'unit-primary',
						now: now,
						token: Tools.digestHex('unit-primary' + now + config.secret_key)
					};
					return params;
				};
				
				/** @param {ReturnType<typeof makeParams>} params */
				var authenticate = function(params) {
					const handlers = new (require('node:events').EventEmitter)();
					/** @type {Record<string, {description: string}>} */
					var emitted = {};
					var socket = {
						disconnect() {},
						id: 'unit-cluster-auth-' + (++socket_counter),
						_pixl_master: false, _pixl_auth: false,
						request: { connection: { remoteAddress: '127.0.0.1' } },
						client: { conn: { remoteAddress: '127.0.0.1' } },
						on: handlers.on.bind(handlers),
						emit: /** @param {string} name @param {{description: string}} data */ function(name, data) { emitted[name] = data; }
					};
					cronicle.handleNewSocket(socket);
					handlers.emit('authenticate', params);
					return { socket: socket, emitted: emitted, handlers: handlers };
				};
				
				// Remove the setting first, to prove upgraded installations which do not
				// yet have the new key still receive the secure 60-second default.
				server.config.delete('remote_server_auth_window');
				var now = Tools.timeNow(true);
				var result = authenticate( makeParams(now) );
				test.ok( !!result.socket._pixl_master, "Fresh cluster authentication was accepted" );
				test.ok( !result.emitted.auth_failure, "Fresh cluster authentication emitted no failure" );
				
				// A second connection must not inherit master privileges from the same
				// captured packet, even after the original authenticated socket closes.
				var fresh_token = makeParams(now).token;
				test.ok( cronicle.usedMasterTokens[fresh_token] == now + 120, "Fresh token retained beyond its default acceptance window" );
				result.handlers.emit('launch_job', {});
				test.ok( launched == 1, "First authenticated connection can launch a job" );
				var replay = authenticate( makeParams(now) );
				test.ok( !replay.socket._pixl_auth && !replay.socket._pixl_master, "Duplicate token rejected on a second connection" );
				test.ok( replay.emitted.auth_failure.description.match(/already been used/i), "Duplicate authentication reported token reuse" );
				replay.handlers.emit('launch_job', {});
				test.ok( launched == 1, "Rejected duplicate cannot launch a job" );
				result.handlers.emit('disconnect');
				replay = authenticate( makeParams(now) );
				test.ok( !replay.socket._pixl_master, "Disconnect does not permit token reuse" );
				
				// A normal reconnect with a new signed timestamp remains compatible with
				// the existing wire format, without requiring a nonce or protocol change.
				clock++;
				result = authenticate( makeParams(clock) );
				test.ok( !!result.socket._pixl_master, "Reconnect with a new timestamp was accepted" );
				
				result = authenticate( makeParams(now - 120) );
				test.ok( !result.socket._pixl_master, "Stale captured authentication was rejected" );
				test.ok( result.emitted.auth_failure.description.match(/clocks/i), "Stale authentication reported clock drift" );
				test.ok( !cronicle.usedMasterTokens[makeParams(now - 120).token], "Stale token did not enter the replay cache" );
				
				result = authenticate( makeParams(now + 120) );
				test.ok( !result.socket._pixl_master, "Future authentication outside the window was rejected" );
				test.ok( !cronicle.usedMasterTokens[makeParams(now + 120).token], "Out-of-window future token did not enter the replay cache" );
				
				// Operators with unavoidable clock skew may explicitly widen the window.
				server.config.set('remote_server_auth_window', 180);
				result = authenticate( makeParams(now - 120) );
				test.ok( !!result.socket._pixl_master, "Configured cluster authentication window was honored" );
				test.ok( cronicle.usedMasterTokens[makeParams(now - 120).token] == now + 120, "Configured window determines replay cache retention" );
				
				// Future-dated tokens can remain valid for nearly twice the window after
				// first use.  Cleanup must follow the signed timestamp, not receipt time.
				var future_params = makeParams(clock + 180);
				result = authenticate(future_params);
				test.ok( !!result.socket._pixl_master, "Future token at the configured clock-skew boundary was accepted" );
				test.ok( cronicle.usedMasterTokens[future_params.token] == clock + 420, "Future token retention includes clock skew and a cleanup margin" );
				var future_expiry = cronicle.usedMasterTokens[future_params.token];
				server.config.set('remote_server_auth_window', old_auth_window);
				
				var params = makeParams(now);
				params.token = params.token.replace(/^./, params.token.charAt(0) == '0' ? '1' : '0');
				result = authenticate(params);
				test.ok( !result.socket._pixl_master, "Modified authentication token was rejected" );
				test.ok( !cronicle.usedMasterTokens[params.token], "Invalid signature did not enter the replay cache" );
				
				params = makeParams(now);
				params.master_hostname = 'other-primary';
				result = authenticate(params);
				test.ok( !result.socket._pixl_master, "Modified Primary hostname was rejected" );
				
				params = makeParams(now);
				params.now = Number(params.now) + 1;
				result = authenticate(params);
				test.ok( !result.socket._pixl_master, "Modified authentication timestamp was rejected" );
				
				// Non-numeric timestamps must not produce immortal cache entries, even
				// if a peer with the shared secret signs a malformed authentication.
				params = makeParams('not-a-timestamp');
				result = authenticate(params);
				test.ok( !result.socket._pixl_master, "Non-numeric signed timestamp was rejected" );
				test.ok( !cronicle.usedMasterTokens[params.token], "Non-numeric timestamp did not enter the replay cache" );
				
				// Exercise the cleanup called by the minute listener with a fake clock.
				// Unexpired entries, including the future-dated token, must survive.
				clock = now + 121;
				cronicle.pruneUsedMasterTokens();
				test.ok( !cronicle.usedMasterTokens[fresh_token], "Minute cleanup removed the expired original token" );
				test.ok( !!cronicle.usedMasterTokens[makeParams(now + 1).token], "Cleanup retained a token at the exact retention boundary" );
				test.ok( !!cronicle.usedMasterTokens[future_params.token], "Cleanup retained the future-dated token" );
				server.config.set('remote_server_auth_window', 180);
				result = authenticate(future_params);
				test.ok( !result.socket._pixl_master, "Future token still rejected as a duplicate after early cleanup" );
				
				clock = future_expiry + 1;
				cronicle.pruneUsedMasterTokens();
				test.ok( Object.keys(cronicle.usedMasterTokens).length == 0, "Minute cleanup removed all expired tokens" );
				result = authenticate(future_params);
				test.ok( !result.socket._pixl_master, "Pruned token remains unusable because its authentication window expired" );
				test.ok( result.emitted.auth_failure.description.match(/clocks/i), "Pruned token was rejected by the freshness check" );
				test.ok( Object.keys(cronicle.usedMasterTokens).length == 0, "Expired replay did not repopulate the cache" );
				
			}
			finally {
				// Restore all shared server state before allowing the suite to continue.
				cronicle.checkMasterEligibility = old_check_master_eligibility;
				cronicle.multi = old_multi;
				cronicle.sockets = old_sockets;
				cronicle.numSocketClients = old_socket_count;
				cronicle.usedMasterTokens = old_used_tokens;
				cronicle.launchLocalJob = old_launch_local_job;
				Tools.timeNow = old_time_now;
				server.config.set('remote_server_auth_window', old_auth_window);
			}
			
			test.done();
		},
		
		function testJobLogTokenSecurity(test) {
			// Exercise expiration boundaries and replay without waiting a minute.
			// Restore the shared clock before any asynchronous server work resumes.
			var old_time_now = Tools.timeNow;
			var now = Math.floor(Tools.timeNow());
			var clock = now;
			try {
				Tools.timeNow = function() { return clock; };
				var secret = config.secret_key;
				var host = server.hostname;
				var token = LogToken.create(secret, 'watch_job_log', 'unitlog', host);
				/** @param {unknown} value @param {string | null} [action] @param {string | null} [resource] @param {string} [hostname] */
				var verify = function(value, action, resource, hostname) {
					return LogToken.verify(secret, value, action || 'watch_job_log', resource || 'unitlog', hostname || host);
				};
				
				test.ok(token != LogToken.create(secret, 'watch_job_log', 'unitlog', host), 'Tokens issued in the same second are unique');
				test.ok(!verify(token, 'download_live_job_log'), 'Watch token cannot download a log');
				test.ok(!verify(token, null, 'otherjob'), 'Token is bound to its job');
				test.ok(!verify(token, null, null, 'otherhost'), 'Token is bound to its destination');
				test.ok(!LogToken.verify('wrong-secret', token, 'watch_job_log', 'unitlog', host), 'Wrong secret is rejected');
				test.ok(!verify(token.slice(0, -1) + (token.endsWith('0') ? '1' : '0')), 'Modified signature is rejected');
				[null, {}, '', 'bad.token', Tools.digestHex('unitlog' + secret)].forEach(function(value) {
					test.ok(!verify(value), 'Malformed or legacy credential is rejected');
				});
				test.ok(verify(token), 'Valid watch token is accepted after invalid attempts');
				test.ok(!verify(token), 'Watch token cannot be replayed');
				
				['download_live_job_log', 'download_job_log', 'fetch_delete_job_log'].forEach(function(action) {
					var credential = LogToken.create(secret, action, 'unitlog', host);
					test.ok(!verify(credential), action + ' cannot authorize watching');
					test.ok(verify(credential, action), action + ' is accepted in its own scope');
					test.ok(verify(credential, action) == (action != 'fetch_delete_job_log'), action + ' enforces its reuse policy');
				});
				
				var download = LogToken.create(secret, 'download_job_log', 'unitlog', host);
				clock = now + 59.999;
				test.ok(verify(download, 'download_job_log'), 'Download works just before expiration');
				clock = now + 60;
				test.ok(!verify(download, 'download_job_log'), 'Token expires at exactly sixty seconds');
				test.ok(!verify(token), 'Consumed token also remains unusable after expiration');
				clock = now - 11;
				test.ok(!verify(download, 'download_job_log'), 'Token too far in the future is rejected');
				clock = now - 10;
				test.ok(verify(download, 'download_job_log'), 'Ten seconds of future clock skew is allowed');
			}
			finally { Tools.timeNow = old_time_now; }
			test.done();
		},
		
		function testPendingQueueActionChecks(test) {
			// make sure pending job scans only match launchLocalJob tasks
			// a regression here can mutate unrelated internal queue tasks
			var old_queue = cronicle.internalQueue;
			
			var other_task = { action: /** @type {const} */ ('masterSocketEmit'), key: 'other', data: {}, id: 'unit-pending-job' };
			/** @type {LocalLaunch & {action: 'launchLocalJob'}} */
			var launch_task = { ...localJob('unit-pending-job'), log_file: undefined, action: 'launchLocalJob', hostname: server.hostname };
			cronicle.internalQueue = { other: other_task, launch: launch_task };
			
			var result = cronicle.updateLocalJob({ id: 'unit-pending-job', timeout: 60 });
			test.ok( !!result, "Pending launch job was updated" );
			test.ok( other_task.action == 'masterSocketEmit', "Non-launch update task action was not mutated" );
			test.ok( !('timeout' in other_task && other_task.timeout), "Non-launch update task was not selected" );
			test.ok( launch_task.timeout == 60, "Launch task received pending update" );
			
			other_task = { action: /** @type {const} */ ('masterSocketEmit'), key: 'other', data: {}, id: 'unit-abort-job' };
			launch_task = { ...localJob('unit-abort-job'), log_file: undefined, action: 'launchLocalJob', hostname: server.hostname };
			cronicle.internalQueue = { other: other_task, launch: launch_task };
			
			cronicle.abortLocalPendingJob({ id: 'unit-abort-job', reason: 'unit test' });
			test.ok( other_task.action == 'masterSocketEmit', "Non-launch abort task action was not mutated" );
			test.ok( !!cronicle.internalQueue.other, "Non-launch abort task remained queued" );
			test.ok( !cronicle.internalQueue.launch, "Launch abort task was removed from queue" );
			test.ok( launch_task.abort_reason == 'unit test', "Launch abort task received abort reason" );
			
			other_task = { action: /** @type {const} */ ('masterSocketEmit'), key: 'other', data: {}, id: 'unit-watch-job' };
			launch_task = { ...localJob('unit-watch-job'), log_file: undefined, action: 'launchLocalJob', hostname: server.hostname };
			cronicle.internalQueue = { other: other_task, launch: launch_task };
			
			cronicle.watchJobLog(
				{ id: 'unit-watch-job' },
				{ id: 'unitSocket', emit() {}, request: { connection: { remoteAddress: '127.0.0.1' } } }
			);
			test.ok( other_task.action == 'masterSocketEmit', "Non-launch watch task action was not mutated" );
			
			cronicle.internalQueue = old_queue;
			test.done();
		},
		
		function testAPIPing(test) {
			// make basic REST API call, check response
			request.json( api_url + '/app/ping', {}, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting ping API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from ping API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				test.done();
			} );
		},
		
		function testAPILoginBadUsername(test) {
			// login with unknown username
			var params = { 
				username: "nobody", 
				password: "foo" 
			};
			request.json( api_url + '/user/login', params, /** @type {UnitApiResponse<{session_id?: string}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting user/login API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from user/login API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code != 0, "Code is non-zero (we expect an error)" );
				test.ok( !data.session_id, "No session_id in response" );
				
				test.done();
			} );
		},
		
		function testAPILoginBadPassword(test) {
			// login with good user but bad password
			var params = { 
				username: "admin", 
				password: "adminnnnnnn" 
			};
			request.json( api_url + '/user/login', params, /** @type {UnitApiResponse<{session_id?: string}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting user/login API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from user/login API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code != 0, "Code is non-zero (we expect an error)" );
				test.ok( !data.session_id, "No session_id in response" );
				
				test.done();
			} );
		},
		
		/** @param {{ok(value: boolean, message: string): void, done(): void}} test */
		function testStorageCLIRequiresKey(test) {
			const directory = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'cronicle-key-'));
			const env = { ...process.env, CRONICLE_Storage__Filesystem__base_dir: directory };
			/** @param {string[]} args @param {string} [input] */
			function cli(args, input) {
				return cp.spawnSync(process.execPath, ['bin/storage-cli.js', ...args, '--force'], {
					env, input, encoding: 'utf8', timeout: 10000
				});
			}
			try {
				const put = cli(['put', 'undefined'], '{"marker":"literal key"}');
				test.ok(put.status === 0, 'Created literal undefined record');
				const omitted = cli(['delete']);
				test.ok(omitted.status === 1 && /key/i.test(omitted.stderr), 'Missing delete operand reports a key error');
				const get = cli(['get', 'undefined']);
				test.ok(get.status === 0 && get.stdout.includes('literal key'), 'Missing operand preserved the record');
				test.ok(cli(['delete', 'undefined']).status === 0, 'Explicit literal key can still be deleted');
			}
			finally { fs.rmSync(directory, { recursive: true, force: true }); }
			test.done();
		},

		function testStorageCLIPasswordLogin(test) {
			// Passwords written by storage-cli.js must be readable by pixl-server-user.
			// This specifically protects the bcryptjs $2b$ compatibility path.
			var username = "cliadmin";
			var password = "cli-password";
			var cli_env = Tools.copyHash( process.env );
			
			// Point the standalone CLI at the unit test storage directory instead of
			// the normal Cronicle Classic data directory from conf/config.json.
			cli_env.CRONICLE_Storage__Filesystem__base_dir = config.Storage.Filesystem.base_dir;
			
			try {
				cp.execFileSync( process.execPath, [
					'bin/storage-cli.js', 'admin', username, password,
					'cliadmin@localhost', '--force', '--quiet'
				], {
					env: cli_env,
					stdio: 'pipe'
				} );
			}
			catch (err) {
				test.ok( false, "storage-cli.js completed successfully: " + (err instanceof Error && 'stderr' in err ? err.stderr : String(err)) );
				return test.done();
			}
			
			// Confirm that the CLI created a modern bcrypt hash before exercising
			// the actual login path through pixl-server-user.
			storage.get( `users/${username}`, function(...[err, user]) {
				test.ok( !err, "No error fetching storage-cli user" );
				test.ok( !!user, "storage-cli user record exists" );
				test.ok( !!(user && user.password && user.password.match(/^\$2b\$/)), "storage-cli wrote a bcrypt $2b$ hash" );
				
				var params = {
					username: username,
					password: password
				};
				request.json( api_url + '/user/login', params, /** @type {UnitApiResponse<{session_id?: string}>} */ function(...[err, resp, data]) {
					test.ok( !err && !Buffer.isBuffer(data), "No error logging in with storage-cli password" );
					if (err || Buffer.isBuffer(data)) return test.done();
					test.ok( resp.statusCode == 200, "HTTP 200 from storage-cli user login" );
					test.ok( data.code == 0, "Storage-cli user login succeeded" );
					test.ok( !!data.session_id, "Storage-cli user login returned a session ID" );
					
					test.done();
				} );
			} );
		},
		
		function testAPIUserLogin(test) {
			// login as admin (successfully), save session id for downstream tests
			var params = { 
				username: "admin", 
				password: "admin" 
			};
			request.json( api_url + '/user/login', params, /** @type {UnitApiResponse<{session_id?: string}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting user/login API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from user/login API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.session_id, "Found session_id in response" );
				
				// save session_id for later
				session_id = data.session_id || '';
				
				test.done();
			} );
		},
		
		function testJobLogTokenEndpoints(test) {
			// Use a disposable worker log to exercise actual HTTP streaming and
			// deletion.  Rejected requests must leave the file untouched.
			var id = 'unitlogtoken' + process.pid;
			var file = server.config.get('log_dir') + '/jobs/' + id + '.log';
			var content = 'Unit token log contents\n';
			fs.writeFileSync(file, content, { flag: 'wx' });
			cronicle.activeJobs[id] = { ...localJob(id), hostname: server.hostname, log_file: file, category: 'general', target: 'allgrp' };
			/** @type {string | undefined} */
			var watch;
			/** @type {string | undefined} */
			var download;
			var fetch = LogToken.create(config.secret_key, 'fetch_delete_job_log', file, server.hostname);
			
			async.series([
				function(callback) {
					request.json(api_url + '/app/get_log_watch_auth', { id: id }, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						test.ok(!err && data.code != 0, 'Token issuance requires authentication');
						callback(err);
					});
				},
				function(callback) {
					async.eachSeries([0, 1], function(is_download, next) {
						request.json(api_url + '/app/get_log_watch_auth', { id: id, download: is_download, session_id: session_id }, /** @type {UnitApiResponse<{token?: string}>} */ function(...[err, resp, data]) {
							if (err || Buffer.isBuffer(data)) return next(err || new Error('Expected JSON response'));
							if (!data.token) return next(new Error('Missing scoped token'));
							test.ok(!err && data.code === 0 && data.token, 'Authorized API issues a scoped token');
							test.ok(/no-store/.test(resp.headers['cache-control'] || ''), 'Token issuance is not cached');
							if (is_download) download = data.token;
							else watch = data.token;
							next(err);
						});
					}, callback);
				},
				function(callback) {
					var cases = [
						{ endpoint: 'get_live_job_log', token: watch, allowed: false },
						{ endpoint: 'get_live_job_log', token: download, allowed: true },
						{ endpoint: 'get_live_job_log', token: download, allowed: true },
						{ endpoint: 'get_live_job_log', token: Tools.digestHex(id + config.secret_key), allowed: false },
						{ endpoint: 'fetch_delete_job_log', get: true, token: fetch, status: 405 },
						{ endpoint: 'fetch_delete_job_log', token: watch, status: 403 },
						{ endpoint: 'fetch_delete_job_log', query: true, token: fetch, status: 403 },
						{ endpoint: 'fetch_delete_job_log', token: fetch, status: 200, allowed: true },
						{ endpoint: 'fetch_delete_job_log', token: fetch, status: 403 }
					];
					async.eachSeries(cases, function(item, next) {
						var deleting = item.endpoint == 'fetch_delete_job_log';
						var url = api_url + '/app/' + item.endpoint;
						/** @type {{headers: Record<string, string>, data?: {path: string}}} */
						var options = { headers: {} };
						if (deleting && !item.get) options.data = { path: file };
						if (!deleting) url += '?id=' + id + '&t=' + item.token;
						else if (item.query) url += '?auth=' + item.token;
						else options.headers.Authorization = 'Bearer ' + item.token;
						request[deleting && !item.get ? 'post' : 'get'](url, options, function(...[err, resp, data]) {
							if (err) return next(err);
							test.ok(!err && resp.statusCode == (item.status || 200), item.endpoint + ' returns expected HTTP status');
							test.ok((data.toString() == content) == !!item.allowed, item.endpoint + ' enforces its token scope and reuse policy');
							if (!deleting || item.query || item.get || item.token == watch) {
								test.ok(fs.existsSync(file), 'Read or rejected request did not delete the log');
							}
							next(err);
						});
					}, callback);
				}
			], function(err) {
				delete cronicle.activeJobs[id];
				test.ok(!err, 'Log token HTTP checks completed');
				// The response finish handler unlinks asynchronously; wait for that
				// existing cleanup rather than mistaking it for a replay rejection.
				setTimeout(function() {
					test.ok(!fs.existsSync(file), 'Successful fetch/delete removed the worker log');
					if (fs.existsSync(file)) fs.unlinkSync(file);
					test.done();
				}, 100);
			});
		},
		
		function testAPIConfig(test) {
			// test app/config api
			var params = {};
			request.get( api_url + '/app/config', params, function(...[err, resp, data]) {
				
				test.ok( !err, "No error requesting API" );
				if (err) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				
				test.done();
			} );
		},
		
		// app/create_plugin
		
		function testAPICreatePlugin(test) {
			// test app/create_plugin api
			var self = this;
			var params = {"params":[{"type":"textarea","id":"script","title":"Script Source","rows":10,"value":"#!/bin/sh\n\n# Enter your shell script code here"}],"title":"Copy of Shell Script","command":"bin/shell-plugin.js","enabled":1,"session_id":session_id};
			
			request.json( api_url + '/app/create_plugin', params, /** @type {UnitApiResponse<{id?: string}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.id, "Found new id in data" );
				
				// save plugin id for later
				self.plugin_id = data.id;
				
				// check to see that plugin actually got saved to storage
				storage.listFind( 'global/plugins', { id: data.id }, function(...[err, plugin]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!plugin, "Data record record is non-null" );
					if (!plugin) return test.done();
					test.ok( plugin.username == "admin", "Username is correct" );
					test.ok( (plugin.created || 0) > 0, "Record creation date is non-zero" );
					
					test.done();
				} );
			} );
		},
		
		// app/update_plugin
		
		function testAPIUpdatePlugin(test) {
			// test app/update_plugin api
			var self = this;
			var params = {"id":this.plugin_id, "title":"Updated Plugin Title","session_id":session_id};
			
			request.json( api_url + '/app/update_plugin', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that plugin actually got saved to storage
				storage.listFind( 'global/plugins', { id: self.plugin_id }, function(...[err, plugin]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!plugin, "Data record is non-null" );
					if (!plugin) return test.done();
					test.ok( plugin.username == "admin", "Username is correct" );
					test.ok( (plugin.created || 0) > 0, "Record creation date is non-zero" );
					test.ok( plugin.title == "Updated Plugin Title", "Title was updated correctly" );
					
					test.done();
				} );
			} );
		},
		
		// app/delete_plugin
		
		function testAPIDeletePlugin(test) {
			// test app/delete_plugin api
			var self = this;
			var params = {"id":this.plugin_id, "session_id":session_id};
			
			request.json( api_url + '/app/delete_plugin', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that plugin actually got deleted from storage
				storage.listFind( 'global/plugins', { id: self.plugin_id }, function(...[err, plugin]) {
					test.ok( !err, "No error expected for missing data" );
					test.ok( !plugin, "Data record should be null (deleted)" );
					
					delete self.plugin_id;
					
					test.done();
				} );
			} );
		},
		
		// app/create_category
		
		function testAPICreateCategory(test) {
			// test app/create_category api
			var self = this;
			var params = {"title":"test will del cat","description":"yo","max_children":0,"enabled":1,"notify_success":"","notify_fail":"","web_hook":"","cpu_limit":0,"cpu_sustain":0,"memory_limit":0,"memory_sustain":0,"log_max_size":0,"session_id":session_id};
			
			request.json( api_url + '/app/create_category', params, /** @type {UnitApiResponse<{id?: string}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.id, "Found new id in data" );
				
				// save cat id for later
				self.cat_id = data.id;
				
				// check to see that cat actually got saved to storage
				storage.listFind( 'global/categories', { id: data.id }, function(...[err, cat]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!cat, "Data record record is non-null" );
					if (!cat) return test.done();
					test.ok( cat.username == "admin", "Username is correct" );
					test.ok( (cat.created || 0) > 0, "Record creation date is non-zero" );
					
					test.done();
				} );
			} );
		},
		
		// app/update_category
		
		function testAPIUpdateCategory(test) {
			// test app/update_category api
			var self = this;
			var params = {"id":this.cat_id, "title":"Updated Category Title","session_id":session_id};
			
			request.json( api_url + '/app/update_category', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that cat actually got saved to storage
				storage.listFind( 'global/categories', { id: self.cat_id }, function(...[err, cat]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!cat, "Data record is non-null" );
					if (!cat) return test.done();
					test.ok( cat.username == "admin", "Username is correct" );
					test.ok( (cat.created || 0) > 0, "Record creation date is non-zero" );
					test.ok( cat.title == "Updated Category Title", "Title was updated correctly" );
					
					test.done();
				} );
			} );
		},
		
		// app/delete_category
		
		function testAPIDeleteCategory(test) {
			// test app/delete_category api
			var self = this;
			var params = {"id":this.cat_id, "session_id":session_id};
			
			request.json( api_url + '/app/delete_category', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that cat actually got deleted from storage
				storage.listFind( 'global/categories', { id: self.cat_id }, function(...[err, cat]) {
					test.ok( !err, "No error expected for missing data" );
					test.ok( !cat, "Data record should be null (deleted)" );
					
					delete self.cat_id;
					
					test.done();
				} );
			} );
		},
		
		// app/create_server_group
		
		function testAPICreateServerGroup(test) {
			// test app/create_server_group api
			var self = this;
			var params = {"title":"del gap","regexp":"dasds","master":0,"session_id":session_id};
			
			request.json( api_url + '/app/create_server_group', params, /** @type {UnitApiResponse<{id?: string}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.id, "Found new id in data" );
				
				// save group id for later
				self.group_id = data.id;
				
				// check to see that group actually got saved to storage
				storage.listFind( 'global/server_groups', { id: data.id }, function(...[err, group]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!group, "Data record record is non-null" );
					if (!group) return test.done();
					test.ok( group.title == "del gap", "Title is correct" );
					test.ok( group.regexp == "dasds", "Regexp is correct" );
					
					test.done();
				} );
			} );
		},
		
		// app/update_server_group
		
		function testAPIUpdateServerGroup(test) {
			// test app/update_server_group api
			var self = this;
			var params = {"id":this.group_id, "title":"Updated Group Title","session_id":session_id};
			
			request.json( api_url + '/app/update_server_group', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that group actually got saved to storage
				storage.listFind( 'global/server_groups', { id: self.group_id }, function(...[err, group]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!group, "Data record is non-null" );
					if (!group) return test.done();
					test.ok( group.title == "Updated Group Title", "Title was updated correctly" );
					
					test.done();
				} );
			} );
		},
		
		// app/delete_server_group
		
		function testAPIDeleteServerGroup(test) {
			// test app/delete_server_group api
			var self = this;
			var params = {"id":this.group_id, "session_id":session_id};
			
			request.json( api_url + '/app/delete_server_group', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that group actually got deleted from storage
				storage.listFind( 'global/server_groups', { id: self.group_id }, function(...[err, group]) {
					test.ok( !err, "No error expected for missing data" );
					test.ok( !group, "Data record should be null (deleted)" );
					
					delete self.group_id;
					
					test.done();
				} );
			} );
		},
		
		// app/create_api_key
		
		function testAPICreateAPIKey(test) {
			// test app/create_api_key api
			var self = this;
			var params = {"key":"35b60c12892dd4503cf3a8dbf22d3354","privileges":{"admin":0,"create_events":0,"edit_events":0,"delete_events":1,"run_events":0,"abort_events":0,"state_update":0},"active":"1","title":"test will delete","description":"dshfdwsfs","session_id":session_id};
			
			request.json( api_url + '/app/create_api_key', params, /** @type {UnitApiResponse<{id?: string, key?: string}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.id, "Found new id in data" );
				test.ok( !!data.key, "Found new api key in data" );
				
				// save api key id for later
				self.apikey_id = data.id;
				self.apikey_key = data.key;
				
				// check to see that api key actually got saved to storage
				storage.listFind( 'global/api_keys', { id: data.id }, function(...[err, api_key]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!api_key, "Data record is non-null" );
					if (!api_key) return test.done();
					test.ok( api_key.username == "admin", "Username is correct" );
					test.ok( (api_key.created || 0) > 0, "Record creation date is non-zero" );
					test.ok( !!api_key.key, "API Key record has key" );
					test.ok( api_key.key == "35b60c12892dd4503cf3a8dbf22d3354", "API Key is correct" );
					
					test.done();
				} );
			} );
		},
		
		function testAPIKeyUsage(test) {
			// try to hit an API using the API Key as auth (not a user session id)
			var self = this;
			var params = { "api_key": this.apikey_key, offset: 0, limit: 100 };
			
			request.json( api_url + '/app/get_schedule', params, /** @type {UnitApiResponse<{rows?: EventParams[]}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				test.done();
			} );
		},
		
		function testAPIKeyUnauthorized(test) {
			// try to access an API that is unauthorized for an API Key
			// an error is expected here
			var self = this;
			var params = {"title":"this should fail","description":"yo key","max_children":0,"enabled":1,"notify_success":"","notify_fail":"","web_hook":"","cpu_limit":0,"cpu_sustain":0,"memory_limit":0,"memory_sustain":0,"api_key":this.apikey_key};
			
			request.json( api_url + '/app/create_category', params, /** @type {UnitApiResponse<{id?: string}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API", err );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API", resp.statusCode );
				test.ok( "code" in data, "Found code prop in JSON response", data );
				test.ok( data.code != 0, "Code is non-zero (error is expected)", data );
				
				test.done();
			} );
		},
		
		// app/update_api_key
		
		function testAPIUpdateAPIKey(test) {
			// test app/update_api_key api
			var self = this;
			var params = {"id":this.apikey_id, "title":"Updated API Key Title","session_id":session_id};
			
			request.json( api_url + '/app/update_api_key', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that api key actually got saved to storage
				storage.listFind( 'global/api_keys', { id: self.apikey_id }, function(...[err, api_key]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!api_key, "Data record is non-null" );
					if (!api_key) return test.done();
					test.ok( api_key.username == "admin", "Username is correct" );
					test.ok( (api_key.created || 0) > 0, "Record creation date is non-zero" );
					test.ok( api_key.title == "Updated API Key Title", "Title was updated correctly" );
					
					test.done();
				} );
			} );
		},
		
		// app/get_api_keys
		
		function testAPIGetAPIKeys(test) {
			// test app/get_api_keys api
			var self = this;
			var params = { "session_id": session_id, offset: 0, limit: 100 };
			
			request.json( api_url + '/app/get_api_keys', params, /** @type {UnitApiResponse<{rows?: ApiKeyParams[]}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.rows, "Found rows in response" );
				if (!data.rows) return test.done();
				test.ok( !!data.rows.length, "Rows has length" );
				
				var api_key = Tools.findObject( data.rows, { id: self.apikey_id } );
				test.ok( !!api_key, "Found our API Key in rows" );
				if (!api_key) return test.done();
				test.ok( api_key.id == self.apikey_id, "API Key ID matches our query" );
				test.ok( api_key.username == "admin", "Username is correct" );
				test.ok( (api_key.created || 0) > 0, "Record creation date is non-zero" );
				test.ok( !!api_key.key, "API Key record has key" );
				
				test.done();
				
			} );
		},
		
		// app/get_api_key
		
		function testAPIGetAPIKey(test) {
			// test app/get_api_key api
			var self = this;
			var params = { "session_id": session_id, id: this.apikey_id };
			
			request.json( api_url + '/app/get_api_key', params, /** @type {UnitApiResponse<{api_key?: ApiKeyParams}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				var api_key = data.api_key;
				test.ok( !!api_key, "Found our API Key in data" );
				if (!api_key) return test.done();
				test.ok( api_key.id == self.apikey_id, "API Key ID matches our query" );
				test.ok( api_key.username == "admin", "Username is correct" );
				test.ok( (api_key.created || 0) > 0, "Record creation date is non-zero" );
				test.ok( !!api_key.key, "API Key record has key" );
				
				test.done();
				
			} );
		},
		
		// app/delete_api_key
		
		function testAPIDeleteAPIKey(test) {
			// test app/delete_api_key api
			var self = this;
			var params = {"id":this.apikey_id, "session_id":session_id};
			
			request.json( api_url + '/app/delete_api_key', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that api key actually got deleted from storage
				storage.listFind( 'global/api_keys', { id: self.apikey_id }, function(...[err, api_key]) {
					test.ok( !err, "No error expected for missing data" );
					test.ok( !api_key, "Data record should be null (deleted)" );
					
					delete self.apikey_id;
					
					test.done();
				} );
			} );
		},
		
		// app/create_event
		
		function testAPIKeyCredentialScrubbing(test) {
			// Exercise credential precedence and every supported transport directly.
			// Authentication must still work after credentials leave request data.
			var api_key = { id: 'unitscrubkey', key: 'UnitScrubBearerSecret', title: 'Scrub Test', active: 1, privileges: { admin: 1 } };
			var cases = ['header', 'body', 'query', 'session', 'invalid'];
			
			storage.listUnshift('global/api_keys', api_key, function(err) {
				test.ok( !err, "Created credential scrub fixture" );
				async.eachSeries(cases, function(mode, callback) {
					/** @type {{cookies: Record<string, string>, request: {headers: Record<string, string>}, params: Record<string, string>, query: Record<string, string>}} */
					var args = { cookies: {}, request: { headers: {} }, params: {}, query: {} };
					if (mode == 'header') args.request.headers['x-api-key'] = api_key.key;
					if (mode == 'body') args.params.api_key = api_key.key;
					if (mode == 'query') args.query.api_key = api_key.key;
					if (mode == 'invalid') args.params.api_key = 'UnitInvalidBearerSecret';
					if (mode == 'session') {
						args.params.session_id = session_id;
						args.params.api_key = args.query.api_key = args.request.headers['x-api-key'] = api_key.key;
					}
					
					cronicle.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
						test.ok( !args.params.api_key && !args.query.api_key && !args.request.headers['x-api-key'], mode + ": credentials removed from request" );
						if (mode == 'invalid') {
							test.ok( !!err && !err.message.match(/UnitInvalidBearerSecret/), "Invalid key error does not echo credential" );
						}
						else {
							test.ok( !err && !!user, mode + ": authentication succeeded" );
							if (!session) return callback(err || new Error("Missing session"));
							test.ok( session.type == ((mode == 'session') ? 'user' : 'api'), mode + ": correct authentication precedence" );
							test.ok( !("api_key" in session), mode + ": session does not retain bearer key" );
						}
						callback();
					});
				}, function(err) {
					storage.listFindDelete('global/api_keys', { id: api_key.id }, function(...[err]) {
						test.ok( !err, "Removed credential scrub fixture" );
						test.done();
					});
				});
			});
		},
		
		function testAPIKeyAuditAttribution(test) {
			// Capture an audit write without touching the live storage queue.
			var args = {
				user: { active: 1, privileges: {}, id: 'unitauditkey', key: 'UnitAuditBearerSecret', title: 'Audit Test' },
				request: { headers: {
					'x-api-key': 'UnitAuditBearerSecret', 'x-session-id': 'UnitSessionSecret',
					cookie: 'session_id=UnitSessionSecret', authorization: 'Bearer UnitAuditBearerSecret',
					'proxy-authorization': 'UnitProxySecret', 'user-agent': 'Unit Test'
				} }
			};
			var info = cronicle.getClientInfo(args);
			test.ok( info.api_key_id == args.user.id && info.api_title == args.user.title, "Transaction attribution uses ID and title" );
			test.ok( JSON.stringify(info).indexOf('Secret') == -1, "Transaction metadata contains no credentials" );
			test.ok( info.headers?.['user-agent'] == 'Unit Test', "Non-secret audit headers are preserved" );
			
			cronicle.logActivity.call({
				multi: { master: true },
				getSafeRequestHeaders: cronicle.getSafeRequestHeaders,
				storage: {
					enqueue: /** @param {(task: object, done: () => void) => void} task */ function(task) { task({}, function() {}); },
					listUnshift: /** @param {string} path @param {{api_key_id: string, api_title: string}} data @param {() => void} callback */ function(path, data, callback) {
						test.ok( data.api_key_id == args.user.id && data.api_title == args.user.title, "Activity attribution uses ID and title" );
						test.ok( JSON.stringify(data).indexOf('Secret') == -1, "Activity metadata contains no credentials" );
						callback();
					}
				}
			}, 'cat_create', { cat: { id: 'unitauditcat' } }, args);
			test.ok( args.request.headers['x-api-key'] == args.user.key, "Audit filtering does not mutate request headers" );
			test.done();
		},
		
		function testAPIKeyObjectDisclosure(test) {
			// Reproduce the reported privilege escalation over HTTP using disposable
			// keys.  Check storage, limited reads, legacy records, and browser updates.
			var api_key = { id: 'unitdisclosureadmin', key: 'UnitDisclosureAdminSecret', title: 'Disclosure Test', active: 1, privileges: { admin: 1 } };
			var limited_key = { id: 'unitdisclosurelimited', key: 'UnitDisclosureLimitedSecret', title: 'Limited Test', active: 1, privileges: {} };
			/** @type {{list: 'global/schedule' | 'global/categories' | 'global/api_keys', id: string, type?: string}[]} */
			var fixtures = [];
			/** @type {{type: string, mode: string}[]} */
			var cases = [];
			['category', 'event'].forEach( function(type) {
				['header', 'body', 'query', 'session'].forEach( function(mode) {
					cases.push({ type: type, mode: mode });
				});
			});
			
			async.series([
				function(callback) { storage.listUnshift('global/api_keys', api_key, callback); },
				function(callback) { storage.listUnshift('global/api_keys', limited_key, callback); },
				function(callback) {
					async.eachSeries(cases, function(item, done) {
						/** @type {EventParams & {api_key?: string, session_id?: string}} */
						var params = { title: 'Credential Disclosure Test', enabled: 0, max_children: 0 };
						/** @type {{headers: Record<string, string>}} */
						var options = { headers: {} };
						var query = '';
						if (item.type == 'event') {
							params.category = 'general';
							params.target = 'maingrp';
							params.plugin = 'testplug';
							params.params = { secret: 'PluginValueMustSurvive' };
						}
						if (item.mode == 'header') options.headers['X-API-Key'] = api_key.key;
						if (item.mode == 'body') params.api_key = api_key.key;
						if (item.mode == 'query') query = '?api_key=' + api_key.key;
						if (item.mode == 'session') {
							params.session_id = session_id;
							params.api_key = api_key.key;
						}
						
						request.json(api_url + '/app/create_' + item.type + query, params, options, /** @type {UnitApiResponse<{id?: string}>} */ function(...[err, resp, data]) {
							if (err || Buffer.isBuffer(data)) return done(err || new Error('Expected JSON response'));
							if (!data.id) return done(new Error('Missing fixture ID'));
							test.ok( !err && data.code == 0, item.type + '/' + item.mode + ": created object" );
							if (err || data.code) return done(err || new Error('Create failed'));
							/** @type {{list: 'global/schedule' | 'global/categories', id: string, type: string}} */
							var fixture = { list: (item.type == 'event') ? 'global/schedule' : 'global/categories', id: data.id, type: item.type };
							fixtures.push(fixture);
							storage.listFind(fixture.list, { id: fixture.id }, function(...[err, record]) {
								if (err || !record) return done(err || new Error('Stored fixture missing'));
								test.ok( !err && !record.api_key, "Stored object has no bearer key" );
								if (item.mode != 'session') test.ok( record.api_key_id == api_key.id && record.api_title == api_key.title, "Stored attribution uses key ID and title" );
								if (item.type == 'event') test.ok( 'params' in record && record.params.secret == 'PluginValueMustSurvive', "Plugin parameters remain intact" );
								
								// Session-authenticated updates must also discard stray credentials.
								request.json(api_url + '/app/update_' + item.type, { id: fixture.id, session_id: session_id, api_key: api_key.key }, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
									if (err || Buffer.isBuffer(data)) return done(err || new Error('Expected JSON response'));
									test.ok( !err && data.code == 0, "Session update with stray API key succeeds" );
									storage.listFind(fixture.list, { id: fixture.id }, function(...[err, record]) {
										if (err || !record) return done(err || new Error('Stored fixture missing'));
										test.ok( !err && !record.api_key, "Updated object has no bearer key" );
										done(err);
									});
								});
							});
						});
					}, callback);
				},
				function(callback) {
					// Simulate records written by an older release, without changing keys.
					async.eachSeries(fixtures, function(item, done) {
						storage.listFindUpdate(item.list, { id: item.id }, { api_key: api_key.key }, (...[err]) => done(err));
					}, callback);
				},
				function(callback) {
					var endpoints = ['get_categories', 'get_schedule', 'get_event?id=' + fixtures[4].id, 'get_api_keys'];
					async.eachSeries(endpoints, function(endpoint, done) {
						request.json(api_url + '/app/' + endpoint, { api_key: limited_key.key }, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
							if (err || Buffer.isBuffer(data)) return done(err || new Error('Expected JSON response'));
							test.ok( !err, "Limited HTTP request completed" );
							test.ok( endpoint == 'get_api_keys' ? data.code != 0 : data.code == 0, "Limited permissions remain enforced: " + endpoint );
							test.ok( JSON.stringify(data).indexOf(api_key.key) == -1, "Limited response contains no administrator bearer key" );
							done(err);
						});
					}, callback);
				},
				function(callback) {
					/** @type {{user: Extract<ApiPrincipal, {username: string, key?: never}>, resp?: ClientBootstrap}} */
					var args = { user: { username: 'limited', active: 1, privileges: {} } };
					cronicle.beforeUserLogin(args, /** @param {Error | null} [err] */ function(err) {
						test.ok( !err && JSON.stringify(args.resp).indexOf(api_key.key) == -1, "Login payload redacts legacy keys" );
						var old_sockets = cronicle.sockets;
						cronicle.sockets = { unit: { id: 'unit', disconnect() {}, _pixl_auth: true, _pixl_user: args.user, emit: /** @param {string} key @param {unknown} data */ function(key, data) {
							test.ok( JSON.stringify(data).indexOf(api_key.key) == -1, "Browser update redacts legacy keys" );
						} } };
						var legacy = { id: 'legacy', api_key: api_key.key, category: 'general', target: 'maingrp' };
						cronicle.authSocketEmit('update', { categories: [legacy], schedule: [legacy], active_jobs: { legacy: legacy } });
						cronicle.authSocketEmit('update', { categories: [legacy] });
						cronicle.sockets = old_sockets;
						test.ok( legacy.api_key == api_key.key, "Redaction does not mutate stored or cached objects" );
						callback(err);
					});
				}
			], function(err) {
				test.ok( !err, "Credential disclosure regression completed" );
				fixtures.push({ list: 'global/api_keys', id: api_key.id }, { list: 'global/api_keys', id: limited_key.id });
				async.eachSeries(fixtures, function(item, done) {
					delete cronicle.state.cursors[item.id];
					storage.listFindDelete(item.list, { id: item.id }, (...[err]) => done(err));
				}, function(err) {
					test.ok( !err, "Removed credential disclosure fixtures" );
					test.done();
				});
			});
		},
		
		function testAPICreateEventUnknownPluginParam(test) {
			// make sure create_event rejects params not defined by the selected Plugin
			var params = {
				enabled: 1,
				title: "Event with Unknown Plugin Param",
				category: "general",
				target: "maingrp",
				plugin: "testplug",
				params: { node_options: "--require=/tmp/evil.js" },
				session_id: session_id
			};
			
			request.json( api_url + '/app/create_event', params, /** @type {UnitApiResponse<{id?: string}>} */ function(...[err, resp, data]) {
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( data.code == 'event', "Unknown Plugin param was rejected by create_event" );
				test.done();
			} );
		},
		
		function testAPICreateEvent(test) {
			// test app/create_event api
			var self = this;
			var params = {
				"enabled": 1,
				"params": {
					"duration": "10",
					"progress": 1,
					"action": "Success",
					"secret": "foo"
				},
				"timing": {
					"years": [2001], // we'll run it manually first
					"minutes": [0]
				},
				"max_children": 1,
				"timeout": 300,
				"catch_up": 0,
				"timezone": cronicle.tz,
				"plugin": "testplug",
				"title": "Well Test!",
				"category": "general",
				"target": "maingrp",
				"multiplex": 0,
				"retries": 0,
				"retry_delay": 0,
				"detached": 0,
				"notify_success": "",
				"notify_fail": "",
				"web_hook": "",
				"cpu_limit": 0,
				"cpu_sustain": 0,
				"memory_limit": 0,
				"memory_sustain": 0,
				"notes": "",
				"uid": 0,
				"gid": 0,
				"cwd": "/tmp",
				"env": { "PATH": "/tmp" },
				"session_id": session_id
			};
			
			request.json( api_url + '/app/create_event', params, /** @type {UnitApiResponse<{id?: string}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.id, "Found new id in data" );
				
				// save event id for later
				self.event_id = data.id;
				
				// check to see that event actually got saved to storage
				storage.listFind( 'global/schedule', { id: data.id }, function(...[err, event]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!event, "Data record record is non-null" );
					if (!event) return test.done();
					test.ok( event.username == "admin", "Username is correct" );
					test.ok( (event.created || 0) > 0, "Record creation date is non-zero" );
					test.ok( !('uid' in event), "Event-level uid was not stored" );
					test.ok( !('gid' in event), "Event-level gid was not stored" );
					test.ok( !('cwd' in event), "Event-level cwd was not stored" );
					test.ok( !('env' in event), "Event-level env was not stored" );
					
					test.done();
				} );
			} );
		},
		
		// app/update_event
		
		function testAPIUpdateEvent(test) {
			// test app/update_event api
			var self = this;
			var params = {
				"id": this.event_id,
				"title": "Updated Event Title",
				"params": {
					"duration": "10",
					"progress": 1,
					"action": "Success",
					"secret": "foo"
				},
				"session_id": session_id
			};
			
			request.json( api_url + '/app/update_event', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that event actually got saved to storage
				storage.listFind( 'global/schedule', { id: self.event_id }, function(...[err, event]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!event, "Data record record is non-null" );
					if (!event) return test.done();
					test.ok( event.username == "admin", "Username is correct" );
					test.ok( (event.created || 0) > 0, "Record creation date is non-zero" );
					test.ok( event.title == "Updated Event Title", "New title is correct" );
					
					test.done();
				} );
			} );
		},
		
		function testAPIUpdateEventUnknownPluginParam(test) {
			// make sure update_event rejects params not defined by the Event's Plugin
			var self = this;
			var params = {
				id: this.event_id,
				params: { node_options: "--require=/tmp/evil.js" },
				session_id: session_id
			};
			
			request.json( api_url + '/app/update_event', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( data.code == 'event', "Unknown Plugin param was rejected by update_event" );
				
				// Make sure the rejected param was not persisted to the Event.
				storage.listFind( 'global/schedule', { id: self.event_id }, function(...[err, event]) {
					test.ok( !err, "No error fetching data" );
					test.ok( event && !('node_options' in event.params), "Unknown Plugin param was not stored" );
					test.done();
				} );
			} );
		},
		
		function testAPIUpdateEventEffectivePrivileges(test) {
			// A limited editor must be authorized for the complete resulting Event,
			// not only the Category and Server Group stored before the update.
			var self = this;
			const eventId = this.event_id;
			if (!eventId) {
				test.ok(false, "Missing event fixture");
				return test.done();
			}
			var api_key = {
				id: 'unitlimitededitor',
				key: 'unitlimitededitorkey',
				title: 'Unit Limited Editor',
				active: 1,
				privileges: {
					edit_events: 1,
					cat_limit: 1,
					cat_general: 1,
					grp_limit: 1,
					grp_maingrp: 1
				}
			};
			var restricted_category = {
				id: 'unitrestricted',
				title: 'Unit Restricted',
				enabled: 1,
				max_children: 0
			};
			
			storage.listUnshift( 'global/api_keys', api_key, function(err) {
				test.ok( !err, "Created limited editor API Key" );
				storage.listPush( 'global/categories', restricted_category, function(err) {
					test.ok( !err, "Created restricted Category" );
					
					/** @type {{api_key: string, id: string, target?: string, category?: string}} */
					var params = {
						api_key: api_key.key,
						id: eventId,
						target: 'allgrp'
					};
					request.json( api_url + '/app/update_event', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
						test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
						if (err || Buffer.isBuffer(data)) return test.done();
						test.ok( resp.statusCode == 200, "HTTP 200 from API" );
						test.ok( data.code == 'api', "Restricted effective target was rejected" );
						
						params = {
							api_key: api_key.key,
							id: eventId,
							category: restricted_category.id
						};
						request.json( api_url + '/app/update_event', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
							test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
							if (err || Buffer.isBuffer(data)) return test.done();
							test.ok( resp.statusCode == 200, "HTTP 200 from API" );
							test.ok( data.code == 'api', "Restricted effective Category was rejected" );
							
							storage.listFind( 'global/schedule', { id: eventId }, function(...[err, event]) {
								test.ok( !err, "No error fetching Event" );
								test.ok( event?.target == 'maingrp', "Restricted target was not persisted" );
								test.ok( event?.category == 'general', "Restricted Category was not persisted" );
								
								storage.listFindDelete( 'global/api_keys', { id: api_key.id }, function(...[err]) {
									test.ok( !err, "Removed limited editor API Key" );
									storage.listFindDelete( 'global/categories', { id: restricted_category.id }, function(...[err]) {
										test.ok( !err, "Removed restricted Category" );
										test.done();
									} );
								} );
							} );
						} );
					} );
				} );
			} );
		},
		
		function testAPIUpdateEventBadTimezone(test) {
			// test app/update_event api with a bad tz (should error out)
			var self = this;
			var params = {
				"id": this.event_id,
				"timezone": "THIS IS BAD",
				"session_id": session_id
			};
			
			request.json( api_url + '/app/update_event', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 'api', "Code is api" );
				
				// make sure event didn't get saved in storage
				storage.listFind( 'global/schedule', { id: self.event_id }, function(...[err, event]) {
					test.ok( !err, "No error fetching data" );
					test.ok( !!event, "Data record record is non-null" );
					if (!event) return test.done();
					test.ok( event.username == "admin", "Username is correct" );
					test.ok( (event.created || 0) > 0, "Record creation date is non-zero" );
					test.ok( event.timezone == cronicle.tz, "New timezone is correct (not changed)" );
					
					test.done();
				} );
			} );
		},
		
		// app/get_schedule
		
		function testAPIGetSchedule(test) {
			// test app/get_schedule api
			var self = this;
			var params = { "session_id": session_id, offset: 0, limit: 100 };
			
			request.json( api_url + '/app/get_schedule', params, /** @type {UnitApiResponse<{rows?: EventParams[]}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.rows, "Found rows in response" );
				if (!data.rows) return test.done();
				test.ok( !!data.rows.length, "Rows has length" );
				
				var event = Tools.findObject( data.rows, { id: self.event_id } );
				test.ok( !!event, "Found our event in rows" );
				if (!event) return test.done();
				test.ok( event.id == self.event_id, "Event ID matches our query" );
				test.ok( event.username == "admin", "Username is correct" );
				test.ok( (event.created || 0) > 0, "Record creation date is non-zero" );
				
				test.done();
				
			} );
		},
		
		// app/get_event
		
		function testAPIGetEvent(test) {
			// test app/get_event api
			var self = this;
			var params = { "session_id": session_id, id: this.event_id };
			
			request.json( api_url + '/app/get_event', params, /** @type {UnitApiResponse<{event?: EventParams}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				var event = data.event;
				test.ok( !!event, "Found our event in data" );
				if (!event) return test.done();
				test.ok( event.id == self.event_id, "Event ID matches our query" );
				test.ok( event.username == "admin", "Username is correct" );
				test.ok( (event.created || 0) > 0, "Record creation date is non-zero" );
				
				test.done();
				
			} );
		},
		
		function testAPIEventVisibilityBoundaries(test) {
			// Protected Event and active Job definitions must be filtered before
			// they enter HTTP, login bootstrap, or Socket.IO payloads.
			var self = this;
			/** @type {Record<string, FinishingJob>} */
			var old_active_jobs;
			var api_key = {
				id: 'unitlimitedviewer',
				key: 'unitlimitedviewerkey',
				title: 'Unit Limited Viewer',
				active: 1,
				privileges: {
					cat_limit: 1,
					cat_general: 1,
					grp_limit: 1,
					grp_maingrp: 1
				}
			};
			var restricted_category = {
				id: 'unitprivate',
				title: 'Unit Private',
				enabled: 1,
				max_children: 0
			};
			var restricted_event = {
				id: 'unitprivateevent',
				title: 'Unit Private Event',
				enabled: 0,
				category: restricted_category.id,
				target: 'allgrp',
				plugin: 'shellplug',
				params: { script: 'UNIT_PRIVATE_SCRIPT', annotate: 0, json: 0 }
			};
			if (!this.event_id) throw new Error("Missing unit event");
			var allowed_event = {
				id: this.event_id,
				category: 'general',
				target: 'maingrp'
			};
			var allowed_job = {
				...localJob('unitallowedjob'),
				api_key: 'UnitLegacyJobBearerSecret',
				event: allowed_event.id,
				event_title: 'Unit Allowed Job',
				category: 'general',
				target: cronicle.server.hostname,
				params: { script: 'UNIT_ALLOWED_SCRIPT' }
			};
			var category_restricted_job = {
				...localJob('unitprivatecatjob'),
				event: restricted_event.id,
				event_title: 'Unit Category Restricted Job',
				category: restricted_category.id,
				target: 'maingrp',
				params: { script: 'UNIT_PRIVATE_CATEGORY_SCRIPT' }
			};
			var group_restricted_job = {
				...localJob('unitprivategrpjob'),
				event: 'unitprivategroupevent',
				event_title: 'Unit Group Restricted Job',
				category: 'general',
				target: 'allgrp',
				params: { script: 'UNIT_PRIVATE_GROUP_SCRIPT' }
			};
			
			async.series([
				function(callback) {
					storage.listUnshift( 'global/api_keys', api_key, callback );
				},
				function(callback) {
					storage.listPush( 'global/categories', restricted_category, callback );
				},
				function(callback) {
					storage.listUnshift( 'global/schedule', restricted_event, callback );
				},
				function(callback) {
					// Use synthetic in-memory Jobs so this test cannot launch processes.
					old_active_jobs = cronicle.activeJobs;
					cronicle.activeJobs = {};
					cronicle.activeJobs[ allowed_job.id ] = allowed_job;
					cronicle.activeJobs[ category_restricted_job.id ] = category_restricted_job;
					cronicle.activeJobs[ group_restricted_job.id ] = group_restricted_job;
					callback();
				},
				function(callback) {
					var params = { api_key: api_key.key, offset: 0, limit: 100 };
					request.json( api_url + '/app/get_schedule', params, /** @type {UnitApiResponse<{rows?: EventParams[], list?: {length: number}}>} */ function(...[err, resp, data]) {
						test.ok( !err && !Buffer.isBuffer(data), "No error requesting limited schedule" );
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						test.ok( resp.statusCode == 200, "HTTP 200 from limited schedule API" );
						test.ok( data.code == 0, "Limited schedule request succeeded" );
						if (!data.rows || !data.list) return callback(new Error('Missing schedule rows or list'));
						test.ok( !!Tools.findObject(data.rows, { id: self.event_id }), "Allowed Event was returned" );
						test.ok( !Tools.findObject(data.rows, { id: restricted_event.id }), "Protected Event was filtered from HTTP" );
						test.ok( data.list.length == data.rows.length, "Filtered list metadata matches visible Events" );
						callback();
					} );
				},
				function(callback) {
					var params = { api_key: api_key.key };
					request.json( api_url + '/app/get_active_jobs', params, /** @type {UnitApiResponse<{jobs?: Record<string, JobIdentity & {api_key?: string}>}>} */ function(...[err, resp, data]) {
						test.ok( !err && !Buffer.isBuffer(data), "No error requesting limited active Jobs" );
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						test.ok( resp.statusCode == 200, "HTTP 200 from limited active Jobs API" );
						test.ok( data.code == 0, "Limited active Jobs request succeeded" );
						if (!data.jobs) return callback(new Error('Missing active jobs'));
						test.ok( !!data.jobs[allowed_job.id], "Allowed active Job was returned" );
						test.ok( !data.jobs[allowed_job.id].api_key, "Active Jobs API redacts legacy bearer key" );
						test.ok( !data.jobs[category_restricted_job.id], "Category-restricted active Job was filtered from HTTP" );
						test.ok( !data.jobs[group_restricted_job.id], "Group-restricted active Job was filtered from HTTP" );
						test.ok( Tools.numKeys(data.jobs) == 1, "Only one visible active Job was returned" );
						callback();
					} );
				},
				function(callback) {
					var params = { session_id: session_id };
					request.json( api_url + '/app/get_active_jobs', params, /** @type {UnitApiResponse<{jobs?: Record<string, JobIdentity & {api_key?: string}>}>} */ function(...[err, resp, data]) {
						test.ok( !err && !Buffer.isBuffer(data), "No error requesting administrator active Jobs" );
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						test.ok( resp.statusCode == 200, "HTTP 200 from administrator active Jobs API" );
						test.ok( data.code == 0, "Administrator active Jobs request succeeded" );
						if (!data.jobs) return callback(new Error('Missing active jobs'));
						test.ok( !!data.jobs[allowed_job.id], "Administrator received allowed active Job" );
						test.ok( !!data.jobs[category_restricted_job.id], "Administrator received category-restricted active Job" );
						test.ok( !!data.jobs[group_restricted_job.id], "Administrator received group-restricted active Job" );
						callback();
					} );
				},
				function(callback) {
					request.json(api_url + '/app/get_job_status', { api_key: api_key.key, id: allowed_job.id }, /** @type {UnitApiResponse<{job?: JobIdentity & {api_key?: string}}>} */ function(...[err, resp, data]) {
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						test.ok( !err && data.code == 0, "Limited user can read allowed live Job status" );
						test.ok( data.job && !data.job.api_key, "Live Job status redacts legacy bearer key" );
						callback(err);
					});
				},
				function(callback) {
					var params = { api_key: api_key.key, id: restricted_event.id };
					request.json( api_url + '/app/get_event', params, /** @type {UnitApiResponse<{event?: EventParams}>} */ function(...[err, resp, data]) {
						test.ok( !err && !Buffer.isBuffer(data), "No error requesting protected Event" );
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						test.ok( resp.statusCode == 200, "HTTP 200 from protected Event API" );
						test.ok( data.code == 'api', "Protected individual Event was rejected" );
						callback();
					} );
				},
				function(callback) {
					/** @type {{user: typeof api_key, resp?: ClientBootstrap}} */
					var args = { user: api_key };
					cronicle.beforeUserLogin( args, /** @param {Error | null} [err] */ function(err) {
						test.ok( !err, "Login bootstrap data loaded" );
						if (!args.resp?.schedule) return callback(err || new Error('Missing login schedule'));
						test.ok( !!Tools.findObject(args.resp.schedule, { id: self.event_id }), "Allowed Event was present at login" );
						test.ok( !Tools.findObject(args.resp.schedule, { id: restricted_event.id }), "Protected Event was filtered from login" );
						test.ok( !!args.resp.activeJobs[allowed_job.id], "Allowed active Job was present at login" );
						test.ok( !args.resp.activeJobs[category_restricted_job.id], "Category-restricted active Job was filtered from login" );
						test.ok( !args.resp.activeJobs[group_restricted_job.id], "Group-restricted active Job was filtered from login" );
						callback();
					} );
				},
				function(callback) {
					storage.listGet( 'global/server_groups', 0, 0, function(...[err, groups]) {
						test.ok( !err, "Server Groups loaded for socket test" );
						if (err) return callback(err);
						
						var old_sockets = cronicle.sockets;
						/** @typedef {{schedule: {id?: string}[], active_jobs: Record<string, ScopedRecord>}} StatusPayload */
						/** @type {Partial<Record<'limited' | 'admin' | 'unbound' | 'master', StatusPayload>>} */
						const received = {};
						cronicle.sockets = {
							limited: {
								id: 'limited', disconnect() {},
								_pixl_auth: true,
								_pixl_user: api_key,
								emit: /** @param {string} key @param {StatusPayload} data */ function(key, data) { received.limited = data; }
							},
							admin: {
								id: 'admin', disconnect() {},
								_pixl_auth: true,
								_pixl_user: { username: 'admin', active: 1, privileges: { admin: 1 } },
								emit: /** @param {string} key @param {StatusPayload} data */ function(key, data) { received.admin = data; }
							},
							unbound: {
								id: 'unbound', disconnect() {},
								_pixl_auth: true,
								emit: /** @param {string} key @param {StatusPayload} data */ function(key, data) { received.unbound = data; }
							},
							master: {
								id: 'master', disconnect() {},
								_pixl_auth: true,
								_pixl_master: true,
								emit: /** @param {string} key @param {StatusPayload} data */ function(key, data) { received.master = data; }
							}
						};
						var socket_data = {
							schedule: [allowed_event, restricted_event],
							active_jobs: cronicle.getAllActiveJobs(true)
						};
						cronicle.authSocketEmit( 'status', socket_data, groups );
						cronicle.sockets = old_sockets;
						
						const {limited: limited_payload, admin: admin_payload, master: master_payload, unbound: unbound_payload} = received;
						test.ok( !!limited_payload, "Limited socket received a schedule update" );
						if (!limited_payload || !admin_payload || !master_payload) return callback(new Error('Missing socket status update'));
						test.ok( limited_payload.schedule.length == 1, "Limited socket received one visible Event" );
						test.ok( limited_payload.schedule[0].id == self.event_id, "Limited socket received only the allowed Event" );
						test.ok( !!limited_payload.active_jobs[allowed_job.id], "Limited socket received allowed active Job" );
						test.ok( !limited_payload.active_jobs[category_restricted_job.id], "Limited socket did not receive category-restricted active Job" );
						test.ok( !limited_payload.active_jobs[group_restricted_job.id], "Limited socket did not receive group-restricted active Job" );
						test.ok( admin_payload.schedule.length == 2, "Administrator socket received all Events" );
						test.ok( !!admin_payload.active_jobs[category_restricted_job.id], "Administrator socket received all active Jobs" );
						test.ok( !unbound_payload, "Socket without a bound user received no schedule" );
						test.ok( master_payload === socket_data, "Master socket received the original cluster status payload" );
						test.ok( !!master_payload.active_jobs[group_restricted_job.id], "Master socket received all active Jobs" );
						test.ok( Tools.numKeys(socket_data.active_jobs) == 3, "Socket filtering did not mutate the source payload" );
						callback();
					} );
				},
				function(callback) {
					cronicle.activeJobs = old_active_jobs;
					
					async.parallel([
						function(done) { storage.listFindDelete( 'global/schedule', { id: restricted_event.id }, done ); },
						function(done) { storage.listFindDelete( 'global/categories', { id: restricted_category.id }, done ); },
						function(done) { storage.listFindDelete( 'global/api_keys', { id: api_key.id }, done ); }
					], callback);
				}
			], function(err) {
				test.ok( !err, "Event visibility test setup and cleanup succeeded" );
				test.done();
			} );
		},
		
		// app/run_event
		
		function testAPIRunEventEffectiveTargetPrivilege(test) {
			// A group-limited API Key may run the stored Event, but it must not use
			// the override feature to redirect the effective Job to another group.
			var self = this;
			var api_key = {
				id: 'unitlimitedrunner',
				key: 'unitlimitedrunnerkey',
				title: 'Unit Limited Runner',
				active: 1,
				privileges: {
					run_events: 1,
					cat_limit: 1,
					cat_general: 1,
					grp_limit: 1,
					grp_maingrp: 1
				}
			};
			
			storage.listUnshift( 'global/api_keys', api_key, function(err) {
				test.ok( !err, "Created limited runner API Key" );
				
				var params = {
					api_key: api_key.key,
					id: self.event_id,
					target: 'allgrp'
				};
				request.json( api_url + '/app/run_event', params, /** @type {UnitApiResponse<{ids?: string[]}>} */ function(...[err, resp, data]) {
					test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
					if (err || Buffer.isBuffer(data)) return test.done();
					test.ok( resp.statusCode == 200, "HTTP 200 from API" );
					test.ok( data.code == 'api', "Restricted effective target was rejected" );
					
					storage.listFindDelete( 'global/api_keys', { id: api_key.id }, function(...[err]) {
						test.ok( !err, "Removed limited runner API Key" );
						test.done();
					} );
				} );
			} );
		},
		
		function testAPIRunEventOverrideBoundaries(test) {
			// Exercise real HTTP authentication and dispatch, but capture the final
			// Job instead of spawning a process.  Even the pre-fix exploit is safe.
			var self = this;
			var original_launch = cronicle.launchLocalJob;
			/** @type {LocalLaunch | null} */
			var captured_job = null;
			var api_key = {
				id: 'unitoverriderunner', key: 'unitoverriderunnerkey',
				title: 'Unit Override Runner', active: 1,
				privileges: { run_events: 1, cat_limit: 1, cat_general: 1, grp_limit: 1, grp_maingrp: 1 }
			};
			var hostile = {
				plugin: 'shellplug', command: '/not/a/real/command',
				uid: 0, gid: 0, cwd: '/tmp', env: { NODE_OPTIONS: 'untrusted' },
				update_event: { plugin: 'shellplug' }, 'update_event/plugin': 'shellplug',
				chain: 'restricted_event', chain_error: 'restricted_event',
				'chain_params/script': 'untrusted', 'env/NODE_OPTIONS': 'untrusted',
				category: 'restricted', queue: 1, detached: 1, multiplex: 1,
				complete: 1, special_shutdown: 1, 'constructor/cronicle_probe': 1,
				params: { duration: '2', script: 'untrusted', secret: 'untrusted' },
				timeout: 123, notify_fail: 'runner@localhost'
			};
			
			cronicle.launchLocalJob = /** @param {LocalLaunch} job */ function(job) { captured_job = job; };
			
			async.series([
				function(callback) {
					storage.listUnshift( 'global/api_keys', api_key, callback );
				},
				function(callback) {
					// Confirm this credential cannot edit the Event definition.
					request.json( api_url + '/app/update_event', {
						api_key: api_key.key, id: self.event_id, plugin: 'shellplug'
					}, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						test.ok( !err && data.code == 'api', "Run-only key cannot change the saved Plugin" );
						callback(err);
					} );
				},
				function(callback) {
					// Cover JSON bodies, query strings, title lookup, full UI objects,
					// and webhook payloads that must stay nested as opaque post_data.
					var cases = [
						{ name: 'JSON', body: Tools.mergeHashes(hostile, { id: self.event_id, api_key: api_key.key }) },
						{ name: 'GET', query: {
							id: self.event_id, api_key: api_key.key, plugin: 'shellplug',
							'params/duration': '2', 'params/script': 'untrusted',
							'params/secret': 'untrusted', 'update_event/plugin': 'shellplug',
							'plugin/id': 'shellplug', 'category/id': 'restricted',
							'constructor/cronicle_probe': 1, 'params/__proto__': 'untrusted'
						} },
						{ name: 'UI session', body: Tools.mergeHashes(hostile, {
							title: 'Updated Event Title', session_id: session_id
						}) },
						{ name: 'post_data', query: {
							id: self.event_id, api_key: api_key.key, post_data: 1,
							plugin: 'shellplug', 'params/duration': '2'
						}, body: hostile }
					];
					
					async.eachSeries( cases, function(item, done) {
						captured_job = null;
						var url = api_url + '/app/run_event' + (item.query ? Tools.composeQueryString(item.query) : '');
						request.json( url, item.body || null, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
							if (err || Buffer.isBuffer(data)) return done(err || new Error('Expected JSON response'));
							test.ok( !err && data.code == 0, item.name + ": request succeeded" );
							test.ok( !!captured_job, item.name + ": job reached dispatch" );
							if (captured_job) {
								const launched = captured_job;
								test.ok( !captured_job.api_key, "Job does not contain a bearer key" );
								if (item.name != 'UI session') test.ok( captured_job.api_key_id == api_key.id, "API job attribution uses non-secret key ID" );
								test.ok( captured_job.plugin == 'testplug', "Saved Plugin is preserved" );
								test.ok( captured_job.command == 'bin/test-plugin.js', "Command comes from the saved Plugin" );
								test.ok( captured_job.category == 'general', "Saved category is preserved" );
								test.ok( captured_job.params.duration == '2', "Declared parameter override is preserved" );
								test.ok( captured_job.params.action == 'Success', "Sparse params retain saved values" );
								test.ok( captured_job.params.secret == 'Will not be shown in Event UI', "Hidden param uses trusted Plugin value" );
								test.ok( !('script' in captured_job.params), "Substituted Plugin parameter is discarded" );
								['update_event', 'chain_params', 'complete', 'special_shutdown', 'uid', 'gid', 'cwd', 'env'].forEach( function(key) {
									test.ok( !(key in launched), "Untrusted " + key + " is absent" );
								} );
								test.ok( !captured_job.chain && !captured_job.chain_error, "Caller cannot inject Event chains" );
								test.ok( !captured_job.queue && !captured_job.detached && !captured_job.multiplex, "Saved execution settings are preserved" );
								if (item.name == 'JSON') {
									test.ok( captured_job.timeout == 123, "Timeout override is preserved" );
									test.ok( captured_job.notify_fail == 'runner@localhost', "Notification override is preserved" );
								}
								if (item.name == 'post_data') {
									test.ok( (captured_job.post_data && typeof captured_job.post_data === 'object' && 'plugin' in captured_job.post_data && captured_job.post_data.plugin) == 'shellplug', "Webhook body remains opaque job data" );
								}
							}
							test.ok( !Reflect.has(Object, 'cronicle_probe'), "Slash notation did not mutate an inherited constructor" );
							Reflect.deleteProperty(Object, 'cronicle_probe');
							done(err);
						} );
					}, callback );
				},
				function(callback) {
					storage.listFindUpdate( 'global/api_keys', { id: api_key.id }, {
						privileges: Tools.mergeHashes(api_key.privileges, { job_read_only: 1 })
					}, callback );
				},
				function(callback) {
					captured_job = null;
					request.json( api_url + '/app/run_event', Tools.mergeHashes(hostile, {
						id: self.event_id, api_key: api_key.key, 'params/duration': '3'
					}), /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						test.ok( !err && data.code == 0, "Read-only runner can run the saved Event" );
						test.ok( captured_job && captured_job.params.duration == '10', "Read-only runner cannot customize params" );
						test.ok( captured_job && captured_job.timeout == 300, "Read-only runner cannot customize timeout" );
						callback(err);
					} );
				}
			], function(err) {
				// Always restore process launch before the rest of the suite runs.
				cronicle.launchLocalJob = original_launch;
				test.ok( !err, "Override boundary requests completed" );
				storage.listFindDelete( 'global/api_keys', { id: api_key.id }, function(...[err]) {
					test.ok( !err, "Removed override runner API Key" );
					test.done();
				} );
			} );
		},
		
		function testAPIChainRestrictionPersistence(test) {
			// Exercise HTTP authentication and real storage, including simultaneous
			// creates of the same custom ID.  Process dispatch is captured below.
			var key = {
				id: 'unitchaineditor', key: 'unitchaineditorkey', title: 'Chain Editor', active: 1,
				privileges: { create_events: 1, edit_events: 1, run_events: 1, cat_limit: 1, cat_general: 1 }
			};
			var event = {
				id: 'unitchainflag', title: 'Chain Policy Test', enabled: 1,
				category: 'general', target: 'maingrp', plugin: 'testplug', params: {}, chain_disabled: false
			};
			var original_launch = cronicle.launchLocalJob;
			/** @type {LocalLaunch | null} */
			var captured_job = null;
			cronicle.launchLocalJob = /** @param {LocalLaunch} job */ function(job) { captured_job = job; };
			
			async.series([
				function(done) { storage.listUnshift('global/api_keys', key, done); },
				function(done) {
					async.map([1, 2], function(unused, next) {
						request.json(api_url + '/app/create_event', Tools.mergeHashes(event, { api_key: key.key }), /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
							if (err || Buffer.isBuffer(data)) return next(err || new Error('Expected JSON response'));
							next(err, data);
						});
					}, function(err, results) {
						test.ok(!err, "Concurrent create requests completed");
						if (!err) test.ok(results?.filter(function(data) { return data.code === 0; }).length == 1, "Exactly one concurrent create succeeds");
						done(err);
					});
				},
				function(done) {
					var cases = [
						{ method: 'update_event', params: { api_key: key.key, chain: 'missingtarget' }, denied: true },
						{ method: 'update_event', params: { api_key: key.key, chain_error: 'missingtarget' }, denied: true },
						{ method: 'update_event', params: { session_id: session_id, chain_disabled: false } },
						{ method: 'update_event', params: { session_id: session_id, chain: 'missingtarget' }, denied: true },
						{ method: 'run_event', params: { api_key: key.key, chain_disabled: false } },
						{ method: 'run_event', params: { session_id: session_id, chain_disabled: false } }
					];
					async.eachSeries(cases, function(item, next) {
						captured_job = null;
						request.json(api_url + '/app/' + item.method, Tools.mergeHashes(item.params, { id: event.id }), /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
							if (err || Buffer.isBuffer(data)) return next(err || new Error('Expected JSON response'));
							test.ok(!err && !!data.code == !!item.denied, "HTTP chain policy: " + item.method + ' ' + JSON.stringify(item.params));
							if (item.method == 'run_event') test.ok(captured_job && captured_job.chain_disabled === true, "HTTP job inherits permanent flag for restricted and admin callers");
							next(err);
						});
					}, done);
				},
				function(done) {
					storage.listFind('global/schedule', { id: event.id }, function(...[err, saved]) {
						test.ok(!err && saved && saved.chain_disabled === true, "Real storage retains flag after admin attempts to clear it");
						done(err);
					});
				}
			], function(err) {
				cronicle.launchLocalJob = original_launch;
				test.ok(!err, "HTTP chain policy requests completed");
				delete cronicle.state.cursors[event.id];
				async.parallel([
					function(done) { storage.listFindDelete('global/schedule', { id: event.id }, done); },
					function(done) { storage.listFindDelete('global/api_keys', { id: key.id }, done); }
				], function(err) {
					test.ok(!err, "HTTP chain policy fixtures removed");
					test.done();
				});
			});
		},
		
		function testAPIRunEvent(test) {
			// test app/run_event api
			// run event manually, specify an override
			var self = this;
			var params = {
				"session_id": session_id, 
				id: this.event_id,
				notify_fail: 'test@test.com'
			};
			
			request.json( api_url + '/app/run_event', params, /** @type {UnitApiResponse<{ids?: string[]}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.ids, "Found ids in response" );
				if (!data.ids) return test.done();
				test.ok( data.ids.length == 1, "Data ids has length of 1" );
				test.ok( !!data.ids[0], "Found Job ID in response data" );
				
				var job_id = data.ids[0];
				self.job_id = job_id;
				
				// wait a few seconds here for job to start and get to around 50%
				setTimeout( function() {
					test.done();
				}, 1000 * 5 );
				
			} );
		},
		
		function testJobInProgress(test) {
			// make sure job is in progress
			var self = this;
			var all_jobs = cronicle.getAllActiveJobs();
			var job = this.job_id && all_jobs[ this.job_id ];
			
			test.ok( !!job, "Found our job in active list" );
			if (!job) return test.done();
			test.ok( job.event == this.event_id, "Job has correct Event ID" );
			test.ok( (job.progress || 0) > 0, "Job has positive progress" );
			test.ok( job.notify_fail == "test@test.com", "Our notify_fail override made it in" );
			test.ok( !!job.pid, "Job has a PID" );
			
			// try to ping pid
			var ping = false;
			try { if (job.pid) ping = process.kill( job.pid, 0 ); }
			catch (e) {;}
			test.ok( !!ping, "Job PID was successfully pinged" );
			
			// force cronicle to measure mem/cpu
			cronicle.monitorServerResources( /** @param {Error} [err] */ function(err) {
				test.ok( !err, "No error calling monitorServerResources", err );
				test.done();
			} );
		},
		
		// app/get_job_status
		
		function testAPIGetJobStatus(test) {
			// test app/get_job_status api
			var self = this;
			var params = {
				"session_id": session_id, 
				id: this.job_id
			};
			
			request.json( api_url + '/app/get_job_status', params, /** @type {UnitApiResponse<{job?: {id: string, progress: number, cpu: {count: number}, mem: {count: number}}}>} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				test.ok( !!data.job, "Found job in data" );
				if (!data.job) return test.done();
				
				var job = data.job;
				test.ok( job.id == self.job_id, "Job ID matches" );
				test.ok( (job.progress || 0) > 0, "Job progress is still non-zero" );
				
				test.ok( !!job.cpu, "Job has CPU metrics" );
				test.ok( job.cpu.count > 0, "Job CPU count is non-zero" );
				
				test.ok( !!job.mem, "Job has memory metrics" );
				test.ok( job.mem.count > 0, "Job memory count is non-zero" );
				
				test.done();
				
			} );
		},
		
		// app/update_job
		
		function testAPIUpdateJob(test) {
			// test app/update_job api
			var self = this;
			var params = {
				"session_id": session_id, 
				id: this.job_id,
				notify_fail: 'test2@test.com'
			};
			
			request.json( api_url + '/app/update_job', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				var all_jobs = cronicle.getAllActiveJobs();
				var job = self.job_id && all_jobs[ self.job_id ];
				
				test.ok( !!job, "Found our job in active list" );
				if (!job) return test.done();
				test.ok( job.event == self.event_id, "Job has correct Event ID" );
				test.ok( job.notify_fail == "test2@test.com", "Our notify_fail update was applied" );
				
				test.done();
				
			} );
		},
		
		// wait for job to complete
		
		function testWaitJobComplete(test) {
			// go into wait loop while job is still in progress
			var self = this;
			var params = {
				"session_id": session_id, 
				id: this.job_id,
				need_log: 1
			};
			/** @type {JobDetailsFields & {code: string | number}} */
			var details = { code: 1 };
			var count = 0;
			
			async.doWhilst(
				function (callback) {
					// poll get_job_details API
					request.json( api_url + '/app/get_job_details', params, /** @type {UnitApiResponse<JobDetailsFields>} */ function(...[err, resp, data]) {
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						if (err) return callback(err);
						if (resp.statusCode != 200) return callback(new Error("HTTP " + resp.statusCode + " " + resp.statusMessage));
						
						// e-brake to prevent infinite loop
						if (count++ > 100) return callback(new Error("Too many loop iterations polling get_job_details API"));
						
						details = data;
						setTimeout( callback, 500 );
					} );
				},
				function () { return (details.code != 0); },
				function (err) {
					// job is complete
					var job = details.job;
					
					test.ok( !!job, "Got job details in response", err );
					if (!job) return test.done();
					test.ok( job.id == self.job_id, "Job ID matches" );
					test.ok( !!job.complete, "Job is marked as complete" );
					test.ok( job.code == 0, "Job is not marked as an error" );
					test.ok( !!job.perf, "Job has perf metrics" );
					test.ok( !!job.pid, "Job record still has a pid" );
					self.job_log_token = details.token;
					test.ok(LogToken.verify(config.secret_key, details.token, 'download_job_log', job.id, server.hostname), 'Job details issues an archived download token');
					
					// job pid should be dead at this point
					var ping = false;
					try { if (job.pid) ping = process.kill( job.pid, 0 ); }
					catch (e) {;}
					test.ok( !ping, "Job PID is dead" );
					
					test.done();
				}
			);
		},
		
		// app/get_job_log
		
		function testAPIGetJobLog(test) {
			// test get_job_log API (raw HTTP get, not a JSON API)
			var self = this;
			var token = this.job_log_token;
			
			request.get( api_url + '/app/get_job_log?id=' + this.job_id + '&t=' + token, function(...[err, resp, data]) {
				
				test.ok( !err, "No error requesting API" );
				if (err) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( !!data, "Got data buffer" );
				test.ok( data.length > 0, "Data buffer has length" );
				test.ok( data.toString().match(/success/i), "Log buffer contains expected string" );
				
				test.done();
				
			} );
		},
		
		function testAPIGetJobLogAuthorization(test) {
			// Standard authentication must enforce the completed Job's Category and
			// Server Group before streaming the same log accepted by token auth.
			var self = this;
			var api_key = {
				id: 'unitlimitedlogreader',
				key: 'unitlimitedlogreaderkey',
				title: 'Unit Limited Log Reader',
				active: 1,
				privileges: {
					cat_limit: 1,
					grp_limit: 1
				}
			};
			
			storage.listUnshift( 'global/api_keys', api_key, function(err) {
				test.ok( !err, "Created limited log reader API Key" );
				
				var url = api_url + '/app/get_job_log?id=' + self.job_id + '&api_key=' + api_key.key;
				request.get( url, function(...[err, resp, data]) {
					if (err) { test.ok(false, err.message); return test.done(); }
					test.ok( !err, "No transport error requesting restricted Job log" );
					test.ok( resp.statusCode == 200, "HTTP 200 with API authorization response" );
					test.ok( data.toString().match(/required privileges/i), "Restricted Job log request was denied" );
					test.ok( !data.toString().match(/success/i), "Restricted Job log content was not returned" );
					
					storage.listFindDelete( 'global/api_keys', { id: api_key.id }, function(...[err]) {
						test.ok( !err, "Removed limited log reader API Key" );
						
						url = api_url + '/app/get_job_log?id=' + self.job_id + '&session_id=' + session_id;
						request.get( url, function(...[err, resp, data]) {
							if (err) { test.ok(false, err.message); return test.done(); }
							test.ok( !err, "No transport error requesting authorized Job log" );
							test.ok( resp.statusCode == 200, "Authorized Job log returned HTTP 200" );
							test.ok( data.toString().match(/success/i), "Authorized Job log content was returned" );
							test.done();
						} );
					} );
				} );
			} );
		},
		
		// app/get_event_history
		
		function testAPIGetEventHistory(test) {
			// go into wait loop while event history is being written
			var self = this;
			var params = {
				"session_id": session_id, 
				id: this.event_id,
				offset: 0,
				limit: 100
			};
			/** @type {HistoryFields} */
			var details = { rows: [] };
			var count = 0;
			
			async.doWhilst(
				function (callback) {
					// poll get_event_history API
					request.json( api_url + '/app/get_event_history', params, /** @type {UnitApiResponse<HistoryFields>} */ function(...[err, resp, data]) {
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						if (err) return callback(err);
						if (resp.statusCode != 200) return callback(new Error("HTTP " + resp.statusCode + " " + resp.statusMessage));
						
						// e-brake to prevent infinite loop
						if (count++ > 10) return callback(new Error("Too many loop iterations polling get_event_history API"));
						
						details = data;
						setTimeout( callback, 500 );
					} );
				},
				function () { return ( !details.rows || !details.rows.length ); },
				function (err) {
					// history is written
					var stub = details.rows && details.rows[0];
					
					test.ok( !!stub, "Got event history in response" );
					if (!stub) return test.done();
					test.ok( stub.id == self.job_id, "History ID matches Job ID" );
					test.ok( stub.code == 0, "Correct code in history item" );
					test.ok( stub.event == self.event_id, "History item Event ID matching Event ID" );
					test.ok( stub.elapsed > 0, "History item has non-zero elapsed time" );
					test.ok( stub.action == "job_complete", "History item has correct action" );
					
					test.done();
				}
			);
		},
		
		// app/get_history
		
		function testAPIGetHistory(test) {
			// go into wait loop while history is being written
			var self = this;
			var params = {
				"session_id": session_id,
				offset: 0,
				limit: 100
			};
			/** @type {HistoryFields} */
			var details = { rows: [] };
			var count = 0;
			
			async.doWhilst(
				function (callback) {
					// poll get_history API
					request.json( api_url + '/app/get_history', params, /** @type {UnitApiResponse<HistoryFields>} */ function(...[err, resp, data]) {
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						if (err) return callback(err);
						if (resp.statusCode != 200) return callback(new Error("HTTP " + resp.statusCode + " " + resp.statusMessage));
						
						// e-brake to prevent infinite loop
						if (count++ > 10) return callback(new Error("Too many loop iterations polling get_history API"));
						
						details = data;
						setTimeout( callback, 500 );
					} );
				},
				function () { return ( !details.rows || !details.rows.length ); },
				function (err) {
					// history is written
					var stub = details.rows && details.rows[0];
					
					test.ok( !!stub, "Got event history in response" );
					if (!stub) return test.done();
					test.ok( stub.id == self.job_id, "History ID matches Job ID" );
					test.ok( stub.code == 0, "Correct code in history item" );
					test.ok( stub.event == self.event_id, "History item Event ID matching Event ID" );
					test.ok( stub.elapsed > 0, "History item has non-zero elapsed time" );
					test.ok( stub.action == "job_complete", "History item has correct action" );
					
					test.done();
				}
			);
		},
		
		function testAPIGetHistoryCategoryIsolation(test) {
			// Exercise the real API and privilege checks against shared history rows.
			// The same filtering must apply to session users and API Keys, without
			// altering stored records or changing the global pagination offsets.
			var rows = [
				{ id: 'allowedjob', category: 'general', action: 'job_complete', event_title: 'Allowed Event' },
				{
					id: 'secretjob', category: 'finance', action: 'job_complete',
					event_title: 'PAYROLL SECRET EXPORT', category_title: 'Finance',
					hostname: 'restrictedhost', description: 'Database authentication failed',
					plugin_title: 'Secret Plugin', label: 'Secret Label', time_start: 123, elapsed: 10,
					future_metadata: { secret: 'Fields added later must also remain hidden' }
				},
				{ id: 'deletedjob', category: 'finance', action: 'job_delete', event_title: 'Deleted Secret' }
			];
			var original = JSON.stringify(rows);
			/** @typedef {(path: string, offset: number, limit: number, callback: (err: Error | null, items?: typeof rows, header?: {length: number}) => void) => void} HistoryRead */
			const api = Object.assign(new (require('./api.js'))(), {
				storage: {
					/** @type {HistoryRead} */
					listGet() { throw new Error('Missing fixture list'); }
				}
			});
			var list = { length: rows.length };
			/** @type {{title: string, privileges: Record<string, number>, key?: string, offset: number, limit: number, ids: string[]}[]} */
			var cases = [
				{ title: 'Restricted session user', privileges: { cat_limit: 1, cat_general: 1 }, offset: 0, limit: 3, ids: ['allowedjob'] },
				{ title: 'Restricted API Key', key: 'testkey', privileges: { cat_limit: 1, cat_general: 1 }, offset: 0, limit: 3, ids: ['allowedjob'] },
				{ title: 'Entirely hidden page', privileges: { cat_limit: 1, cat_general: 1 }, offset: 1, limit: 1, ids: [] },
				{ title: 'No allowed categories', privileges: { cat_limit: 1 }, offset: 0, limit: 3, ids: [] },
				{ title: 'Explicitly allowed category', privileges: { cat_limit: 1, cat_finance: 1 }, offset: 1, limit: 1, ids: ['secretjob'] },
				{ title: 'Administrator bypass', privileges: { admin: 1, cat_limit: 1 }, offset: 0, limit: 3, ids: ['allowedjob', 'secretjob', 'deletedjob'] },
				{ title: 'Unrestricted user', privileges: {}, offset: 0, limit: 3, ids: ['allowedjob', 'secretjob', 'deletedjob'] },
				{ title: 'Unrestricted API Key', key: 'testkey', privileges: {}, offset: 0, limit: 3, ids: ['allowedjob', 'secretjob', 'deletedjob'] },
				{ title: 'Past last page', privileges: { cat_limit: 1, cat_general: 1 }, offset: 3, limit: 1, ids: [] }
			];
			
			cases.forEach( function(item) {
				api.loadSession = function(args, callback) {
					const user = { active: 1, username: 'historyuser', privileges: item.privileges };
					if (item.key) callback(null, {type: 'api'}, {...user, id: 'historykey', title: item.title, key: item.key});
					else callback(null, {type: 'user', username: user.username}, user);
				};
				api.storage = {
					listGet: /** @type {HistoryRead} */ function(path, offset, limit, callback) {
						test.ok( path == 'logs/completed', item.title + ': reads completed history' );
						test.ok( offset == item.offset && limit == item.limit, item.title + ': preserves requested pagination' );
						callback(null, rows.slice(offset, offset + limit), list);
					}
				};
				
				api.api_get_history(apiRequest({offset: item.offset, limit: item.limit}, {}), function(data) {
					test.ok( data.code === 0, item.title + ': successful response' );
					if (data.code !== 0) return;
					var expected = rows.filter( function(row) { return item.ids.indexOf(row.id) >= 0; } );
					test.ok( JSON.stringify(data.rows) == JSON.stringify(expected), item.title + ': returns only authorized rows with complete metadata' );
					test.ok( data.list.length == rows.length, item.title + ': retains global total for navigation' );
					test.ok( JSON.stringify(rows) == original, item.title + ': stored history is unchanged' );
				} );
			} );
			
			// An absent history list retains the endpoint's existing empty response.
			api.storage.listGet = /** @type {HistoryRead} */ function(path, offset, limit, callback) { callback(new Error('No list')); };
			api.api_get_history(apiRequest({}, {}), function(data) {
				test.ok( data.code === 0 && !data.rows.length && data.list.length === 0, "Missing history returns an empty list" );
			} );
			
			test.done();
		},
		
		// app/get_activity
		
		function testAPIGetActivity(test) {
			// go into wait loop while activity log is being written
			var self = this;
			var params = {
				"session_id": session_id,
				offset: 0,
				limit: 100
			};
			/** @type {HistoryFields} */
			var details = { rows: [] };
			var count = 0;
			
			async.doWhilst(
				function (callback) {
					// poll get_activity API
					request.json( api_url + '/app/get_activity', params, /** @type {UnitApiResponse<HistoryFields>} */ function(...[err, resp, data]) {
						if (err || Buffer.isBuffer(data)) return callback(err || new Error('Expected JSON response'));
						if (err) return callback(err);
						if (resp.statusCode != 200) return callback(new Error("HTTP " + resp.statusCode + " " + resp.statusMessage));
						
						// e-brake to prevent infinite loop
						if (count++ > 10) return callback(new Error("Too many loop iterations polling get_activity API"));
						
						details = data;
						setTimeout( callback, 500 );
					} );
				},
				function () { return ( !details.rows || !details.rows.length || (details.rows[0].id != self.job_id) ); },
				function (err) {

					var stub = details.rows && details.rows[0];
					test.debug("Activity first item:", stub);
					
					test.ok( !!stub, "Got activity in response" );
					if (!stub) return test.done();
					test.ok( stub.id == self.job_id, "Activity ID matches Job ID" );
					test.ok( stub.event == self.event_id, "Activity item Event ID matches Event ID" );
					test.ok( stub.action == "job_run", "Activity item has correct action" );
					
					test.done();
				}
			);
		},
		
		function testSchedulerEventTiming(test) {
			// test various formats of event timing
			
			// timestamp for testing: Epoch 1454797620
			// Sat Feb  6 14:27:00 2016 (PST)
			
			var cursor = 1454797620;
			var tz = "America/Los_Angeles";
			
			test.ok( !!cronicle.checkEventTiming( {}, cursor, tz ), "Every minute should run" );
			
			test.ok( !!cronicle.checkEventTiming( { minutes: [27] }, cursor, tz ), "Hourly should run" );
			test.ok( !cronicle.checkEventTiming( { minutes: [28] }, cursor, tz ), "Hourly should not run" );
			
			test.ok( !!cronicle.checkEventTiming( { hours: [14], minutes: [27] }, cursor, tz ), "Daily should run" );
			test.ok( !!cronicle.checkEventTiming( { hours: [14] }, cursor, tz ), "Daily every minute should run" );
			test.ok( !cronicle.checkEventTiming( { hours: [17], minutes: [27] }, cursor, tz ), "Daily should not run" );
			
			test.ok( !!cronicle.checkEventTiming( { weekdays: [6], hours: [14], minutes: [27] }, cursor, tz ), "Weekly should run" );
			test.ok( !!cronicle.checkEventTiming( { weekdays: [6], minutes: [27] }, cursor, tz ), "Weekly hourly should run" );
			test.ok( !cronicle.checkEventTiming( { weekdays: [0], hours: [14], minutes: [27] }, cursor, tz ), "Weekly should not run" );
			
			test.ok( !!cronicle.checkEventTiming( { days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Monthly should run" );
			test.ok( !!cronicle.checkEventTiming( { days: [6], minutes: [27] }, cursor, tz ), "Monthly hourly should run" );
			test.ok( !cronicle.checkEventTiming( { days: [5], hours: [14], minutes: [27] }, cursor, tz ), "Monthly should not run" );
			
			test.ok( !!cronicle.checkEventTiming( { months: [2], days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Yearly should run" );
			test.ok( !!cronicle.checkEventTiming( { months: [2], minutes: [27] }, cursor, tz ), "Yearly hourly should run" );
			test.ok( !cronicle.checkEventTiming( { months: [12], days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Yearly should not run" );
			
			test.ok( !!cronicle.checkEventTiming( { years: [2016], months: [2], days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Single should run" );
			test.ok( !cronicle.checkEventTiming( { years: [2015], months: [2], days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Single should not run" );
			
			// now test same timestamp in a different timezone
			tz = "America/New_York";
			
			test.ok( !!cronicle.checkEventTiming( { hours: [17], minutes: [27] }, cursor, tz ), "New York should run" );
			test.ok( !cronicle.checkEventTiming( { hours: [14], minutes: [27] }, cursor, tz ), "New York should not run" );
			
			test.done();
		},
		
		require('./test-chain.js'),
		require('./test-queue.js'),
		require('./test-storage-probes.js'),
		
		function testChainReactionRespectsEnabled(test) {
			// Exercise success and failure chains without launching real jobs or
			// changing shared storage.  Both paths use the same chainReaction method.
			var chain_reaction = require('./scheduler.js').prototype.chainReaction;
			
			[0, 1].forEach( function(code) {
				[0, 1].forEach( function(enabled) {
					var event = {
						id: 'chain_target', title: 'Chain Target', enabled: enabled,
						queue: 1, params: { original: 'value', override: 'before' }
					};
					var old_job = {
						id: 'chain_source_job', event: 'chain_source', event_title: 'Chain Source',
						code: code, description: code ? 'Test failure' : '',
						chain_data: { value: 42 }, chain_params: { override: 'after' },
						notify_fail: 'test@localhost'
					};
					/** @typedef {{source_event: string, source_job: string, chain_code: number, chain_description: string,
					 * chain_data: typeof old_job.chain_data, params: typeof event.params}} ChainedJob */
					/** @type {{job?: ChainedJob}} */
					const capture = {};
					
					// Supply only the collaborators needed by the real method.  A
					// disabled target should skip silently, without failure notifications.
					var context = {
						storage: {
							listFind: /** @param {string} key @param {{id: string}} criteria @param {(err: null, result: {id: string}) => void} callback */ function(key, criteria, callback) {
								test.ok( key == 'global/schedule', "Chain target is read from current schedule" );
								test.ok( criteria.id == event.id || criteria.id == old_job.event, "Chain source or target is looked up" );
								callback(null, criteria.id == event.id ? event : { id: old_job.event });
							}
						},
						logDebug: function() {},
						logError: function() { test.ok(false, "Chain target should not generate an error"); },
						logActivity: function() { test.ok(false, "Chain target should not generate a warning"); },
						sendEventErrorEmail: function() { test.ok(false, "Chain target should not send a failure email"); },
						launchOrQueueJob: /** @param {ChainedJob} job @param {LaunchReply} callback */ function(job, callback) {
							capture.job = job;
							callback(null, []);
						}
					};
					
					chain_reaction.call( context, old_job, event.id );
					const captured_job = capture.job;
					test.ok( !!captured_job == !!enabled, "Only enabled chain targets are launched or queued (code " + code + ")" );
					
					// Enabled targets retain the original chain context and parameter merging.
					if (enabled && captured_job) {
						test.ok( captured_job.source_event == old_job.event, "Source event is preserved" );
						test.ok( captured_job.source_job == old_job.id, "Source job is preserved" );
						test.ok( captured_job.chain_code == code, "Source exit code is preserved" );
						test.ok( captured_job.chain_description == old_job.description, "Source description is preserved" );
						test.ok( captured_job.chain_data.value == 42, "Chain data is preserved" );
						test.ok( captured_job.params.original == 'value', "Default target params are preserved" );
						test.ok( captured_job.params.override == 'after', "Chain params override target params" );
						test.ok( event.params.override == 'before', "Stored target params are unchanged" );
					}
				} );
			} );
			
			test.done();
		},
		
		function testUpdateEventForSchedule(test) {
			// update event with hourly timing and a simple shell command
			var self = this;
			
			var params = {
				"params": {
					"script": "#!/bin/sh\n\necho \"UNIT TEST STRING\""
				},
				"timing": {
					"minutes": [25] // hourly on the 25th minute
				},
				"plugin": "shellplug",
				"web_hook": api_url + '/app/unit_test_web_hook'
			};
			
			storage.listFindUpdate( 'global/schedule', { id: this.event_id }, params, function(...[err]) {
				test.ok( !err, "Failed to update event: " + err );
				test.done();
			} );
		},
		
		function testLaunchJobStripsEventLaunchContext(test) {
			// make sure event/API payloads cannot override admin-only Plugin launch options,
			// or inject arbitrary Plugin params that become child environment variables
			var orig_launch_local_job = cronicle.launchLocalJob;
			/** @type {LocalLaunch | null} */
			var captured_job = null;
			
			storage.listFind( 'global/schedule', { id: this.event_id }, function(...[err, event]) {
				test.ok( !err, "No error locating event in schedule" );
				test.ok( !!event, "Found event in schedule" );
				if (!event) return test.done();

				// These are intentionally hostile event-level overrides.  The
				// trusted Plugin record should be the only source for these fields.
				var job = Object.assign(Tools.copyHash(event, true), {uid: 0, gid: 0, cwd: '/tmp', env: {PATH: '/tmp'}});
				job.params.node_options = '--require=/tmp/evil.js';
				job.web_hook = '';
				
				cronicle.launchLocalJob = /** @param {LocalLaunch} job */ function(job) {
					captured_job = job;
				};
				
				cronicle.launchJob( job, /** @type {LaunchReply} */ function(err, jobs) {
					cronicle.launchLocalJob = orig_launch_local_job;
					
					test.ok( !err, "No error launching job" );
					test.ok( !!jobs, "Got array of launched jobs" );
					if (!jobs) return test.done();
					test.ok( jobs.length == 1, "Launched exactly one job" );
					test.ok( !!captured_job, "Captured local launch job" );
					if (!captured_job) return test.done();
					test.ok( !('uid' in captured_job), "Event-level uid was stripped from job" );
					test.ok( !('gid' in captured_job), "Event-level gid was stripped from job" );
					test.ok( !('cwd' in captured_job), "Event-level cwd was stripped from job" );
					test.ok( !('env' in captured_job), "Event-level env was stripped from job" );
					test.ok( !('node_options' in captured_job.params), "Unknown Plugin param was stripped from job" );
					test.ok( !!captured_job.params.script, "Declared Plugin param was preserved in job" );
					
					test.done();
				} );
			} );
		},
		
		function testSchedulerTick(test) {
			// tick scheduler with false time, which should start our job
			var self = this;
			
			test.ok( !!cronicle.state.enabled, "Scheduler state is currently enabled" );
			
			// add API handler for testing web hooks
			cronicle.api_unit_test_web_hook = /** @param {{params?: Record<string, unknown>}} args @param {ApiReply} callback */ function(args, callback) {
				// hello
				var params = args.params || {};
				
				if (self.expect_web_hook && self.current_test && (params.action == 'job_complete')) {
					var test = self.current_test;
					delete self.current_test;
					
					self.web_hook_data = params;
					test.ok( !!params, "Got web hook data" );
					test.done();
				}
				
				callback({ code: 0 });
			}; // web hook handler
			
			// set props for api callback to detect
			self.expect_web_hook = true;
			self.web_hook_data = null;
			self.current_test = test;
			
			// setup our fake timestamp to match event timing settings
			var dargs = Tools.getDateArgs( Tools.timeNow(true) );
			dargs.min = 25; // match our event timing
			
			// tick the scheduler
			cronicle.schedulerMinuteTick( dargs );
		},
		
		function testWebHookData(test) {
			// web hook should have got us here, so let's examine the data
			var job = this.web_hook_data;
			test.debug("Web hook data:", job);
			
			delete this.web_hook_data;
			delete this.expect_web_hook;
			
			test.ok( !!job, "Got web hook data" );
			if (!job) return test.done();
			test.ok( !!job.id, "Job has an ID", job );
			test.ok( job.id != this.job_id, "Job ID does not match previous job", job );
			test.ok( job.code == 0, "Job is not marked as an error", job );
			test.ok( job.event == this.event_id, "Job Event ID matches", job );
			test.ok( job.category == "general", "Job has correct category", job );
			test.ok( job.plugin == "shellplug", "Job has correct Plugin", job );
			test.ok( !!job.base_app_url, "Job has correct key pulled from config via web hook", job );
			test.ok( job.something_custom == "nonstandard property", "Job has correct custom web hook property", job );
			test.ok( !job.smtp_hostname, "Job does not have config key not in the web hook key list", job );
			
			test.done();
		},
		
		function testRunFailedEvent(test) {
			// run an event that fails
			var self = this;
			
			// set props for api callback to detect
			this.expect_web_hook = true;
			this.web_hook_data = null;
			this.current_test = test;
			
			storage.listFind( 'global/schedule', { id: self.event_id }, function(...[err, event]) {
				test.ok( !err, "No error locating event in schedule" );
				test.ok( !!event, "Found event in schedule" );
				if (!event) return test.done();

				var job = Tools.copyHash( event, true );
				job.params.script = "#!/bin/sh\n\necho \"UNIT TEST DELIBERATE FAILURE\"\nexit 1\n";
				
				cronicle.launchJob( job, /** @type {LaunchReply} */ function(err, jobs) {
					// not doing anything here, as web hook should fire automatically and finish the test
				} );
			} );
		},
		
		function testRunFailedResults(test) {
			// make sure failed event really failed
			var job = this.web_hook_data;
			test.debug( "Web hook data: ", job );
			
			delete this.web_hook_data;
			delete this.expect_web_hook;
			
			test.ok( !!job, "Got web hook data" );
			if (!job) return test.done();
			test.ok( !!job.id, "Job has an ID" );
			test.ok( job.code != 0, "Job is marked as an error" );
			test.ok( !!job.description, "Job has an error description" );
			test.ok( job.event == this.event_id, "Job Event ID matches" );
			test.ok( job.category == "general", "Job has correct category" );
			test.ok( job.plugin == "shellplug", "Job has correct Plugin" );
			
			// need rest here, for async logs to finish inserting
			setTimeout( function() {
				test.done();
			}, 500 );
		},
		
		function testRunDetachedEvent(test) {
			// run event in detached mode
			var self = this;
			
			storage.listFind( 'global/schedule', { id: this.event_id }, function(...[err, event]) {
				test.ok( !err, "No error locating event in schedule" );
				test.ok( !!event, "Found event in schedule" );
				if (!event) return test.done();

				var job = Tools.copyHash( event, true );
				job.detached = 1;
				
				cronicle.launchJob( job, /** @type {LaunchReply} */ function(err, jobs) {
					test.ok( !err, "No error launching job" );
					test.ok( !!jobs, "Got array of launched jobs" );
					if (!jobs) return test.done();
					test.ok( jobs.length == 1, "Launched exactly one job" );
					test.ok( jobs[0].id, "Got Job ID" );
					
					// save new job id
					self.detached_job_id = jobs[0].id;
					
					test.done();
				} );
			} );
		},
		
		function testWaitForDetachedQueue(test) {
			// monitor queue directory until finished file shows up
			var self = this;
			var file_spec = server.config.get('queue_dir') + '/*.json';
			var files_found = false;
			
			async.doWhilst(
				function (callback) {
					// poll queue dir
					glob(file_spec, {}, function (err, files) {
						// got task files
						if (files && files.length) {
							files_found = true;
						}
						setTimeout( callback, 250 );
					} );
				},
				function () { return (!files_found); },
				function (err) {
					// got files, we're done
					test.done();
				}
			);
		},
		
		function testFinishDetachedEvent(test) {
			// force external queue to run to process finished event
			
			// set props for api callback to detect
			this.expect_web_hook = true;
			this.web_hook_data = null;
			this.current_test = test;
			
			cronicle.monitorExternalQueue();
			// not calling test.done() as it should fire via web hook
		},
		
		function testDetachedWebHookData(test) {
			// web hook should have got us here, so let's examine the data
			var job = this.web_hook_data;
			test.debug( "Detached web hook data: ", job );
			
			delete this.web_hook_data;
			delete this.expect_web_hook;
			
			test.ok( !!job, "Got web hook data" );
			if (!job) return test.done();
			test.ok( !!job.id, "Job has an ID" );
			test.ok( job.id == this.detached_job_id, "Job ID matches our detached job" );
			test.ok( job.code == 0, "Job is not marked as an error" );
			test.ok( job.event == this.event_id, "Job Event ID matches" );
			test.ok( job.category == "general", "Job has correct category" );
			test.ok( job.plugin == "shellplug", "Job has correct Plugin" );
			
			// need rest here, for async logs to finish inserting,
			// before we delete the associated event (which also deletes logs!)
			setTimeout( function() {
				test.done();
			}, 500 );
		},
		
		// app/delete_event
		
		function testAPIDeleteEvent(test) {
			// test app/delete_event api
			var self = this;
			var params = {
				"id": this.event_id,
				"session_id": session_id
			};
			
			request.json( api_url + '/app/delete_event', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that event actually got deleted from storage
				storage.listFind( 'global/schedule', { id: self.event_id }, function(...[err, event]) {
					
					test.ok( !err, "No error expected for missing data" );
					test.ok( !event, "Data record should be null (deleted)" );
					
					delete self.event_id;
					
					test.done();
				} );
			} );
		},
		
		
		
		// TODO: app/abort_job
		// TODO: app/abort_jobs
		
		// TODO: catch-up event
		
		
		
		// app/update_master_state
		
		function testSchedulerEnableReadFailure(test) {
			const admin = Object.assign(new Engine(), {
				multi: {master: true},
				usermgr: {
					/** @param {string} code @param {string} description @param {ApiFailure} reply */
					doError(code, description, reply) { reply({code, description}); return false; }
				},
				state: {enabled: 0, cursors: {example: 123}, stats: {}},
				storage: {
					/** @param {string} key @param {number} offset @param {number} limit @param {(err: Error) => void} done */
					listGet(key, offset, limit, done) {
						setImmediate(() => done(new Error('Simulated schedule read failure')));
					}
				}
			});
			let broadcasts = 0;
			let replies = 0;
			admin.authSocketEmit = () => { broadcasts++; };
			admin.logDebug = admin.logActivity = admin.logTransaction = () => {};
			admin.loadSession = /** @param {object} args @param {SessionCallback} done */ function(args, done) {
				done(null, {type: 'user', username: 'admin'}, {username: 'admin', active: 1, privileges: {admin: 1}});
			};
			admin.api_update_master_state(apiRequest({enabled: 1}, {}), function(/** @type {{code: number | string}} */ response) {
				replies++;
				test.ok(response.code === 'storage', "Schedule read failure reaches the API caller");
			});
			setImmediate(function() {
				test.ok(replies === 1, "Enable request completes exactly once");
				test.ok(admin.state.enabled === 0 && admin.state.cursors.example === 123, "Read failure preserves scheduler state and cursor");
				test.ok(broadcasts === 0, "A failed enable sends no state update");
				test.done();
			});
		},

		function testAPIUpdateMasterState(test) {
			// test app/update_master_state api
			var self = this;
			var params = {
				"session_id": session_id,
				"enabled": 0
			};
			
			// pre-check that state is currently enabled
			test.ok( !!cronicle.state.enabled, "Scheduler state is currently enabled" );
			
			// disable it via API
			request.json( api_url + '/app/update_master_state', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that change took effect
				test.ok( !cronicle.state.enabled, "State is actually disabled" );
				
				test.done();
			} );
		},
		
		// user/logout
		
		function testAPIUserLogout(test) {
			// test user/logout api
			var self = this;
			var params = {
				"session_id": session_id
			};
			
			request.json( api_url + '/user/logout', params, /** @type {UnitApiResponse} */ function(...[err, resp, data]) {
				
				test.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
				if (err || Buffer.isBuffer(data)) return test.done();
				test.ok( resp.statusCode == 200, "HTTP 200 from API" );
				test.ok( "code" in data, "Found code prop in JSON response" );
				test.ok( data.code == 0, "Code is zero (no error)" );
				
				// check to see that session actually got deleted from storage
				storage.get('sessions/' + session_id, function(...[err, data]) {
					
					test.ok( !!err, "Error expected for missing session" );
					test.ok( !data, "Data record should be null (deleted)" );
					
					test.done();
				} );
			} );
		}
		
	]), // tests array
	
	/** @param {() => void} callback */
	tearDown: function (callback) {
		// always called right before shutdown
		this.logDebug(1, "Running tearDown");
		
		// add some delays here so async storage ops can complete
		setTimeout( function() { 
			server.shutdown( function() {
				// delete our mess after a short rest (just so no errors are logged)
				setTimeout( function() {
					try { cp.execSync('rm -rf data/unittest data/unitqueue'); }
					catch (e) {;}
					
					callback();
				}, 500 );
			} );
		}, 500 );
	}
};
