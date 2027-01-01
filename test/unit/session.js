const { it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const cp = require('node:child_process');
const Tools = require('pixl-tools');
const { setTimeout: delay } = require('node:timers/promises');
const LogToken = require('../../lib/log-token');
const { localJob } = require('../../lib/test-fixtures');

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerSessionTests(fixture) {
	it('testAPIPing', async () => {
		// make basic REST API call, check response
		/** @type {HttpJsonResult<{code: string | number}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/ping', {}, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting ping API" );
		if (err || Buffer.isBuffer(data)) return;
		assert.ok( resp.statusCode == 200, "HTTP 200 from ping API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );
	});

	it('testAPILoginBadUsername', async () => {
		// login with unknown username
		var params = {
			username: "nobody",
			password: "foo"
		};
		/** @type {HttpJsonResult<{code: string | number} & {session_id?: string}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/user/login', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting user/login API" );
		if (err || Buffer.isBuffer(data)) return;
		assert.ok( resp.statusCode == 200, "HTTP 200 from user/login API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code != 0, "Code is non-zero (we expect an error)" );
		assert.ok( !data.session_id, "No session_id in response" );
	});

	it('testAPILoginBadPassword', async () => {
		// login with good user but bad password
		var params = {
			username: "admin",
			password: "adminnnnnnn"
		};
		/** @type {HttpJsonResult<{code: string | number} & {session_id?: string}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/user/login', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting user/login API" );
		if (err || Buffer.isBuffer(data)) return;
		assert.ok( resp.statusCode == 200, "HTTP 200 from user/login API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code != 0, "Code is non-zero (we expect an error)" );
		assert.ok( !data.session_id, "No session_id in response" );
	});

	it('testStorageCLIRequiresKey', () => {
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
			assert.ok(put.status === 0, 'Created literal undefined record');
			const omitted = cli(['delete']);
			assert.ok(omitted.status === 1 && /key/i.test(omitted.stderr), 'Missing delete operand reports a key error');
			const get = cli(['get', 'undefined']);
			assert.ok(get.status === 0 && get.stdout.includes('literal key'), 'Missing operand preserved the record');
			assert.ok(cli(['delete', 'undefined']).status === 0, 'Explicit literal key can still be deleted');
		}
		finally { fs.rmSync(directory, { recursive: true, force: true }); }
	});

	it('testStorageCLIPasswordLogin', async () => {
		// Passwords written by storage-cli.js must be readable by pixl-server-user.
		// This specifically protects the bcryptjs $2b$ compatibility path.
		var username = "cliadmin";
		var password = "cli-password";
		var cli_env = Tools.copyHash( process.env );

		// Point the standalone CLI at the unit test storage directory instead of
		// the normal Cronicle Classic data directory from conf/config.json.
		cli_env.CRONICLE_Storage__Filesystem__base_dir = fixture.config.Storage.Filesystem.base_dir;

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
			assert.ok( false, "storage-cli.js completed successfully: " + (err instanceof Error && 'stderr' in err ? err.stderr : String(err)) );
			return;
		}

		// Confirm that the CLI created a modern bcrypt hash before exercising
		// the actual login path through pixl-server-user.
		const [storageError, user] = await new Promise(resolve => fixture.server.Storage.get( `users/${username}`, (...result) => resolve(result)));
		assert.ok( !storageError, "No error fetching storage-cli user" );
		assert.ok( !!user, "storage-cli user record exists" );
		assert.ok( !!(user && user.password && user.password.match(/^\$2b\$/)), "storage-cli wrote a bcrypt $2b$ hash" );

		var params = {
			username: username,
			password: password
		};
		/** @type {HttpJsonResult<{code: string | number} & {session_id?: string}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/user/login', params, (...result) => resolve(result)));
		assert.ok( !err && !Buffer.isBuffer(data), "No error logging in with storage-cli password" );
		if (err || Buffer.isBuffer(data)) return;
		assert.ok( resp.statusCode == 200, "HTTP 200 from storage-cli user login" );
		assert.ok( data.code == 0, "Storage-cli user login succeeded" );
		assert.ok( !!data.session_id, "Storage-cli user login returned a session ID" );
	});

	it('testAPIUserLogin', async () => {
		// login as admin (successfully), save session id for downstream tests
		var params = {
			username: "admin",
			password: "admin"
		};
		/** @type {HttpJsonResult<{code: string | number} & {session_id?: string}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/user/login', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting user/login API" );
		if (err || Buffer.isBuffer(data)) return;
		assert.ok( resp.statusCode == 200, "HTTP 200 from user/login API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );
		assert.ok( !!data.session_id, "Found session_id in response" );

		// save fixture.state.session_id for later
		fixture.state.session_id = data.session_id || '';
	});

	it('testJobLogTokenEndpoints', async () => {
		const { server, engine, config, apiURL, state } = fixture;
		const id = 'unitlogtoken' + process.pid;
		const file = server.config.get('log_dir') + '/jobs/' + id + '.log';
		const content = 'Unit token log contents\n';
		fs.writeFileSync(file, content, { flag: 'wx' });
		engine.activeJobs[id] = { ...localJob(id), hostname: server.hostname, log_file: file, category: 'general', target: 'allgrp' };
		const fetchToken = LogToken.create(config.secret_key, 'fetch_delete_job_log', file, server.hostname);
		try {
			const url = apiURL + '/app/get_log_watch_auth';
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [error, , response] = await new Promise(resolve => engine.request.json(url, { id }, (...result) => resolve(result)));
			assert.ok(!error && !Buffer.isBuffer(response) && response.code != 0, 'Token issuance requires authentication');
			const tokens = [];
			for (const download of [0, 1]) {
				/** @type {HttpJsonResult<{code: string | number, token?: string}>} */
				const [err, resp, data] = await new Promise(resolve => engine.request.json(url, { id, download, session_id: state.session_id }, (...result) => resolve(result)));
				assert.ok(!err && !Buffer.isBuffer(data) && data.code === 0 && data.token, 'Authorized API issues a scoped token');
				assert.ok(/no-store/.test(resp.headers['cache-control'] || ''), 'Token issuance is not cached');
				tokens.push(data.token);
			}
			const [watch, download] = tokens;
			const cases = [
				{ endpoint: 'get_live_job_log', token: watch, allowed: false },
				{ endpoint: 'get_live_job_log', token: download, allowed: true },
				{ endpoint: 'get_live_job_log', token: download, allowed: true },
				{ endpoint: 'get_live_job_log', token: Tools.digestHex(id + config.secret_key), allowed: false },
				{ endpoint: 'fetch_delete_job_log', get: true, token: fetchToken, status: 405 },
				{ endpoint: 'fetch_delete_job_log', token: watch, status: 403 },
				{ endpoint: 'fetch_delete_job_log', query: true, token: fetchToken, status: 403 },
				{ endpoint: 'fetch_delete_job_log', token: fetchToken, status: 200, allowed: true },
				{ endpoint: 'fetch_delete_job_log', token: fetchToken, status: 403 }
			];
			for (const item of cases) {
				const deleting = item.endpoint == 'fetch_delete_job_log';
				let url = apiURL + '/app/' + item.endpoint;
				/** @type {{headers: Record<string, string>, data?: {path: string}}} */
				const options = { headers: {} };
				if (deleting && !item.get) options.data = { path: file };
				if (!deleting) url += '?id=' + id + '&t=' + item.token;
				else if (item.query) url += '?auth=' + item.token;
				else options.headers.Authorization = 'Bearer ' + item.token;
				const method = deleting && !item.get ? 'post' : 'get';
				const [err, resp, data] = await new Promise(resolve => engine.request[method](url, options, (...result) => resolve(result)));
				assert.ok(!err && resp.statusCode == (item.status || 200), item.endpoint + ' returns expected HTTP status');
				assert.ok((data.toString() == content) == !!item.allowed, item.endpoint + ' enforces its token scope and reuse policy');
				if (!deleting || item.query || item.get || item.token == watch) {
					assert.ok(fs.existsSync(file), 'Read or rejected request did not delete the log');
				}
			}
			await delay(100);
			assert.ok(!fs.existsSync(file), 'Successful fetch/delete removed the worker log');
		}
		finally {
			delete engine.activeJobs[id];
			fs.rmSync(file, { force: true });
		}
	});

	it('testAPIConfig', async () => {
		// test app/config api
		var params = {};
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.get( fixture.apiURL + '/app/config', params, (...result) => resolve(result)));

		assert.ok( !err, "No error requesting API" );
		if (err) return;
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
	});
}

module.exports = { registerSessionTests };
