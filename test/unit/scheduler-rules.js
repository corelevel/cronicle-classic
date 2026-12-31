const { it } = require('node:test');
const assert = require('node:assert/strict');

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerSchedulerTests(fixture) {

	it('testSchedulerEventTiming', () => {
		// test various formats of event timing

		// timestamp for testing: Epoch 1454797620
		// Sat Feb  6 14:27:00 2016 (PST)

		var cursor = 1454797620;
		var tz = "America/Los_Angeles";

		assert.ok( !!fixture.engine.checkEventTiming( {}, cursor, tz ), "Every minute should run" );

		assert.ok( !!fixture.engine.checkEventTiming( { minutes: [27] }, cursor, tz ), "Hourly should run" );
		assert.ok( !fixture.engine.checkEventTiming( { minutes: [28] }, cursor, tz ), "Hourly should not run" );

		assert.ok( !!fixture.engine.checkEventTiming( { hours: [14], minutes: [27] }, cursor, tz ), "Daily should run" );
		assert.ok( !!fixture.engine.checkEventTiming( { hours: [14] }, cursor, tz ), "Daily every minute should run" );
		assert.ok( !fixture.engine.checkEventTiming( { hours: [17], minutes: [27] }, cursor, tz ), "Daily should not run" );

		assert.ok( !!fixture.engine.checkEventTiming( { weekdays: [6], hours: [14], minutes: [27] }, cursor, tz ), "Weekly should run" );
		assert.ok( !!fixture.engine.checkEventTiming( { weekdays: [6], minutes: [27] }, cursor, tz ), "Weekly hourly should run" );
		assert.ok( !fixture.engine.checkEventTiming( { weekdays: [0], hours: [14], minutes: [27] }, cursor, tz ), "Weekly should not run" );

		assert.ok( !!fixture.engine.checkEventTiming( { days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Monthly should run" );
		assert.ok( !!fixture.engine.checkEventTiming( { days: [6], minutes: [27] }, cursor, tz ), "Monthly hourly should run" );
		assert.ok( !fixture.engine.checkEventTiming( { days: [5], hours: [14], minutes: [27] }, cursor, tz ), "Monthly should not run" );

		assert.ok( !!fixture.engine.checkEventTiming( { months: [2], days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Yearly should run" );
		assert.ok( !!fixture.engine.checkEventTiming( { months: [2], minutes: [27] }, cursor, tz ), "Yearly hourly should run" );
		assert.ok( !fixture.engine.checkEventTiming( { months: [12], days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Yearly should not run" );

		assert.ok( !!fixture.engine.checkEventTiming( { years: [2016], months: [2], days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Single should run" );
		assert.ok( !fixture.engine.checkEventTiming( { years: [2015], months: [2], days: [6], hours: [14], minutes: [27] }, cursor, tz ), "Single should not run" );

		// now test same timestamp in a different timezone
		tz = "America/New_York";

		assert.ok( !!fixture.engine.checkEventTiming( { hours: [17], minutes: [27] }, cursor, tz ), "New York should run" );
		assert.ok( !fixture.engine.checkEventTiming( { hours: [14], minutes: [27] }, cursor, tz ), "New York should not run" );
	});
	it('testPermanentChainAuthorization', require('./test-chain.js'));
	it('testPrivateQueue', require('./test-queue.js'));
	it('testStorageMaintenanceProbes', require('./test-storage-probes.js'));

	it('testChainReactionRespectsEnabled', () => {
		const { server } = fixture;
		// Exercise success and failure chains without launching real jobs or
		// changing shared server.Storage.  Both paths use the same chainReaction method.
		var chain_reaction = require('../../lib/scheduler.js').prototype.chainReaction;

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
							assert.ok( key == 'global/schedule', "Chain target is read from current schedule" );
							assert.ok( criteria.id == event.id || criteria.id == old_job.event, "Chain source or target is looked up" );
							callback(null, criteria.id == event.id ? event : { id: old_job.event });
						}
					},
					logDebug: function() {},
					logError: function() { assert.ok(false, "Chain target should not generate an error"); },
					logActivity: function() { assert.ok(false, "Chain target should not generate a warning"); },
					sendEventErrorEmail: function() { assert.ok(false, "Chain target should not send a failure email"); },
					launchOrQueueJob: /** @param {ChainedJob} job @param {LaunchReply} callback */ function(job, callback) {
						capture.job = job;
						callback(null, []);
					}
				};

				chain_reaction.call( context, old_job, event.id );
				const captured_job = capture.job;
				assert.ok( !!captured_job == !!enabled, "Only enabled chain targets are launched or queued (code " + code + ")" );

				// Enabled targets retain the original chain context and parameter merging.
				if (enabled && captured_job) {
					assert.ok( captured_job.source_event == old_job.event, "Source event is preserved" );
					assert.ok( captured_job.source_job == old_job.id, "Source job is preserved" );
					assert.ok( captured_job.chain_code == code, "Source exit code is preserved" );
					assert.ok( captured_job.chain_description == old_job.description, "Source description is preserved" );
					assert.ok( captured_job.chain_data.value == 42, "Chain data is preserved" );
					assert.ok( captured_job.params.original == 'value', "Default target params are preserved" );
					assert.ok( captured_job.params.override == 'after', "Chain params override target params" );
					assert.ok( event.params.override == 'before', "Stored target params are unchanged" );
				}
			} );
		} );
	});
}

module.exports = { registerSchedulerTests };
