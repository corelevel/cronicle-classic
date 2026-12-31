const { it } = require('node:test');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const LogToken = require('../../lib/log-token');
/** @typedef {{job?: JobIdentity & {pid?: number, complete?: boolean | number, code: number, perf?: object}, token?: string}} JobDetailsFields */

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerJobTests(fixture) {
	const { state, server } = fixture;

	it('testAPIRunEvent', async () => {
		// test app/run_event api
		// run event manually, specify an override

		var params = {
			"session_id": state.session_id,
			id: state.event_id,
			notify_fail: 'test@test.com'
		};

		{
			/** @type {HttpJsonResult<{code: string | number} & {ids?: string[]}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/run_event', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );
			assert.ok( !!data.ids, "Found ids in response" );

			assert.ok( data.ids.length == 1, "Data ids has length of 1" );
			assert.ok( !!data.ids[0], "Found Job ID in response data" );

			var job_id = data.ids[0];
			state.job_id = job_id;

			// wait a few seconds here for job to start and get to around 50%
			await delay(5000);
		}
	});

	it('testJobInProgress', async () => {
		// make sure job is in progress

		var all_jobs = fixture.engine.getAllActiveJobs();
		var job = state.job_id && all_jobs[ state.job_id ];

		assert.ok( !!job, "Found our job in active list" );

		assert.ok( job.event == state.event_id, "Job has correct Event ID" );
		assert.ok( (job.progress || 0) > 0, "Job has positive progress" );
		assert.ok( job.notify_fail == "test@test.com", "Our notify_fail override made it in" );
		assert.ok( !!job.pid, "Job has a PID" );

		// try to ping pid
		var ping = false;
		try { if (job.pid) ping = process.kill( job.pid, 0 ); }
		catch (e) {;}
		assert.ok( !!ping, "Job PID was successfully pinged" );

		// force cronicle to measure mem/cpu
		const err = await new Promise(resolve => fixture.engine.monitorServerResources(/** @param {Error} [error] */ (error) => resolve(error)));
		assert.ok(!err, 'No error calling monitorServerResources');
	});

	it('testAPIGetJobStatus', async () => {
		// test app/get_job_status api

		var params = {
			"session_id": state.session_id,
			id: state.job_id
		};

		{
			/** @type {HttpJsonResult<{code: string | number} & {job?: {id: string, progress: number, cpu: {count: number}, mem: {count: number}}}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/get_job_status', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );
			assert.ok( !!data.job, "Found job in data" );

			var job = data.job;
			assert.ok( job.id == state.job_id, "Job ID matches" );
			assert.ok( (job.progress || 0) > 0, "Job progress is still non-zero" );

			assert.ok( !!job.cpu, "Job has CPU metrics" );
			assert.ok( job.cpu.count > 0, "Job CPU count is non-zero" );

			assert.ok( !!job.mem, "Job has memory metrics" );
			assert.ok( job.mem.count > 0, "Job memory count is non-zero" );


		}
	});

	it('testAPIUpdateJob', async () => {
		// test app/update_job api

		var params = {
			"session_id": state.session_id,
			id: state.job_id,
			notify_fail: 'test2@test.com'
		};

		{
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_job', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );

			var all_jobs = fixture.engine.getAllActiveJobs();
			var job = state.job_id && all_jobs[ state.job_id ];

			assert.ok( !!job, "Found our job in active list" );

			assert.ok( job.event == state.event_id, "Job has correct Event ID" );
			assert.ok( job.notify_fail == "test2@test.com", "Our notify_fail update was applied" );


		}
	});

	it('testWaitJobComplete', async () => {
		// go into wait loop while job is still in progress

		var params = {
			"session_id": state.session_id,
			id: state.job_id,
			need_log: 1
		};
		/** @type {JobDetailsFields & {code: string | number}} */
		var details = { code: 1 };
		var count = 0;

		do {
			/** @type {HttpJsonResult<{code: string | number} & JobDetailsFields>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/get_job_details', params, (...result) => resolve(result)));
			if (err || Buffer.isBuffer(data)) throw err || new Error('Expected JSON response');
			if (resp.statusCode != 200) throw new Error('HTTP ' + resp.statusCode);
			if (count++ > 100) throw new Error('Too many iterations polling /app/get_job_details');
			details = data;
			await delay(500);
		} while (details.code != 0);
		// job is complete
		var job = details.job;

		assert.ok( !!job, "Got job details in response" );

		assert.ok( job.id == state.job_id, "Job ID matches" );
		assert.ok( !!job.complete, "Job is marked as complete" );
		assert.ok( job.code == 0, "Job is not marked as an error" );
		assert.ok( !!job.perf, "Job has perf metrics" );
		assert.ok( !!job.pid, "Job record still has a pid" );
		state.job_log_token = details.token;
		assert.ok(LogToken.verify(fixture.config.secret_key, details.token, 'download_job_log', job.id, server.hostname), 'Job details issues an archived download token');

		// job pid should be dead at this point
		var ping = false;
		try { if (job.pid) ping = process.kill( job.pid, 0 ); }
		catch (e) {;}
		assert.ok( !ping, "Job PID is dead" );
	});

	it('testAPIGetJobLog', async () => {
		// test get_job_log API (raw HTTP get, not a JSON API)

		var token = state.job_log_token;

		{
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.get( fixture.apiURL + '/app/get_job_log?id=' + state.job_id + '&t=' + token, (...result) => resolve(result)));

			assert.ok( !err, "No error requesting API" );
			if (err) return;
			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( !!data, "Got data buffer" );
			assert.ok( data.length > 0, "Data buffer has length" );
			assert.ok( data.toString().match(/success/i), "Log buffer contains expected string" );


		}
	});

	it('testAPIGetJobLogAuthorization', async () => {
		// Standard authentication must enforce the completed Job's Category and
		// Server Group before streaming the same log accepted by token auth.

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

		{
			const [err] = await new Promise(resolve => server.Storage.listUnshift( 'global/api_keys', api_key, (...result) => resolve(result)));
			assert.ok( !err, "Created limited log reader API Key" );

			var url = fixture.apiURL + '/app/get_job_log?id=' + state.job_id + '&api_key=' + api_key.key;
			{
				const [err, resp, data] = await new Promise(resolve => fixture.engine.request.get( url, (...result) => resolve(result)));
				if (err) { assert.ok(false, err.message); return; }
				assert.ok( !err, "No transport error requesting restricted Job log" );
				assert.ok( resp.statusCode == 200, "HTTP 200 with API authorization response" );
				assert.ok( data.toString().match(/required privileges/i), "Restricted Job log request was denied" );
				assert.ok( !data.toString().match(/success/i), "Restricted Job log content was not returned" );

				{
					const [err] = await new Promise(resolve => server.Storage.listFindDelete( 'global/api_keys', { id: api_key.id }, (...result) => resolve(result)));
					assert.ok( !err, "Removed limited log reader API Key" );

					url = fixture.apiURL + '/app/get_job_log?id=' + state.job_id + '&session_id=' + state.session_id;
					{
						const [err, resp, data] = await new Promise(resolve => fixture.engine.request.get( url, (...result) => resolve(result)));
						if (err) { assert.ok(false, err.message); return; }
						assert.ok( !err, "No transport error requesting authorized Job log" );
						assert.ok( resp.statusCode == 200, "Authorized Job log returned HTTP 200" );
						assert.ok( data.toString().match(/success/i), "Authorized Job log content was returned" );
					}
				}
			}
		}
	});
}

module.exports = { registerJobTests };
