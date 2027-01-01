const { it } = require('node:test');
const assert = require('node:assert/strict');
const Tools = require('pixl-tools');

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerKeyTests(fixture) {
	const { state, server } = fixture;

	it('testAPICreateAPIKey', async () => {
		// test app/create_api_key api
		const params = {"key":"35b60c12892dd4503cf3a8dbf22d3354","privileges":{"admin":0,"create_events":0,"edit_events":0,"delete_events":1,"run_events":0,"abort_events":0,"state_update":0},"active":"1","title":"test will delete","description":"dshfdwsfs","session_id":state.session_id};

		/** @type {HttpJsonResult<{code: string | number} & {id?: string, key?: string}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/create_api_key', params, (...result) => resolve(result)));
		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );
		assert.ok( !!data.id, "Found new id in data" );
		assert.ok( !!data.key, "Found new api key in data" );

		// save api key id for later
		state.apikey_id = data.id;
		state.apikey_key = data.key;

		// check to see that api key actually got saved to storage

		const [readError, api_key] = await new Promise(resolve => server.Storage.listFind('global/api_keys', { id: data.id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error fetching data" );
		assert.ok( !!api_key, "Data record is non-null" );
		assert.ok( api_key.username == "admin", "Username is correct" );
		assert.ok( (api_key.created || 0) > 0, "Record creation date is non-zero" );
		assert.ok( !!api_key.key, "API Key record has key" );
		assert.ok( api_key.key == "35b60c12892dd4503cf3a8dbf22d3354", "API Key is correct" );
	});

	it('testAPIKeyUsage', async () => {
		// try to hit an API using the API Key as auth (not a user session id)
		const params = { "api_key": state.apikey_key, offset: 0, limit: 100 };

		/** @type {HttpJsonResult<{code: string | number} & {rows?: EventParams[]}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/get_schedule', params, (...result) => resolve(result)));
		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );
	});

	it('testAPIKeyUnauthorized', async () => {
		// try to access an API that is unauthorized for an API Key

		// an error is expected here
		const params = {"title":"this should fail","description":"yo key","max_children":0,"enabled":1,"notify_success":"","notify_fail":"","web_hook":"","cpu_limit":0,"cpu_sustain":0,"memory_limit":0,"memory_sustain":0,"api_key":state.apikey_key};

		/** @type {HttpJsonResult<{code: string | number} & {id?: string}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/create_category', params, (...result) => resolve(result)));
		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code != 0, "Code is non-zero (error is expected)" );
	});

	it('testAPIUpdateAPIKey', async () => {
		// test app/update_api_key api
		const params = {"id":state.apikey_id, "title":"Updated API Key Title","session_id":state.session_id};

		/** @type {HttpJsonResult<{code: string | number}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/update_api_key', params, (...result) => resolve(result)));
		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );

		// check to see that api key actually got saved to storage

		const [readError, api_key] = await new Promise(resolve => server.Storage.listFind('global/api_keys', { id: state.apikey_id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error fetching data" );
		assert.ok( !!api_key, "Data record is non-null" );
		assert.ok( api_key.username == "admin", "Username is correct" );
		assert.ok( (api_key.created || 0) > 0, "Record creation date is non-zero" );
		assert.ok( api_key.title == "Updated API Key Title", "Title was updated correctly" );
	});

	it('testAPIGetAPIKeys', async () => {
		// test app/get_api_keys api
		const params = { "session_id": state.session_id, offset: 0, limit: 100 };

		/** @type {HttpJsonResult<{code: string | number} & {rows?: ApiKeyParams[]}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/get_api_keys', params, (...result) => resolve(result)));
		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );
		assert.ok( !!data.rows, "Found rows in response" );
		assert.ok( !!data.rows.length, "Rows has length" );
		const api_key = Tools.findObject( data.rows, { id: state.apikey_id } );
		assert.ok( !!api_key, "Found our API Key in rows" );
		assert.ok( api_key.id == state.apikey_id, "API Key ID matches our query" );
		assert.ok( api_key.username == "admin", "Username is correct" );
		assert.ok( (api_key.created || 0) > 0, "Record creation date is non-zero" );
		assert.ok( !!api_key.key, "API Key record has key" );
	});

	it('testAPIGetAPIKey', async () => {
		// test app/get_api_key api
		const params = { "session_id": state.session_id, id: state.apikey_id };

		/** @type {HttpJsonResult<{code: string | number} & {api_key?: ApiKeyParams}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/get_api_key', params, (...result) => resolve(result)));
		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );
		const api_key = data.api_key;
		assert.ok( !!api_key, "Found our API Key in data" );
		assert.ok( api_key.id == state.apikey_id, "API Key ID matches our query" );
		assert.ok( api_key.username == "admin", "Username is correct" );
		assert.ok( (api_key.created || 0) > 0, "Record creation date is non-zero" );
		assert.ok( !!api_key.key, "API Key record has key" );
	});

	it('testAPIDeleteAPIKey', async () => {
		// test app/delete_api_key api
		const params = {"id":state.apikey_id, "session_id":state.session_id};

		/** @type {HttpJsonResult<{code: string | number}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/delete_api_key', params, (...result) => resolve(result)));
		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );

		// check to see that api key actually got deleted from storage

		const [readError, api_key] = await new Promise(resolve => server.Storage.listFind('global/api_keys', { id: state.apikey_id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error expected for missing data" );
		assert.ok( !api_key, "Data record should be null (deleted)" );
		delete state.apikey_id;
	});


	it('testAPIKeyCredentialScrubbing', async () => {
		const api_key = { id: 'unitscrubkey', key: 'UnitScrubBearerSecret', title: 'Scrub Test', active: 1, privileges: { admin: 1 } };
		const createError = await new Promise(resolve => server.Storage.listUnshift('global/api_keys', api_key, resolve));
		assert.ok(!createError, 'Created credential scrub fixture');
		try {
			for (const mode of ['header', 'body', 'query', 'session', 'invalid']) {
				/** @type {{cookies: Record<string, string>, request: {headers: Record<string, string>}, params: Record<string, string>, query: Record<string, string>}} */
				var args = { cookies: {}, request: { headers: {} }, params: {}, query: {} };
				if (mode == 'header') args.request.headers['x-api-key'] = api_key.key;
				if (mode == 'body') args.params.api_key = api_key.key;
				if (mode == 'query') args.query.api_key = api_key.key;
				if (mode == 'invalid') args.params.api_key = 'UnitInvalidBearerSecret';
				if (mode == 'session') {
					args.params.session_id = state.session_id;
					args.params.api_key = args.query.api_key = args.request.headers['x-api-key'] = api_key.key;
				}
				/** @type {SessionResult} */
				const [err, session, user] = await new Promise(resolve => fixture.engine.loadSession(args, (...result) => resolve(result)));
				assert.ok( !args.params.api_key && !args.query.api_key && !args.request.headers['x-api-key'], mode + ": credentials removed from request" );
				if (mode == 'invalid') {
					assert.ok( !!err && !err.message.match(/UnitInvalidBearerSecret/), "Invalid key error does not echo credential" );
				}
				else {
					assert.ok( !err && !!user, mode + ": authentication succeeded" );
					assert.ok(session, "Missing session");
					assert.ok( session.type == ((mode == 'session') ? 'user' : 'api'), mode + ": correct authentication precedence" );
					assert.ok( !("api_key" in session), mode + ": session does not retain bearer key" );
				}
			}
		}
		finally {
			const err = await new Promise(resolve => server.Storage.listFindDelete('global/api_keys', { id: api_key.id }, (...[err]) => resolve(err)));
			assert.ok(!err, 'Removed credential scrub fixture');
		}
	});

	it('testAPIKeyAuditAttribution', async () => {
		// Capture an audit write without touching the live storage queue.
		const args = {
			user: { active: 1, privileges: {}, id: 'unitauditkey', key: 'UnitAuditBearerSecret', title: 'Audit Test' },
			request: { headers: {
				'x-api-key': 'UnitAuditBearerSecret', 'x-session-id': 'UnitSessionSecret',
				cookie: 'session_id=UnitSessionSecret', authorization: 'Bearer UnitAuditBearerSecret',
				'proxy-authorization': 'UnitProxySecret', 'user-agent': 'Unit Test'
			} }
		};
		const info = fixture.engine.getClientInfo(args);
		assert.ok( info.api_key_id == args.user.id && info.api_title == args.user.title, "Transaction attribution uses ID and title" );
		assert.ok( JSON.stringify(info).indexOf('Secret') == -1, "Transaction metadata contains no credentials" );
		assert.ok( info.headers?.['user-agent'] == 'Unit Test', "Non-secret audit headers are preserved" );

		/** @type {{api_key_id: string, api_title: string}} */
		const activity = await new Promise(resolve => {
			fixture.engine.logActivity.call({
				multi: { master: true },
				getSafeRequestHeaders: fixture.engine.getSafeRequestHeaders,
				storage: {
					enqueue: /** @param {(task: object, done: () => void) => void} task */ function(task) { task({}, function() {}); },
					listUnshift: /** @param {string} path @param {{api_key_id: string, api_title: string}} data @param {() => void} callback */ function(path, data, callback) {
						resolve(data);
						callback();
					}
				}
			}, 'cat_create', { cat: { id: 'unitauditcat' } }, args);
		});
		assert.ok(activity.api_key_id == args.user.id && activity.api_title == args.user.title, 'Activity attribution uses ID and title');
		assert.ok(JSON.stringify(activity).indexOf('Secret') == -1, 'Activity metadata contains no credentials');
		assert.ok( args.request.headers['x-api-key'] == args.user.key, "Audit filtering does not mutate request headers" );
	});

	it('testAPIKeyObjectDisclosure', async () => {
		const engine = fixture.engine;
		const api_key = { id: 'unitdisclosureadmin', key: 'UnitDisclosureAdminSecret', title: 'Disclosure Test', active: 1, privileges: { admin: 1 } };
		const limited_key = { id: 'unitdisclosurelimited', key: 'UnitDisclosureLimitedSecret', title: 'Limited Test', active: 1, privileges: {} };
		/** @type {{list: 'global/schedule' | 'global/categories' | 'global/api_keys', id: string, type?: 'category' | 'event'}[]} */
		const fixtures = [];
		/** @type {{type: 'category' | 'event', mode: 'header' | 'body' | 'query' | 'session'}[]} */
		const cases = [];
		for (const type of /** @type {const} */ (['category', 'event'])) {
			for (const mode of /** @type {const} */ (['header', 'body', 'query', 'session'])) {
				cases.push({ type, mode });
			}
		}

		try {
			const [adminErr] = await new Promise(resolve => server.Storage.listUnshift('global/api_keys', api_key, (...result) => resolve(result)));
			assert.ok(!adminErr, 'Created disclosure admin API Key');
			const [limitedErr] = await new Promise(resolve => server.Storage.listUnshift('global/api_keys', limited_key, (...result) => resolve(result)));
			assert.ok(!limitedErr, 'Created disclosure limited API Key');

			for (const item of cases) {
				/** @type {EventParams & {api_key?: string, session_id?: string}} */
				const params = { title: 'Credential Disclosure Test', enabled: 0, max_children: 0 };
				/** @type {{headers: Record<string, string>}} */
				const options = { headers: {} };
				let query = '';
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
					params.session_id = state.session_id;
					params.api_key = api_key.key;
				}

				/** @type {HttpJsonResult<{code: string | number, id?: string}>} */
				const [err, , data] = await new Promise(resolve => engine.request.json(
					fixture.apiURL + '/app/create_' + item.type + query,
					params,
					options,
					(...result) => resolve(result)
				));
				assert.ok(!err && !Buffer.isBuffer(data), 'Expected JSON response');
				assert.ok(!!data.id, 'Missing fixture ID');
				assert.ok(!err && data.code == 0, item.type + '/' + item.mode + ': created object');

				/** @type {{list: 'global/schedule' | 'global/categories', id: string, type: 'category' | 'event'}} */
				const entry = {
					list: (item.type == 'event') ? 'global/schedule' : 'global/categories',
					id: data.id,
					type: item.type
				};
				fixtures.push(entry);

				const [readErr, record] = await new Promise(resolve => server.Storage.listFind(entry.list, { id: entry.id }, (...result) => resolve(result)));
				assert.ok(!readErr && !!record, 'Stored fixture missing');
				assert.ok(!readErr && !record.api_key, 'Stored object has no bearer key');
				if (item.mode != 'session') {
					assert.ok(record.api_key_id == api_key.id && record.api_title == api_key.title, 'Stored attribution uses key ID and title');
				}
				if (item.type == 'event') {
					assert.ok('params' in record && record.params.secret == 'PluginValueMustSurvive', 'Plugin parameters remain intact');
				}

				// Session-authenticated updates must also discard stray credentials.
				/** @type {HttpJsonResult<{code: string | number}>} */
				const [updateErr, , updateData] = await new Promise(resolve => engine.request.json(
					fixture.apiURL + '/app/update_' + item.type,
					{ id: entry.id, session_id: state.session_id, api_key: api_key.key },
					(...result) => resolve(result)
				));
				assert.ok(!updateErr && !Buffer.isBuffer(updateData), 'Expected JSON response');
				assert.ok(!updateErr && updateData.code == 0, 'Session update with stray API key succeeds');

				const [updatedReadErr, updatedRecord] = await new Promise(resolve => server.Storage.listFind(entry.list, { id: entry.id }, (...result) => resolve(result)));
				assert.ok(!updatedReadErr && !!updatedRecord, 'Stored fixture missing');
				assert.ok(!updatedReadErr && !updatedRecord.api_key, 'Updated object has no bearer key');
			}

			// Simulate records written by an older release, without changing keys.
			for (const item of fixtures) {
				const [legacyErr] = await new Promise(resolve => server.Storage.listFindUpdate(item.list, { id: item.id }, { api_key: api_key.key }, (...result) => resolve(result)));
				assert.ok(!legacyErr, 'Seeded legacy bearer key on fixture');
			}

			const endpoints = ['get_categories', 'get_schedule', 'get_event?id=' + fixtures[4].id, 'get_api_keys'];
			for (const endpoint of endpoints) {
				/** @type {HttpJsonResult<{code: string | number}>} */
				const [err, , data] = await new Promise(resolve => engine.request.json(
					fixture.apiURL + '/app/' + endpoint,
					{ api_key: limited_key.key },
					(...result) => resolve(result)
				));
				assert.ok(!err && !Buffer.isBuffer(data), 'Expected JSON response');
				assert.ok(!err, 'Limited HTTP request completed');
				assert.ok(endpoint == 'get_api_keys' ? data.code != 0 : data.code == 0, 'Limited permissions remain enforced: ' + endpoint);
				assert.ok(JSON.stringify(data).indexOf(api_key.key) == -1, 'Limited response contains no administrator bearer key');
			}

			/** @type {{user: Extract<ApiPrincipal, {username: string, key?: never}>, resp?: ClientBootstrap}} */
			const args = { user: { username: 'limited', active: 1, privileges: {} } };
			const [loginErr] = await new Promise(resolve => engine.beforeUserLogin(args, (...result) => resolve(result)));
			assert.ok(!loginErr && JSON.stringify(args.resp).indexOf(api_key.key) == -1, 'Login payload redacts legacy keys');

			const oldSockets = engine.sockets;
			const legacy = { id: 'legacy', api_key: api_key.key, category: 'general', target: 'maingrp' };
			try {
				engine.sockets = {
					unit: {
						id: 'unit', disconnect() {}, _pixl_auth: true, _pixl_user: args.user,
						/** @param {string} key @param {unknown} data */
						emit(key, data) {
							assert.ok(JSON.stringify(data).indexOf(api_key.key) == -1, 'Browser update redacts legacy keys');
						}
					}
				};
				engine.authSocketEmit('update', { categories: [legacy], schedule: [legacy], active_jobs: { legacy } });
				engine.authSocketEmit('update', { categories: [legacy] });
			}
			finally {
				engine.sockets = oldSockets;
			}
			assert.ok(legacy.api_key == api_key.key, 'Redaction does not mutate stored or cached objects');
		}
		finally {
			fixtures.push({ list: 'global/api_keys', id: api_key.id }, { list: 'global/api_keys', id: limited_key.id });
			for (const item of fixtures) {
				delete engine.state.cursors[item.id];
				const [err] = await new Promise(resolve => server.Storage.listFindDelete(item.list, { id: item.id }, (...result) => resolve(result)));
				assert.ok(!err, 'Removed credential disclosure fixtures');
			}
		}
	});
}

module.exports = { registerKeyTests };
