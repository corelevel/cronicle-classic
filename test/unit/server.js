const { it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
const Tools = require('pixl-tools');
const ACL = require('pixl-acl');
const LogToken = require('../../lib/log-token');
const { localJob } = require('../../lib/test-fixtures');
const { displayName } = require('../../package.json');

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerServerTests(fixture) {
	const { server } = fixture;
	it('testServerStarted', () => {
		assert.ok( server.started > 0, displayName + ' started up successfully');
	});

	it('testEventEmailLimit', () => {
		/** @type {string[]} */
		var errors = [];
		fixture.engine.sendEventErrorEmail.call({
			server: { config: { get: /** @param {string} key */ function(key) { return key == 'max_emails_per_day' ? 1 : null; } } },
			state: { stats: { emails_sent: 1 } },
			logError: /** @param {string} type @param {string} message */ function(type, message) { errors.push(message); },
			logActivity: /** @param {string} type @param {{description: string}} data */ function(type, data) { errors.push(data.description); }
		}, { id: 'limited', notify_fail: 'test@example.invalid' });
		assert.ok(errors.length == 2 && errors[0] == errors[1] && /Maximum limit/.test(errors[0]),
			"Daily limit logged without referencing an unsent message");
	});

	it('testDiagnosticEndpoints', async () => {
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

		try {
			for (const item of cases) {
				// Replace only the ACL object for each isolated request, then restore
				// the original before the remaining server tests run.
				server.WebServer.defaultACL = item.ranges ? new ACL(item.ranges) : original_acl;
				/** @type {{method: string, headers: Record<string, string>}} */
				var options = { method: item.method || 'GET', headers: {} };
				if (item.forwarded) options.headers['X-Forwarded-For'] = item.forwarded;
				const resp = await new Promise((resolve, reject) => {
					const req = require('node:http').request(fixture.apiURL + '/app/' + item.path, options, resolve);
					req.once('error', reject);
					req.end();
				});
				resp.setEncoding('utf8');
				let body = '';
				for await (const chunk of resp) body += chunk;
				var label = options.method + ' ' + item.path + ' (' + (item.forwarded || 'socket IP') + ')';
				assert.ok(resp.statusCode == item.status, label + ' returns HTTP ' + item.status);

				if (item.status == 403) {
					assert.ok(body == '403 Forbidden: ACL disallowed request.\n', label + ' returns no runtime details');
				}
				else {
					var data = JSON.parse(body);
					if (item.path.match(/^echo/)) {
						assert.ok(data.code != 0 && data.description.match(/Unsupported API/), label + ' is no longer supported');
						assert.ok(!('query' in data) && !('params' in data) && !('files' in data), label + ' does not echo request data');
					}
					else {
						assert.ok(data.code === 0 && typeof(data.tick_age) == 'number', label + ' preserves the election health check');
						assert.ok(data.hostname == server.hostname && data.version == server.__version && data.pid == process.pid, label + ' preserves runtime details');
					}
				}

				if (item.path.match(/^status/)) {
					assert.ok((resp.headers['cache-control'] || '').match(/no-store/), label + ' is not cached');
				}
			}
		}
		finally { server.WebServer.defaultACL = original_acl; }
	});

	it('testStorage', async () => {
		const [err, user] = await new Promise(resolve => server.Storage.get('users/admin', (...result) => resolve(result)));
		assert.ok( !err, "No error fetching admin user" );
		assert.ok( !!user, "User record is non-null" );
		if (!user) return;
		assert.ok( user.username == "admin", "Username is correct" );
		assert.ok( user.created > 0, "User creation date is non-zero" );
	});

	it('testcheckMasterEligibility', async () => {
		await new Promise(resolve => fixture.engine.checkMasterEligibility(() => resolve(undefined)));
		assert.ok( fixture.engine.multi.cluster == true, "Server found in cluster" );
		assert.ok( fixture.engine.multi.eligible == true, "Server is eligible for master" );
		assert.ok( fixture.engine.multi.master == false, "Server is not yet master" );
		assert.ok( fixture.engine.multi.slave == false, "Server is not a slave" );
	});

	it('testGoMaster', async () => {
		fixture.engine.goMaster();

		assert.ok( fixture.engine.multi.master == true, "Server became master" );
		assert.ok( fixture.engine.multi.slave == false, "Server is not a slave" );
		assert.ok( fixture.engine.multi.cluster == true, "Server is still found in cluster" );
		assert.ok( fixture.engine.multi.masterHostname == server.hostname, "Server masterHostname is self" );
		assert.ok( !!fixture.engine.multi.lastPingSent, "Server lastPingSent is non-zero" );
		assert.ok( !!fixture.engine.tz, "Server has a timezone set" );

		// need a rest here, so async sub-components can start up
		await delay(500);
	});

	it('testClusterSocketProtocol', () => {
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
		require('vm').runInNewContext( fs.readFileSync(require.resolve('../../lib/comm.js'), 'utf8'), {
			module: comm_module,
			/** @param {string} name */
			require: function(name) {
				return (name == 'socket.io-client') ? { io: (/** @type {string} */ url, /** @type {import('socket.io-client').ManagerOptions} */ opts) => new MockSocket(url, opts) } : require('node:module').createRequire(require.resolve('../../lib/comm.js'))(name);
			}
		}, { filename: require.resolve('../../lib/comm.js') } );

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
			assert.ok( slave.socket.url == item.expected, item.title + ' selects the expected URL and port' );

			if (item.https && item.force) {
				// Leave certificate verification and transport negotiation to Socket.IO.
				// Both polling and WebSocket use the HTTPS endpoint, with no HTTP fallback.
				assert.ok( typeof(slave.socket.options.rejectUnauthorized) == 'undefined', item.title + ' preserves default certificate verification' );
				var count = sockets.length;
				slave.socket.emit('connect_error', new Error('TLS connection failed'));
				assert.ok( sockets.length == count + 1, item.title + ' retries a failed connection' );
				assert.ok( slave.socket.url == item.expected, item.title + ' retry retains HTTPS and the selected port' );
			}
		} );
	});

	it('testClusterAuthenticationFreshness', () => {
		// The cluster wire format must remain compatible with older nodes, while
		// Workers reject expired packets and reuse of accepted authentication tokens.
		var old_multi = fixture.engine.multi;
		var old_sockets = fixture.engine.sockets;
		var old_socket_count = fixture.engine.numSocketClients;
		var old_check_master_eligibility = fixture.engine.checkMasterEligibility;
		var old_auth_window = server.config.get('remote_server_auth_window');
		var old_used_tokens = fixture.engine.usedMasterTokens;
		var old_time_now = Tools.timeNow;
		var old_launch_local_job = fixture.engine.launchLocalJob;
		var clock = Tools.timeNow(true);
		var launched = 0;
		var socket_counter = 0;

		try {
			// Isolate the socket handler's normal cluster state changes from the rest
			// of the unit suite.  Pretending to already be a Worker avoids invoking
			// the full goSlave transition when the fresh control is accepted.
			fixture.engine.multi = Tools.copyHash(old_multi, true);
			fixture.engine.multi.slave = true;
			fixture.engine.sockets = {};
			fixture.engine.numSocketClients = 0;
			fixture.engine.checkMasterEligibility = function() {};
			fixture.engine.usedMasterTokens = Object.create(null);
			fixture.engine.launchLocalJob = function() { launched++; };
			Tools.timeNow = function(floor) { return floor ? Math.floor(clock) : clock; };

			/** @param {number | string} now */
			var makeParams = function(now) {
				var params = {
					master_hostname: 'unit-primary',
					now: now,
					token: Tools.digestHex('unit-primary' + now + fixture.config.secret_key)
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
				fixture.engine.handleNewSocket(socket);
				handlers.emit('authenticate', params);
				return { socket: socket, emitted: emitted, handlers: handlers };
			};

			// Remove the setting first, to prove upgraded installations which do not
			// yet have the new key still receive the secure 60-second default.
			server.config.delete('remote_server_auth_window');
			var now = Tools.timeNow(true);
			var result = authenticate( makeParams(now) );
			assert.ok( !!result.socket._pixl_master, "Fresh cluster authentication was accepted" );
			assert.ok( !result.emitted.auth_failure, "Fresh cluster authentication emitted no failure" );

			// A second connection must not inherit master privileges from the same
			// captured packet, even after the original authenticated socket closes.
			var fresh_token = makeParams(now).token;
			assert.ok( fixture.engine.usedMasterTokens[fresh_token] == now + 120, "Fresh token retained beyond its default acceptance window" );
			result.handlers.emit('launch_job', {});
			assert.ok( launched == 1, "First authenticated connection can launch a job" );
			var replay = authenticate( makeParams(now) );
			assert.ok( !replay.socket._pixl_auth && !replay.socket._pixl_master, "Duplicate token rejected on a second connection" );
			assert.ok( replay.emitted.auth_failure.description.match(/already been used/i), "Duplicate authentication reported token reuse" );
			replay.handlers.emit('launch_job', {});
			assert.ok( launched == 1, "Rejected duplicate cannot launch a job" );
			result.handlers.emit('disconnect');
			replay = authenticate( makeParams(now) );
			assert.ok( !replay.socket._pixl_master, "Disconnect does not permit token reuse" );

			// A normal reconnect with a new signed timestamp remains compatible with
			// the existing wire format, without requiring a nonce or protocol change.
			clock++;
			result = authenticate( makeParams(clock) );
			assert.ok( !!result.socket._pixl_master, "Reconnect with a new timestamp was accepted" );

			result = authenticate( makeParams(now - 120) );
			assert.ok( !result.socket._pixl_master, "Stale captured authentication was rejected" );
			assert.ok( result.emitted.auth_failure.description.match(/clocks/i), "Stale authentication reported clock drift" );
			assert.ok( !fixture.engine.usedMasterTokens[makeParams(now - 120).token], "Stale token did not enter the replay cache" );

			result = authenticate( makeParams(now + 120) );
			assert.ok( !result.socket._pixl_master, "Future authentication outside the window was rejected" );
			assert.ok( !fixture.engine.usedMasterTokens[makeParams(now + 120).token], "Out-of-window future token did not enter the replay cache" );

			// Operators with unavoidable clock skew may explicitly widen the window.
			server.config.set('remote_server_auth_window', 180);
			result = authenticate( makeParams(now - 120) );
			assert.ok( !!result.socket._pixl_master, "Configured cluster authentication window was honored" );
			assert.ok( fixture.engine.usedMasterTokens[makeParams(now - 120).token] == now + 120, "Configured window determines replay cache retention" );

			// Future-dated tokens can remain valid for nearly twice the window after
			// first use.  Cleanup must follow the signed timestamp, not receipt time.
			var future_params = makeParams(clock + 180);
			result = authenticate(future_params);
			assert.ok( !!result.socket._pixl_master, "Future token at the configured clock-skew boundary was accepted" );
			assert.ok( fixture.engine.usedMasterTokens[future_params.token] == clock + 420, "Future token retention includes clock skew and a cleanup margin" );
			var future_expiry = fixture.engine.usedMasterTokens[future_params.token];
			server.config.set('remote_server_auth_window', old_auth_window);

			var params = makeParams(now);
			params.token = params.token.replace(/^./, params.token.charAt(0) == '0' ? '1' : '0');
			result = authenticate(params);
			assert.ok( !result.socket._pixl_master, "Modified authentication token was rejected" );
			assert.ok( !fixture.engine.usedMasterTokens[params.token], "Invalid signature did not enter the replay cache" );

			params = makeParams(now);
			params.master_hostname = 'other-primary';
			result = authenticate(params);
			assert.ok( !result.socket._pixl_master, "Modified Primary hostname was rejected" );

			params = makeParams(now);
			params.now = Number(params.now) + 1;
			result = authenticate(params);
			assert.ok( !result.socket._pixl_master, "Modified authentication timestamp was rejected" );

			// Non-numeric timestamps must not produce immortal cache entries, even
			// if a peer with the shared secret signs a malformed authentication.
			params = makeParams('not-a-timestamp');
			result = authenticate(params);
			assert.ok( !result.socket._pixl_master, "Non-numeric signed timestamp was rejected" );
			assert.ok( !fixture.engine.usedMasterTokens[params.token], "Non-numeric timestamp did not enter the replay cache" );

			// Exercise the cleanup called by the minute listener with a fake clock.
			// Unexpired entries, including the future-dated token, must survive.
			clock = now + 121;
			fixture.engine.pruneUsedMasterTokens();
			assert.ok( !fixture.engine.usedMasterTokens[fresh_token], "Minute cleanup removed the expired original token" );
			assert.ok( !!fixture.engine.usedMasterTokens[makeParams(now + 1).token], "Cleanup retained a token at the exact retention boundary" );
			assert.ok( !!fixture.engine.usedMasterTokens[future_params.token], "Cleanup retained the future-dated token" );
			server.config.set('remote_server_auth_window', 180);
			result = authenticate(future_params);
			assert.ok( !result.socket._pixl_master, "Future token still rejected as a duplicate after early cleanup" );

			clock = future_expiry + 1;
			fixture.engine.pruneUsedMasterTokens();
			assert.ok( Object.keys(fixture.engine.usedMasterTokens).length == 0, "Minute cleanup removed all expired tokens" );
			result = authenticate(future_params);
			assert.ok( !result.socket._pixl_master, "Pruned token remains unusable because its authentication window expired" );
			assert.ok( result.emitted.auth_failure.description.match(/clocks/i), "Pruned token was rejected by the freshness check" );
			assert.ok( Object.keys(fixture.engine.usedMasterTokens).length == 0, "Expired replay did not repopulate the cache" );

		}
		finally {
			// Restore all shared server state before allowing the suite to continue.
			fixture.engine.checkMasterEligibility = old_check_master_eligibility;
			fixture.engine.multi = old_multi;
			fixture.engine.sockets = old_sockets;
			fixture.engine.numSocketClients = old_socket_count;
			fixture.engine.usedMasterTokens = old_used_tokens;
			fixture.engine.launchLocalJob = old_launch_local_job;
			Tools.timeNow = old_time_now;
			server.config.set('remote_server_auth_window', old_auth_window);
		}
	});

	it('testJobLogTokenSecurity', () => {
		// Exercise expiration boundaries and replay without waiting a minute.
		// Restore the shared clock before any asynchronous server work resumes.
		var old_time_now = Tools.timeNow;
		var now = Math.floor(Tools.timeNow());
		var clock = now;
		try {
			Tools.timeNow = function() { return clock; };
			var secret = fixture.config.secret_key;
			var host = server.hostname;
			var token = LogToken.create(secret, 'watch_job_log', 'unitlog', host);
			/** @param {unknown} value @param {string | null} [action] @param {string | null} [resource] @param {string} [hostname] */
			var verify = function(value, action, resource, hostname) {
				return LogToken.verify(secret, value, action || 'watch_job_log', resource || 'unitlog', hostname || host);
			};

			assert.ok(token != LogToken.create(secret, 'watch_job_log', 'unitlog', host), 'Tokens issued in the same second are unique');
			assert.ok(!verify(token, 'download_live_job_log'), 'Watch token cannot download a log');
			assert.ok(!verify(token, null, 'otherjob'), 'Token is bound to its job');
			assert.ok(!verify(token, null, null, 'otherhost'), 'Token is bound to its destination');
			assert.ok(!LogToken.verify('wrong-secret', token, 'watch_job_log', 'unitlog', host), 'Wrong secret is rejected');
			assert.ok(!verify(token.slice(0, -1) + (token.endsWith('0') ? '1' : '0')), 'Modified signature is rejected');
			[null, {}, '', 'bad.token', Tools.digestHex('unitlog' + secret)].forEach(function(value) {
				assert.ok(!verify(value), 'Malformed or legacy credential is rejected');
			});
			assert.ok(verify(token), 'Valid watch token is accepted after invalid attempts');
			assert.ok(!verify(token), 'Watch token cannot be replayed');

			['download_live_job_log', 'download_job_log', 'fetch_delete_job_log'].forEach(function(action) {
				var credential = LogToken.create(secret, action, 'unitlog', host);
				assert.ok(!verify(credential), action + ' cannot authorize watching');
				assert.ok(verify(credential, action), action + ' is accepted in its own scope');
				assert.ok(verify(credential, action) == (action != 'fetch_delete_job_log'), action + ' enforces its reuse policy');
			});

			var download = LogToken.create(secret, 'download_job_log', 'unitlog', host);
			clock = now + 59.999;
			assert.ok(verify(download, 'download_job_log'), 'Download works just before expiration');
			clock = now + 60;
			assert.ok(!verify(download, 'download_job_log'), 'Token expires at exactly sixty seconds');
			assert.ok(!verify(token), 'Consumed token also remains unusable after expiration');
			clock = now - 11;
			assert.ok(!verify(download, 'download_job_log'), 'Token too far in the future is rejected');
			clock = now - 10;
			assert.ok(verify(download, 'download_job_log'), 'Ten seconds of future clock skew is allowed');
		}
		finally { Tools.timeNow = old_time_now; }
	});

	it('testPendingQueueActionChecks', t => {
		// make sure pending job scans only match launchLocalJob tasks
		// a regression here can mutate unrelated internal queue tasks
		const old_queue = fixture.engine.internalQueue;
		t.after(() => { fixture.engine.internalQueue = old_queue; });

		var other_task = { action: /** @type {const} */ ('masterSocketEmit'), key: 'other', data: {}, id: 'unit-pending-job' };
		/** @type {LocalLaunch & {action: 'launchLocalJob'}} */
		var launch_task = { ...localJob('unit-pending-job'), log_file: undefined, action: 'launchLocalJob', hostname: server.hostname };
		fixture.engine.internalQueue = { other: other_task, launch: launch_task };

		var result = fixture.engine.updateLocalJob({ id: 'unit-pending-job', timeout: 60 });
		assert.ok( !!result, "Pending launch job was updated" );
		assert.ok( other_task.action == 'masterSocketEmit', "Non-launch update task action was not mutated" );
		assert.ok( !('timeout' in other_task && other_task.timeout), "Non-launch update task was not selected" );
		assert.ok( launch_task.timeout == 60, "Launch task received pending update" );

		other_task = { action: /** @type {const} */ ('masterSocketEmit'), key: 'other', data: {}, id: 'unit-abort-job' };
		launch_task = { ...localJob('unit-abort-job'), log_file: undefined, action: 'launchLocalJob', hostname: server.hostname };
		fixture.engine.internalQueue = { other: other_task, launch: launch_task };

		fixture.engine.abortLocalPendingJob({ id: 'unit-abort-job', reason: 'unit test' });
		assert.ok( other_task.action == 'masterSocketEmit', "Non-launch abort task action was not mutated" );
		assert.ok( !!fixture.engine.internalQueue.other, "Non-launch abort task remained queued" );
		assert.ok( !fixture.engine.internalQueue.launch, "Launch abort task was removed from queue" );
		assert.ok( launch_task.abort_reason == 'unit test', "Launch abort task received abort reason" );

		other_task = { action: /** @type {const} */ ('masterSocketEmit'), key: 'other', data: {}, id: 'unit-watch-job' };
		launch_task = { ...localJob('unit-watch-job'), log_file: undefined, action: 'launchLocalJob', hostname: server.hostname };
		fixture.engine.internalQueue = { other: other_task, launch: launch_task };

		fixture.engine.watchJobLog(
			{ id: 'unit-watch-job' },
			{ id: 'unitSocket', emit() {}, request: { connection: { remoteAddress: '127.0.0.1' } } }
		);
		assert.ok( other_task.action == 'masterSocketEmit', "Non-launch watch task action was not mutated" );

	});
}

module.exports = { registerServerTests };
