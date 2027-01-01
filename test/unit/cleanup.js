const { it } = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../../lib/engine.js');
const { apiRequest } = require('../../lib/test-fixtures');

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerCleanupTests(fixture) {

	it('testAPIDeleteEvent', async () => {
		const { server, state } = fixture;
		// test app/delete_event api

		var params = {
			"id": state.event_id,
			"session_id": state.session_id
		};

		{
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/delete_event', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );

			// check to see that event actually got deleted from storage
			{
				const [err, event] = await new Promise(resolve => server.Storage.listFind( 'global/schedule', { id: state.event_id }, (...result) => resolve(result)));

				assert.ok( !err, "No error expected for missing data" );
				assert.ok( !event, "Data record should be null (deleted)" );

				delete state.event_id;


			}
		}
	});

	it('testSchedulerEnableReadFailure', async () => {
		const { state } = fixture;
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
		/** @type {(string | number)[]} */
		const codes = [];
		admin.api_update_master_state(apiRequest({enabled: 1}, {}), function(/** @type {{code: number | string}} */ response) {
			replies++;
			codes.push(response.code);
		});
		await new Promise(resolve => setImmediate(resolve));
		assert.deepEqual(codes, ['storage'], 'Schedule read failure reaches the API caller');
		assert.ok(replies === 1, 'Enable request completes exactly once');
		assert.ok(admin.state.enabled === 0 && admin.state.cursors.example === 123, 'Read failure preserves scheduler state and cursor');
		assert.ok(broadcasts === 0, 'A failed enable sends no state update');
	});

	it('testAPIUpdateMasterState', async () => {
		const { state } = fixture;
		// test app/update_master_state api

		var params = {
			"session_id": state.session_id,
			"enabled": 0
		};

		// pre-check that state is currently enabled
		assert.ok( !!fixture.engine.state.enabled, "Scheduler state is currently enabled" );

		// disable it via API
		{
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_master_state', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );

			// check to see that change took effect
			assert.ok( !fixture.engine.state.enabled, "State is actually disabled" );


		}
	});

	it('testAPIUserLogout', async () => {
		const { server, state } = fixture;
		// test user/logout api

		var params = {
			"session_id": state.session_id
		};

		{
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/user/logout', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );

			// check to see that session actually got deleted from storage
			{
				const [err, data] = await new Promise(resolve => server.Storage.get('sessions/' + state.session_id, (...result) => resolve(result)));

				assert.ok( !!err, "Error expected for missing session" );
				assert.ok( !data, "Data record should be null (deleted)" );


			}
		}
	});
}

module.exports = { registerCleanupTests };
