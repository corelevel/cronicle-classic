const { it } = require('node:test');
const assert = require('node:assert/strict');
const Tools = require('pixl-tools');
const { localJob } = require('../../lib/test-fixtures');

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerEventTests(fixture) {
	const { state, server } = fixture;

	it('testAPICreateEventUnknownPluginParam', async () => {
		// make sure create_event rejects params not defined by the selected Plugin
		let params = {
			enabled: 1,
			title: "Event with Unknown Plugin Param",
			category: "general",
			target: "maingrp",
			plugin: "testplug",
			params: { node_options: "unit-unknown-option" },
			session_id: state.session_id
		};

		{
			/** @type {HttpJsonResult<{code: string | number} & {id?: string}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/create_event', params, (...result) => resolve(result)));
			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( data.code == 'event', "Unknown Plugin param was rejected by create_event" );
		}
	});

	it('testAPICreateEvent', async () => {
		// test app/create_event api

		let params = {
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
			"timezone": fixture.engine.tz,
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
			"uid": 43210,
			"gid": 43210,
			"cwd": "/tmp",
			"env": { "TEST_LABEL": "inert" },
			"session_id": state.session_id
		};

		{
			/** @type {HttpJsonResult<{code: string | number} & {id?: string}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/create_event', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );
			assert.ok( !!data.id, "Found new id in data" );

			// save event id for later
			state.event_id = data.id;

			// check to see that event actually got saved to storage
			{
				const [err, event] = await new Promise(resolve => server.Storage.listFind( 'global/schedule', { id: data.id }, (...result) => resolve(result)));
				assert.ok( !err, "No error fetching data" );
				assert.ok( !!event, "Data record record is non-null" );

				assert.ok( event.username == "admin", "Username is correct" );
				assert.ok( (event.created || 0) > 0, "Record creation date is non-zero" );
				assert.ok( !('uid' in event), "Event-level uid was not stored" );
				assert.ok( !('gid' in event), "Event-level gid was not stored" );
				assert.ok( !('cwd' in event), "Event-level cwd was not stored" );
				assert.ok( !('env' in event), "Event-level env was not stored" );

			}
		}
	});

	it('testAPIUpdateEvent', async () => {
		// test app/update_event api

		let params = {
			"id": state.event_id,
			"title": "Updated Event Title",
			"params": {
				"duration": "10",
				"progress": 1,
				"action": "Success",
				"secret": "foo"
			},
			"session_id": state.session_id
		};

		{
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_event', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );

			// check to see that event actually got saved to storage
			{
				const [err, event] = await new Promise(resolve => server.Storage.listFind( 'global/schedule', { id: state.event_id }, (...result) => resolve(result)));
				assert.ok( !err, "No error fetching data" );
				assert.ok( !!event, "Data record record is non-null" );

				assert.ok( event.username == "admin", "Username is correct" );
				assert.ok( (event.created || 0) > 0, "Record creation date is non-zero" );
				assert.ok( event.title == "Updated Event Title", "New title is correct" );

			}
		}
	});

	it('testAPIUpdateEventUnknownPluginParam', async () => {
		// make sure update_event rejects params not defined by the Event's Plugin

		let params = {
			id: state.event_id,
			params: { node_options: "unit-unknown-option" },
			session_id: state.session_id
		};

		{
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_event', params, (...result) => resolve(result)));
			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( data.code == 'event', "Unknown Plugin param was rejected by update_event" );

			// Make sure the rejected param was not persisted to the Event.
			{
				const [err, event] = await new Promise(resolve => server.Storage.listFind( 'global/schedule', { id: state.event_id }, (...result) => resolve(result)));
				assert.ok( !err, "No error fetching data" );
				assert.ok( event && !('node_options' in event.params), "Unknown Plugin param was not stored" );
			}
		}
	});

	it('testAPIUpdateEventEffectivePrivileges', async () => {
		// A limited editor must be authorized for the complete resulting Event,
		// not only the Category and Server Group stored before the update.

		const eventId = state.event_id;
		if (!eventId) {
			assert.ok(false, "Missing event fixture");
			return;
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

		{
			const [err] = await new Promise(resolve => server.Storage.listUnshift( 'global/api_keys', api_key, (...result) => resolve(result)));
			assert.ok( !err, "Created limited editor API Key" );
			{
				const [err] = await new Promise(resolve => server.Storage.listPush( 'global/categories', restricted_category, (...result) => resolve(result)));
				assert.ok( !err, "Created restricted Category" );

				/** @type {{api_key: string, id: string, target?: string, category?: string}} */
				let params = {
					api_key: api_key.key,
					id: eventId,
					target: 'allgrp'
				};
				{
					/** @type {HttpJsonResult<{code: string | number}>} */
					const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_event', params, (...result) => resolve(result)));
					assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

					assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
					assert.ok( data.code == 'api', "Restricted effective target was rejected" );

					params = {
						api_key: api_key.key,
						id: eventId,
						category: restricted_category.id
					};
					{
						/** @type {HttpJsonResult<{code: string | number}>} */
						const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_event', params, (...result) => resolve(result)));
						assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

						assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
						assert.ok( data.code == 'api', "Restricted effective Category was rejected" );

						{
							const [err, event] = await new Promise(resolve => server.Storage.listFind( 'global/schedule', { id: eventId }, (...result) => resolve(result)));
							assert.ok( !err, "No error fetching Event" );
							assert.ok( event?.target == 'maingrp', "Restricted target was not persisted" );
							assert.ok( event?.category == 'general', "Restricted Category was not persisted" );

							{
								const [err] = await new Promise(resolve => server.Storage.listFindDelete( 'global/api_keys', { id: api_key.id }, (...result) => resolve(result)));
								assert.ok( !err, "Removed limited editor API Key" );
								{
									const [err] = await new Promise(resolve => server.Storage.listFindDelete( 'global/categories', { id: restricted_category.id }, (...result) => resolve(result)));
									assert.ok( !err, "Removed restricted Category" );
								}
							}
						}
					}
				}
			}
		}
	});

	it('testAPIUpdateEventBadTimezone', async () => {
		// test app/update_event api with a bad tz (should error out)

		let params = {
			"id": state.event_id,
			"timezone": "THIS IS BAD",
			"session_id": state.session_id
		};

		{
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_event', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 'api', "Code is api" );

			// make sure event didn't get saved in storage
			{
				const [err, event] = await new Promise(resolve => server.Storage.listFind( 'global/schedule', { id: state.event_id }, (...result) => resolve(result)));
				assert.ok( !err, "No error fetching data" );
				assert.ok( !!event, "Data record record is non-null" );

				assert.ok( event.username == "admin", "Username is correct" );
				assert.ok( (event.created || 0) > 0, "Record creation date is non-zero" );
				assert.ok( event.timezone == fixture.engine.tz, "New timezone is correct (not changed)" );

			}
		}
	});

	it('testAPIGetSchedule', async () => {
		// test app/get_schedule api

		let params = { "session_id": state.session_id, offset: 0, limit: 100 };

		{
			/** @type {HttpJsonResult<{code: string | number} & {rows?: EventParams[]}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/get_schedule', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );
			assert.ok( !!data.rows, "Found rows in response" );

			assert.ok( !!data.rows.length, "Rows has length" );

			var event = Tools.findObject( data.rows, { id: state.event_id } );
			assert.ok( !!event, "Found our event in rows" );

			assert.ok( event.id == state.event_id, "Event ID matches our query" );
			assert.ok( event.username == "admin", "Username is correct" );
			assert.ok( (event.created || 0) > 0, "Record creation date is non-zero" );


		}
	});

	it('testAPIGetEvent', async () => {
		// test app/get_event api

		let params = { "session_id": state.session_id, id: state.event_id };

		{
			/** @type {HttpJsonResult<{code: string | number} & {event?: EventParams}>} */
			const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/get_event', params, (...result) => resolve(result)));

			assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

			assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
			assert.ok( "code" in data, "Found code prop in JSON response" );
			assert.ok( data.code == 0, "Code is zero (no error)" );

			var event = data.event;
			assert.ok( !!event, "Found our event in data" );

			assert.ok( event.id == state.event_id, "Event ID matches our query" );
			assert.ok( event.username == "admin", "Username is correct" );
			assert.ok( (event.created || 0) > 0, "Record creation date is non-zero" );


		}
	});

	it('testAPIEventVisibilityBoundaries', async () => {
		// Protected Event and active Job definitions must be filtered before
		// they enter HTTP, login bootstrap, or Socket.IO payloads.

		/** @type {Record<string, FinishingJob>} */
		var old_active_jobs = fixture.engine.activeJobs;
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
		if (!state.event_id) throw new Error("Missing unit event");
		var allowed_event = {
			id: state.event_id,
			category: 'general',
			target: 'maingrp'
		};
		var allowed_job = {
			...localJob('unitallowedjob'),
			api_key: 'UnitLegacyJobBearerSecret',
			event: allowed_event.id,
			event_title: 'Unit Allowed Job',
			category: 'general',
			target: fixture.engine.server.hostname,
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

		try {
			{
				await new Promise((resolve, reject) => server.Storage.listUnshift( 'global/api_keys', api_key, err => err ? reject(err) : resolve(undefined)));
			}
			{
				await new Promise((resolve, reject) => server.Storage.listPush( 'global/categories', restricted_category, err => err ? reject(err) : resolve(undefined)));
			}
			{
				await new Promise((resolve, reject) => server.Storage.listUnshift( 'global/schedule', restricted_event, err => err ? reject(err) : resolve(undefined)));
			}
			{
				// Use synthetic in-memory Jobs so this test cannot launch processes.
				old_active_jobs = fixture.engine.activeJobs;
				fixture.engine.activeJobs = {};
				fixture.engine.activeJobs[ allowed_job.id ] = allowed_job;
				fixture.engine.activeJobs[ category_restricted_job.id ] = category_restricted_job;
				fixture.engine.activeJobs[ group_restricted_job.id ] = group_restricted_job;
			}
			{
				let params = { api_key: api_key.key, offset: 0, limit: 100 };
				{
					/** @type {HttpJsonResult<{code: string | number} & {rows?: EventParams[], list?: {length: number}}>} */
					const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/get_schedule', params, (...result) => resolve(result)));
					assert.ok( !err && !Buffer.isBuffer(data), "No error requesting limited schedule" );
					if (err || Buffer.isBuffer(data)) throw (err || new Error('Expected JSON response'));
					assert.ok( resp.statusCode == 200, "HTTP 200 from limited schedule API" );
					assert.ok( data.code == 0, "Limited schedule request succeeded" );
					if (!data.rows || !data.list) throw (new Error('Missing schedule rows or list'));
					assert.ok( !!Tools.findObject(data.rows, { id: state.event_id }), "Allowed Event was returned" );
					assert.ok( !Tools.findObject(data.rows, { id: restricted_event.id }), "Protected Event was filtered from HTTP" );
					assert.ok( data.list.length == data.rows.length, "Filtered list metadata matches visible Events" );
				}
			}
			{
				let params = { api_key: api_key.key };
				{
					/** @type {HttpJsonResult<{code: string | number} & {jobs?: Record<string, JobIdentity & {api_key?: string}>}>} */
					const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/get_active_jobs', params, (...result) => resolve(result)));
					assert.ok( !err && !Buffer.isBuffer(data), "No error requesting limited active Jobs" );
					if (err || Buffer.isBuffer(data)) throw (err || new Error('Expected JSON response'));
					assert.ok( resp.statusCode == 200, "HTTP 200 from limited active Jobs API" );
					assert.ok( data.code == 0, "Limited active Jobs request succeeded" );
					if (!data.jobs) throw (new Error('Missing active jobs'));
					assert.ok( !!data.jobs[allowed_job.id], "Allowed active Job was returned" );
					assert.ok( !data.jobs[allowed_job.id].api_key, "Active Jobs API redacts legacy bearer key" );
					assert.ok( !data.jobs[category_restricted_job.id], "Category-restricted active Job was filtered from HTTP" );
					assert.ok( !data.jobs[group_restricted_job.id], "Group-restricted active Job was filtered from HTTP" );
					assert.ok( Tools.numKeys(data.jobs) == 1, "Only one visible active Job was returned" );
				}
			}
			{
				let params = { session_id: state.session_id };
				{
					/** @type {HttpJsonResult<{code: string | number} & {jobs?: Record<string, JobIdentity & {api_key?: string}>}>} */
					const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/get_active_jobs', params, (...result) => resolve(result)));
					assert.ok( !err && !Buffer.isBuffer(data), "No error requesting administrator active Jobs" );
					if (err || Buffer.isBuffer(data)) throw (err || new Error('Expected JSON response'));
					assert.ok( resp.statusCode == 200, "HTTP 200 from administrator active Jobs API" );
					assert.ok( data.code == 0, "Administrator active Jobs request succeeded" );
					if (!data.jobs) throw (new Error('Missing active jobs'));
					assert.ok( !!data.jobs[allowed_job.id], "Administrator received allowed active Job" );
					assert.ok( !!data.jobs[category_restricted_job.id], "Administrator received category-restricted active Job" );
					assert.ok( !!data.jobs[group_restricted_job.id], "Administrator received group-restricted active Job" );
				}
			}
			{
				{
					/** @type {HttpJsonResult<{code: string | number} & {job?: JobIdentity & {api_key?: string}}>} */
					const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json(fixture.apiURL + '/app/get_job_status', { api_key: api_key.key, id: allowed_job.id }, (...result) => resolve(result)));
					if (err || Buffer.isBuffer(data)) throw (err || new Error('Expected JSON response'));
					assert.ok( !err && data.code == 0, "Limited user can read allowed live Job status" );
					assert.ok( data.job && !data.job.api_key, "Live Job status redacts legacy bearer key" );
				}
			}
			{
				let params = { api_key: api_key.key, id: restricted_event.id };
				{
					/** @type {HttpJsonResult<{code: string | number} & {event?: EventParams}>} */
					const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/get_event', params, (...result) => resolve(result)));
					assert.ok( !err && !Buffer.isBuffer(data), "No error requesting protected Event" );
					if (err || Buffer.isBuffer(data)) throw (err || new Error('Expected JSON response'));
					assert.ok( resp.statusCode == 200, "HTTP 200 from protected Event API" );
					assert.ok( data.code == 'api', "Protected individual Event was rejected" );
				}
			}
			{
				/** @type {{user: typeof api_key, resp?: ClientBootstrap}} */
				var args = { user: api_key };
				{
					const [err] = await new Promise(resolve => fixture.engine.beforeUserLogin( args, (...result) => resolve(result)));
					assert.ok( !err, "Login bootstrap data loaded" );
					if (!args.resp?.schedule) throw (err || new Error('Missing login schedule'));
					assert.ok( !!Tools.findObject(args.resp.schedule, { id: state.event_id }), "Allowed Event was present at login" );
					assert.ok( !Tools.findObject(args.resp.schedule, { id: restricted_event.id }), "Protected Event was filtered from login" );
					assert.ok( !!args.resp.activeJobs[allowed_job.id], "Allowed active Job was present at login" );
					assert.ok( !args.resp.activeJobs[category_restricted_job.id], "Category-restricted active Job was filtered from login" );
					assert.ok( !args.resp.activeJobs[group_restricted_job.id], "Group-restricted active Job was filtered from login" );
				}
			}
			{
				{
					const [err, groups] = await new Promise(resolve => server.Storage.listGet( 'global/server_groups', 0, 0, (...result) => resolve(result)));
					assert.ok( !err, "Server Groups loaded for socket test" );
					if (err) throw err;

					var old_sockets = fixture.engine.sockets;
					/** @typedef {{schedule: {id?: string}[], active_jobs: Record<string, ScopedRecord>}} StatusPayload */
					/** @type {Partial<Record<'limited' | 'admin' | 'unbound' | 'master', StatusPayload>>} */
					const received = {};
					fixture.engine.sockets = {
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
						active_jobs: fixture.engine.getAllActiveJobs(true)
					};
					fixture.engine.authSocketEmit( 'status', socket_data, groups );
					fixture.engine.sockets = old_sockets;

					const {limited: limited_payload, admin: admin_payload, master: master_payload, unbound: unbound_payload} = received;
					assert.ok( !!limited_payload, "Limited socket received a schedule update" );
					if (!limited_payload || !admin_payload || !master_payload) throw (new Error('Missing socket status update'));
					assert.ok( limited_payload.schedule.length == 1, "Limited socket received one visible Event" );
					assert.ok( limited_payload.schedule[0].id == state.event_id, "Limited socket received only the allowed Event" );
					assert.ok( !!limited_payload.active_jobs[allowed_job.id], "Limited socket received allowed active Job" );
					assert.ok( !limited_payload.active_jobs[category_restricted_job.id], "Limited socket did not receive category-restricted active Job" );
					assert.ok( !limited_payload.active_jobs[group_restricted_job.id], "Limited socket did not receive group-restricted active Job" );
					assert.ok( admin_payload.schedule.length == 2, "Administrator socket received all Events" );
					assert.ok( !!admin_payload.active_jobs[category_restricted_job.id], "Administrator socket received all active Jobs" );
					assert.ok( !unbound_payload, "Socket without a bound user received no schedule" );
					assert.ok( master_payload === socket_data, "Master socket received the original cluster status payload" );
					assert.ok( !!master_payload.active_jobs[group_restricted_job.id], "Master socket received all active Jobs" );
					assert.ok( Tools.numKeys(socket_data.active_jobs) == 3, "Socket filtering did not mutate the source payload" );
				}
			}
		}
		finally {
			fixture.engine.activeJobs = old_active_jobs;
			for (const [list, id] of /** @type {const} */ ([
				['global/schedule', restricted_event.id], ['global/categories', restricted_category.id], ['global/api_keys', api_key.id]
			])) {
				const [err] = await new Promise(resolve => server.Storage.listFindDelete(list, { id }, (...result) => resolve(result)));
				assert.ok(!err, 'Event visibility test setup and cleanup succeeded');
			}
		}
	});

	it('testAPIRunEventEffectiveTargetPrivilege', async () => {
		// A group-limited API Key may run the stored Event, but it must not use
		// the override feature to redirect the effective Job to another group.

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

		{
			const [err] = await new Promise(resolve => server.Storage.listUnshift( 'global/api_keys', api_key, (...result) => resolve(result)));
			assert.ok( !err, "Created limited runner API Key" );

			let params = {
				api_key: api_key.key,
				id: state.event_id,
				target: 'allgrp'
			};
			{
				/** @type {HttpJsonResult<{code: string | number} & {ids?: string[]}>} */
				const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/run_event', params, (...result) => resolve(result)));
				assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );

				assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
				assert.ok( data.code == 'api', "Restricted effective target was rejected" );

				{
					const [err] = await new Promise(resolve => server.Storage.listFindDelete( 'global/api_keys', { id: api_key.id }, (...result) => resolve(result)));
					assert.ok( !err, "Removed limited runner API Key" );
				}
			}
		}
	});

	it('testAPIRunEventOverrideBoundaries', async () => {
		const engine = fixture.engine;
		const original_launch = engine.launchLocalJob;
		/** @type {LocalLaunch[]} */
		const jobs = [];
		const api_key = {
			id: 'unitoverriderunner', key: 'unitoverriderunnerkey',
			title: 'Unit Override Runner', active: 1,
			privileges: { run_events: 1, cat_limit: 1, cat_general: 1, grp_limit: 1, grp_maingrp: 1 }
		};
		const hostile = {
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

		engine.launchLocalJob = /** @param {LocalLaunch} job */ function(job) { jobs.push(job); };
		try {
			const [insertErr] = await new Promise(resolve => server.Storage.listUnshift('global/api_keys', api_key, (...result) => resolve(result)));
			assert.ok(!insertErr, 'Created override runner API Key');

			// Confirm this credential cannot edit the Event definition.
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [updateErr, , updateData] = await new Promise(resolve => engine.request.json(
				fixture.apiURL + '/app/update_event',
				{ api_key: api_key.key, id: state.event_id, plugin: 'shellplug' },
				(...result) => resolve(result)
			));
			assert.ok(!updateErr && !Buffer.isBuffer(updateData), 'Expected JSON response');
			assert.ok(!updateErr && updateData.code == 'api', 'Run-only key cannot change the saved Plugin');

			// Cover JSON bodies, query strings, title lookup, full UI objects,
			// and webhook payloads that must stay nested as opaque post_data.
			const cases = [
				{ name: 'JSON', body: Tools.mergeHashes(hostile, { id: state.event_id, api_key: api_key.key }) },
				{ name: 'GET', query: {
					id: state.event_id, api_key: api_key.key, plugin: 'shellplug',
					'params/duration': '2', 'params/script': 'untrusted',
					'params/secret': 'untrusted', 'update_event/plugin': 'shellplug',
					'plugin/id': 'shellplug', 'category/id': 'restricted',
					'constructor/cronicle_probe': 1, 'params/__proto__': 'untrusted'
				} },
				{ name: 'UI session', body: Tools.mergeHashes(hostile, {
					title: 'Updated Event Title', session_id: state.session_id
				}) },
				{ name: 'post_data', query: {
					id: state.event_id, api_key: api_key.key, post_data: 1,
					plugin: 'shellplug', 'params/duration': '2'
				}, body: hostile }
			];

			for (const item of cases) {
				jobs.length = 0;
				const url = fixture.apiURL + '/app/run_event' + (item.query ? Tools.composeQueryString(item.query) : '');
				/** @type {HttpJsonResult<{code: string | number}>} */
				const [err, , data] = await new Promise(resolve => engine.request.json(
					url,
					item.body || null,
					(...result) => resolve(result)
				));
				assert.ok(!err && !Buffer.isBuffer(data), 'Expected JSON response');
				assert.ok(!err && data.code == 0, item.name + ': request succeeded');
				const launched = jobs[jobs.length - 1];
				assert.ok(!!launched, item.name + ': job reached dispatch');
				if (launched) {
					assert.ok(!launched.api_key, 'Job does not contain a bearer key');
					if (item.name != 'UI session') {
						assert.ok(launched.api_key_id == api_key.id, 'API job attribution uses non-secret key ID');
					}
					assert.ok(launched.plugin == 'testplug', 'Saved Plugin is preserved');
					assert.ok(launched.command == 'bin/test-plugin.js', 'Command comes from the saved Plugin');
					assert.ok(launched.category == 'general', 'Saved category is preserved');
					assert.ok(launched.params.duration == '2', 'Declared parameter override is preserved');
					assert.ok(launched.params.action == 'Success', 'Sparse params retain saved values');
					assert.ok(launched.params.secret == 'Will not be shown in Event UI', 'Hidden param uses trusted Plugin value');
					assert.ok(!('script' in launched.params), 'Substituted Plugin parameter is discarded');
					for (const key of ['update_event', 'chain_params', 'complete', 'special_shutdown', 'uid', 'gid', 'cwd', 'env']) {
						assert.ok(!(key in launched), 'Untrusted ' + key + ' is absent');
					}
					assert.ok(!launched.chain && !launched.chain_error, 'Caller cannot inject Event chains');
					assert.ok(!launched.queue && !launched.detached && !launched.multiplex, 'Saved execution settings are preserved');
					if (item.name == 'JSON') {
						assert.ok(launched.timeout == 123, 'Timeout override is preserved');
						assert.ok(launched.notify_fail == 'runner@localhost', 'Notification override is preserved');
					}
					if (item.name == 'post_data') {
						assert.ok((launched.post_data && typeof launched.post_data === 'object' && 'plugin' in launched.post_data && launched.post_data.plugin) == 'shellplug', 'Webhook body remains opaque job data');
					}
				}
				assert.ok(!Reflect.has(Object, 'cronicle_probe'), 'Slash notation did not mutate an inherited constructor');
				Reflect.deleteProperty(Object, 'cronicle_probe');
			}

			const [upgradeErr] = await new Promise(resolve => server.Storage.listFindUpdate(
				'global/api_keys',
				{ id: api_key.id },
				{ privileges: Tools.mergeHashes(api_key.privileges, { job_read_only: 1 }) },
				(...result) => resolve(result)
			));
			assert.ok(!upgradeErr, 'Updated override runner to read-only');

			jobs.length = 0;
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [roErr, , roData] = await new Promise(resolve => engine.request.json(
				fixture.apiURL + '/app/run_event',
				Tools.mergeHashes(hostile, { id: state.event_id, api_key: api_key.key, 'params/duration': '3' }),
				(...result) => resolve(result)
			));
			assert.ok(!roErr && !Buffer.isBuffer(roData), 'Expected JSON response');
			assert.ok(!roErr && roData.code == 0, 'Read-only runner can run the saved Event');
			const savedJob = jobs[jobs.length - 1];
			assert.ok(savedJob && savedJob.params.duration == '10', 'Read-only runner cannot customize params');
			assert.ok(savedJob && savedJob.timeout == 300, 'Read-only runner cannot customize timeout');
		}
		finally {
			engine.launchLocalJob = original_launch;
			const [deleteErr] = await new Promise(resolve => server.Storage.listFindDelete('global/api_keys', { id: api_key.id }, (...result) => resolve(result)));
			assert.ok(!deleteErr, 'Removed override runner API Key');
		}
	});

	it('testAPIChainRestrictionPersistence', async () => {
		const { engine, apiURL } = fixture;
		const key = {
			id: 'unitchaineditor', key: 'unitchaineditorkey', title: 'Chain Editor', active: 1,
			privileges: { create_events: 1, edit_events: 1, run_events: 1, cat_limit: 1, cat_general: 1 }
		};
		const event = {
			id: 'unitchainflag', title: 'Chain Policy Test', enabled: 1,
			category: 'general', target: 'maingrp', plugin: 'testplug', params: {}, chain_disabled: false
		};
		const dispatch = engine.launchLocalJob;
		/** @type {LocalLaunch[]} */
		const jobs = [];
		engine.launchLocalJob = job => { jobs.push(job); };
		/** @param {string} method @param {object} params */
		async function call(method, params) {
			/** @type {HttpJsonResult<{code: string | number}>} */
			const [err, , body] = await new Promise(resolve => engine.request.json(apiURL + '/app/' + method, params, (...args) => resolve(args)));
			assert.ok(!err && !Buffer.isBuffer(body), 'Expected JSON response');
			return body;
		}
		try {
			const error = await new Promise(resolve => server.Storage.listUnshift('global/api_keys', key, resolve));
			assert.ok(!error, 'Created chain editor');
			const create = () => call('create_event', { ...event, api_key: key.key });
			const results = await Promise.all([create(), create()]);
			assert.ok(results.filter(result => result.code === 0).length == 1, 'Exactly one concurrent create succeeds');
			const cases = [
				{ method: 'update_event', params: { api_key: key.key, chain: 'missingtarget' }, denied: true },
				{ method: 'update_event', params: { api_key: key.key, chain_error: 'missingtarget' }, denied: true },
				{ method: 'update_event', params: { session_id: state.session_id, chain_disabled: false } },
				{ method: 'update_event', params: { session_id: state.session_id, chain: 'missingtarget' }, denied: true },
				{ method: 'run_event', params: { api_key: key.key, chain_disabled: false } },
				{ method: 'run_event', params: { session_id: state.session_id, chain_disabled: false } }
			];
			for (const item of cases) {
				jobs.length = 0;
				const data = await call(item.method, { ...item.params, id: event.id });
				assert.ok(!!data.code == !!item.denied, 'HTTP chain policy for ' + item.method);
				if (item.method == 'run_event') assert.ok(jobs.at(-1)?.chain_disabled === true, 'HTTP job inherits permanent flag');
			}
			const [err, saved] = await new Promise(resolve => server.Storage.listFind('global/schedule', { id: event.id }, (...args) => resolve(args)));
			assert.ok(!err && saved && saved.chain_disabled === true, 'Real storage retains permanent flag');
		}
		finally {
			engine.launchLocalJob = dispatch;
			delete engine.state.cursors[event.id];
			for (const [list, id] of /** @type {const} */ ([['global/schedule', event.id], ['global/api_keys', key.id]])) {
				const [err] = await new Promise(resolve => server.Storage.listFindDelete(list, { id }, (...args) => resolve(args)));
				assert.ok(!err, 'HTTP chain policy fixtures removed');
			}
		}
	});

}

module.exports = { registerEventTests };
