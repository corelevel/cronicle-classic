const { it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { setTimeout: delay } = require('node:timers/promises');
const Tools = require('pixl-tools');

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerDetachedTests(fixture) {

	it('testRunDetachedEvent', async () => {
		const { server, state } = fixture;
		// run event in detached mode

		{
			const [err, event] = await new Promise(resolve => server.Storage.listFind( 'global/schedule', { id: state.event_id }, (...result) => resolve(result)));
			assert.ok( !err, "No error locating event in schedule" );
			assert.ok( !!event, "Found event in schedule" );

			var job = Tools.copyHash( event, true );
			job.detached = 1;

			{
				const [err, jobs] = await new Promise(resolve => fixture.engine.launchJob( job, (...result) => resolve(result)));
				assert.ok( !err, "No error launching job" );
				assert.ok( !!jobs, "Got array of launched jobs" );

				state.detached_job_id = jobs[0]?.id;
				assert.ok( jobs.length == 1, "Launched exactly one job" );
				assert.ok( jobs[0].id, "Got Job ID" );


			}
		}
	});

	it('testWaitForDetachedQueue', async () => {
		const { server } = fixture;
		const deadline = Date.now() + 60000;
		const queue = server.config.get('queue_dir');
		while (!(await fs.readdir(queue)).some(name => name.endsWith('.json'))) {
			if (Date.now() >= deadline) throw new Error('Timed out waiting for detached queue file');
			await delay(250);
		}
	});

	it('testFinishDetachedEvent', async () => {
		const { state } = fixture;
		state.web_hook_data = await fixture.waitForJobHook(() => fixture.engine.monitorExternalQueue());
		assert.ok(state.web_hook_data, 'Got web hook data');
	});

	it('testDetachedWebHookData', async () => {
		const { state } = fixture;
		// web hook should have got us here, so let's examine the data
		var job = state.web_hook_data;

		delete state.web_hook_data;

		assert.ok( !!job, "Got web hook data" );

		assert.ok( !!job.id, "Job has an ID" );
		assert.ok( job.id == state.detached_job_id, "Job ID matches our detached job" );
		assert.ok( job.code == 0, "Job is not marked as an error" );
		assert.ok( job.event == state.event_id, "Job Event ID matches" );
		assert.ok( job.category == "general", "Job has correct category" );
		assert.ok( job.plugin == "shellplug", "Job has correct Plugin" );

		// need rest here, for async logs to finish inserting,
		// before we delete the associated event (which also deletes logs!)
		await delay(500);
	});
}

module.exports = { registerDetachedTests };
