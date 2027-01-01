const { it } = require('node:test');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const Tools = require('pixl-tools');

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerScheduledTests(fixture) {

	it('testUpdateEventForSchedule', async () => {
		const { server, state } = fixture;
		// update event with hourly timing and a simple shell command

		var params = {
			"params": {
				"script": "#!/bin/sh\n\necho \"UNIT TEST STRING\""
			},
			"timing": {
				"minutes": [25] // hourly on the 25th minute
			},
			"plugin": "shellplug",
			"web_hook": fixture.apiURL + '/app/unit_test_web_hook'
		};

		{
			const [err] = await new Promise(resolve => server.Storage.listFindUpdate( 'global/schedule', { id: state.event_id }, params, (...result) => resolve(result)));
			assert.ok( !err, "Failed to update event: " + err );

		}
	});

	it('testLaunchJobStripsEventLaunchContext', async () => {
		const { server, state } = fixture;
		const engine = fixture.engine;
		const [readError, event] = await new Promise(resolve => server.Storage.listFind('global/schedule', { id: state.event_id }, (...result) => resolve(result)));
		assert.ok(!readError, 'No error locating event in schedule');
		assert.ok(event, 'Found event in schedule');
		const job = Object.assign(Tools.copyHash(event, true), { uid: 43210, gid: 43210, cwd: 'unit-directory', env: { TEST_LABEL: 'sample' } });
		job.params.node_options = 'unit-unknown-option';
		job.web_hook = '';
		const originalLaunch = engine.launchLocalJob;
		/** @type {LocalLaunch[]} */
		const launches = [];
		engine.launchLocalJob = item => { launches.push(item); };
		try {
			const [err, jobs] = await new Promise(resolve => engine.launchJob(job, (...result) => resolve(result)));
			assert.ok(!err, 'No error launching job');
			assert.ok(jobs, 'Got array of launched jobs');
			assert.ok(jobs.length == 1, 'Launched exactly one job');
			const [captured] = launches;
			assert.ok(captured, 'Captured local launch job');
			for (const key of ['uid', 'gid', 'cwd', 'env']) {
				assert.ok(!(key in captured), 'Event-level ' + key + ' was stripped from job');
			}
			assert.ok(!('node_options' in captured.params), 'Unknown Plugin param was stripped from job');
			assert.ok(!!captured.params.script, 'Declared Plugin param was preserved in job');
		}
		finally { engine.launchLocalJob = originalLaunch; }
	});

	it('testSchedulerTick', async () => {
		const { state } = fixture;
		assert.ok(!!fixture.engine.state.enabled, 'Scheduler state is currently enabled');
		const date = Tools.getDateArgs(Tools.timeNow(true));
		date.min = 25;
		state.web_hook_data = await fixture.waitForJobHook(() => fixture.engine.schedulerMinuteTick(date));
		assert.ok(state.web_hook_data, 'Got web hook data');
	});

	it('testWebHookData', () => {
		const { state } = fixture;
		// web hook should have got us here, so let's examine the data
		var job = state.web_hook_data;

		delete state.web_hook_data;

		assert.ok( !!job, "Got web hook data" );

		assert.ok( !!job.id, "Job has an ID" );
		assert.ok( job.id != state.job_id, "Job ID does not match previous job" );
		assert.ok( job.code == 0, "Job is not marked as an error" );
		assert.ok( job.event == state.event_id, "Job Event ID matches" );
		assert.ok( job.category == "general", "Job has correct category" );
		assert.ok( job.plugin == "shellplug", "Job has correct Plugin" );
		assert.ok( !!job.base_app_url, "Job has correct key pulled from config via web hook" );
		assert.ok( job.something_custom == "nonstandard property", "Job has correct custom web hook property" );
		assert.ok( !job.smtp_hostname, "Job does not have config key not in the web hook key list" );
	});

	it('testRunFailedEvent', async () => {
		const { server, state } = fixture;
		const [err, event] = await new Promise(resolve => server.Storage.listFind('global/schedule', { id: state.event_id }, (...args) => resolve(args)));
		assert.ok(!err, 'No error locating event in schedule');
		assert.ok(event, 'Found event in schedule');
		const job = Tools.copyHash(event, true);
		job.params.script = '#!/bin/sh\necho "UNIT TEST DELIBERATE FAILURE"\nexit 1\n';
		state.web_hook_data = await fixture.waitForJobHook(async () => {
			const [error] = await new Promise(resolve => fixture.engine.launchJob(job, (...args) => resolve(args)));
			if (error) throw error;
		});
		assert.ok(state.web_hook_data, 'Got web hook data');
	});

	it('testRunFailedResults', async () => {
		const { state } = fixture;
		// make sure failed event really failed
		var job = state.web_hook_data;

		delete state.web_hook_data;

		assert.ok( !!job, "Got web hook data" );

		assert.ok( !!job.id, "Job has an ID" );
		assert.ok( job.code != 0, "Job is marked as an error" );
		assert.ok( !!job.description, "Job has an error description" );
		assert.ok( job.event == state.event_id, "Job Event ID matches" );
		assert.ok( job.category == "general", "Job has correct category" );
		assert.ok( job.plugin == "shellplug", "Job has correct Plugin" );

		// need rest here, for async logs to finish inserting
		await delay(500);
	});
}

module.exports = { registerScheduledTests };
