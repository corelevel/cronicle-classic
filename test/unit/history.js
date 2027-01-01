const { it } = require('node:test');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { apiRequest } = require('../../lib/test-fixtures');
/** @typedef {{rows?: {id: string, event: string, code: number, elapsed: number, action: string}[]}} HistoryFields */

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerHistoryTests(fixture) {
	const { state, server } = fixture;

	it('testAPIGetEventHistory', async () => {
		// go into wait loop while event history is being written

		var params = {
			"session_id": state.session_id,
			id: state.event_id,
			offset: 0,
			limit: 100
		};
		/** @type {HistoryFields} */
		var details = { rows: [] };
		var count = 0;

		do {
			/** @type {HttpJsonResult<{code: string | number} & HistoryFields>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/get_event_history', params, (...result) => resolve(result)));
			if (err || Buffer.isBuffer(data)) throw err || new Error('Expected JSON response');
			if (resp.statusCode != 200) throw new Error('HTTP ' + resp.statusCode);
			if (count++ > 10) throw new Error('Too many iterations polling /app/get_event_history');
			details = data;
			await delay(500);
		} while (!details.rows || !details.rows.length);
		// history is written
		var stub = details.rows && details.rows[0];

		assert.ok( !!stub, "Got event history in response" );

		assert.ok( stub.id == state.job_id, "History ID matches Job ID" );
		assert.ok( stub.code == 0, "Correct code in history item" );
		assert.ok( stub.event == state.event_id, "History item Event ID matching Event ID" );
		assert.ok( stub.elapsed > 0, "History item has non-zero elapsed time" );
		assert.ok( stub.action == "job_complete", "History item has correct action" );
	});

	it('testAPIGetHistory', async () => {
		// go into wait loop while history is being written

		var params = {
			"session_id": state.session_id,
			offset: 0,
			limit: 100
		};
		/** @type {HistoryFields} */
		var details = { rows: [] };
		var count = 0;

		do {
			/** @type {HttpJsonResult<{code: string | number} & HistoryFields>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/get_history', params, (...result) => resolve(result)));
			if (err || Buffer.isBuffer(data)) throw err || new Error('Expected JSON response');
			if (resp.statusCode != 200) throw new Error('HTTP ' + resp.statusCode);
			if (count++ > 10) throw new Error('Too many iterations polling /app/get_history');
			details = data;
			await delay(500);
		} while (!details.rows || !details.rows.length);
		// history is written
		var stub = details.rows && details.rows[0];

		assert.ok( !!stub, "Got event history in response" );

		assert.ok( stub.id == state.job_id, "History ID matches Job ID" );
		assert.ok( stub.code == 0, "Correct code in history item" );
		assert.ok( stub.event == state.event_id, "History item Event ID matching Event ID" );
		assert.ok( stub.elapsed > 0, "History item has non-zero elapsed time" );
		assert.ok( stub.action == "job_complete", "History item has correct action" );
	});

	it('testAPIGetHistoryCategoryIsolation', async () => {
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
		const api = Object.assign(new (require('../../lib/api.js'))(), {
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

		for (const item of cases) {
			api.loadSession = function(args, callback) {
				const user = { active: 1, username: 'historyuser', privileges: item.privileges };
				if (item.key) callback(null, {type: 'api'}, {...user, id: 'historykey', title: item.title, key: item.key});
				else callback(null, {type: 'user', username: user.username}, user);
			};
			api.storage = {
				listGet: /** @type {HistoryRead} */ function(path, offset, limit, callback) {
					assert.ok( path == 'logs/completed', item.title + ': reads completed history' );
					assert.ok( offset == item.offset && limit == item.limit, item.title + ': preserves requested pagination' );
					callback(null, rows.slice(offset, offset + limit), list);
				}
			};

			const data = await new Promise(resolve => api.api_get_history(apiRequest({offset: item.offset, limit: item.limit}, {}), resolve));
				assert.ok( data.code === 0, item.title + ': successful response' );

				var expected = rows.filter( function(row) { return item.ids.indexOf(row.id) >= 0; } );
				assert.ok( JSON.stringify(data.rows) == JSON.stringify(expected), item.title + ': returns only authorized rows with complete metadata' );
				assert.ok( data.list.length == rows.length, item.title + ': retains global total for navigation' );
				assert.ok( JSON.stringify(rows) == original, item.title + ': stored history is unchanged' );
		}

		// An absent history list retains the endpoint's existing empty response.
		api.storage.listGet = /** @type {HistoryRead} */ function(path, offset, limit, callback) { callback(new Error('No list')); };
		const data = await new Promise(resolve => api.api_get_history(apiRequest({}, {}), resolve));
			assert.ok( data.code === 0 && !data.rows.length && data.list.length === 0, "Missing history returns an empty list" );
	});

	it('testAPIGetActivity', async () => {
		// go into wait loop while activity log is being written

		var params = {
			"session_id": state.session_id,
			offset: 0,
			limit: 100
		};
		/** @type {HistoryFields} */
		var details = { rows: [] };
		var count = 0;

		do {
			/** @type {HttpJsonResult<{code: string | number} & HistoryFields>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/get_activity', params, (...result) => resolve(result)));
			if (err || Buffer.isBuffer(data)) throw err || new Error('Expected JSON response');
			if (resp.statusCode != 200) throw new Error('HTTP ' + resp.statusCode);
			if (count++ > 10) throw new Error('Too many iterations polling /app/get_activity');
			details = data;
			await delay(500);
		} while (!details.rows || !details.rows.length || (details.rows[0].id != state.job_id));
		var stub = details.rows && details.rows[0];


		assert.ok( !!stub, "Got activity in response" );

		assert.ok( stub.id == state.job_id, "Activity ID matches Job ID" );
		assert.ok( stub.event == state.event_id, "Activity item Event ID matches Event ID" );
		assert.ok( stub.action == "job_run", "Activity item has correct action" );
	});
}

module.exports = { registerHistoryTests };
