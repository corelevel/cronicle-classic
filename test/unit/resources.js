const { it } = require('node:test');
const assert = require('node:assert/strict');

/** @param {ReturnType<typeof import('./fixture').createFixture>} fixture */
function registerResourceTests(fixture) {
	it('testAPICreatePlugin', async () => {
		// test app/create_plugin api

		const params = {"params":[{"type":"textarea","id":"script","title":"Script Source","rows":10,"value":"#!/bin/sh\n\n# Enter your shell script code here"}],"title":"Copy of Shell Script","command":"bin/shell-plugin.js","enabled":1,"session_id":fixture.state.session_id};

		/** @type {HttpJsonResult<{code: string | number} & {id?: string}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/create_plugin', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );
		assert.ok( !!data.id, "Found new id in data" );

		// save plugin id for later
		fixture.state.plugin_id = data.id;

		// check to see that plugin actually got saved to storage
		const [readError, plugin] = await new Promise(resolve => fixture.server.Storage.listFind( 'global/plugins', { id: data.id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error fetching data" );
		assert.ok( !!plugin, "Data record record is non-null" );
		if (!plugin) return;
		assert.ok( plugin.username == "admin", "Username is correct" );
		assert.ok( (plugin.created || 0) > 0, "Record creation date is non-zero" );
	});

	it('testAPIUpdatePlugin', async () => {
		// test app/update_plugin api

		const params = {"id":fixture.state.plugin_id, "title":"Updated Plugin Title","session_id":fixture.state.session_id};

		/** @type {HttpJsonResult<{code: string | number}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_plugin', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );

		// check to see that plugin actually got saved to storage
		const [readError, plugin] = await new Promise(resolve => fixture.server.Storage.listFind( 'global/plugins', { id: fixture.state.plugin_id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error fetching data" );
		assert.ok( !!plugin, "Data record is non-null" );
		if (!plugin) return;
		assert.ok( plugin.username == "admin", "Username is correct" );
		assert.ok( (plugin.created || 0) > 0, "Record creation date is non-zero" );
		assert.ok( plugin.title == "Updated Plugin Title", "Title was updated correctly" );
	});

	it('testAPIDeletePlugin', async () => {
		// test app/delete_plugin api

		const params = {"id":fixture.state.plugin_id, "session_id":fixture.state.session_id};

		/** @type {HttpJsonResult<{code: string | number}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/delete_plugin', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );

		// check to see that plugin actually got deleted from storage
		const [readError, plugin] = await new Promise(resolve => fixture.server.Storage.listFind( 'global/plugins', { id: fixture.state.plugin_id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error expected for missing data" );
		assert.ok( !plugin, "Data record should be null (deleted)" );

		delete fixture.state.plugin_id;
	});

	it('testAPICreateCategory', async () => {
		// test app/create_category api

		const params = {"title":"test will del cat","description":"yo","max_children":0,"enabled":1,"notify_success":"","notify_fail":"","web_hook":"","cpu_limit":0,"cpu_sustain":0,"memory_limit":0,"memory_sustain":0,"log_max_size":0,"session_id":fixture.state.session_id};

		/** @type {HttpJsonResult<{code: string | number} & {id?: string}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/create_category', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );
		assert.ok( !!data.id, "Found new id in data" );

		// save cat id for later
		fixture.state.cat_id = data.id;

		// check to see that cat actually got saved to storage
		const [readError, cat] = await new Promise(resolve => fixture.server.Storage.listFind( 'global/categories', { id: data.id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error fetching data" );
		assert.ok( !!cat, "Data record record is non-null" );
		if (!cat) return;
		assert.ok( cat.username == "admin", "Username is correct" );
		assert.ok( (cat.created || 0) > 0, "Record creation date is non-zero" );
	});

	it('testAPIUpdateCategory', async () => {
		// test app/update_category api

		const params = {"id":fixture.state.cat_id, "title":"Updated Category Title","session_id":fixture.state.session_id};

		/** @type {HttpJsonResult<{code: string | number}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_category', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );

		// check to see that cat actually got saved to storage
		const [readError, cat] = await new Promise(resolve => fixture.server.Storage.listFind( 'global/categories', { id: fixture.state.cat_id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error fetching data" );
		assert.ok( !!cat, "Data record is non-null" );
		if (!cat) return;
		assert.ok( cat.username == "admin", "Username is correct" );
		assert.ok( (cat.created || 0) > 0, "Record creation date is non-zero" );
		assert.ok( cat.title == "Updated Category Title", "Title was updated correctly" );
	});

	it('testAPIDeleteCategory', async () => {
		// test app/delete_category api

		const params = {"id":fixture.state.cat_id, "session_id":fixture.state.session_id};

		/** @type {HttpJsonResult<{code: string | number}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/delete_category', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );

		// check to see that cat actually got deleted from storage
		const [readError, cat] = await new Promise(resolve => fixture.server.Storage.listFind( 'global/categories', { id: fixture.state.cat_id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error expected for missing data" );
		assert.ok( !cat, "Data record should be null (deleted)" );

		delete fixture.state.cat_id;
	});

	it('testAPICreateServerGroup', async () => {
		// test app/create_server_group api

		const params = {"title":"del gap","regexp":"dasds","master":0,"session_id":fixture.state.session_id};

		/** @type {HttpJsonResult<{code: string | number} & {id?: string}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/create_server_group', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );
		assert.ok( !!data.id, "Found new id in data" );

		// save group id for later
		fixture.state.group_id = data.id;

		// check to see that group actually got saved to storage
		const [readError, group] = await new Promise(resolve => fixture.server.Storage.listFind( 'global/server_groups', { id: data.id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error fetching data" );
		assert.ok( !!group, "Data record record is non-null" );
		if (!group) return;
		assert.ok( group.title == "del gap", "Title is correct" );
		assert.ok( group.regexp == "dasds", "Regexp is correct" );
	});

	it('testAPIUpdateServerGroup', async () => {
		// test app/update_server_group api

		const params = {"id":fixture.state.group_id, "title":"Updated Group Title","session_id":fixture.state.session_id};

		/** @type {HttpJsonResult<{code: string | number}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/update_server_group', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );

		// check to see that group actually got saved to storage
		const [readError, group] = await new Promise(resolve => fixture.server.Storage.listFind( 'global/server_groups', { id: fixture.state.group_id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error fetching data" );
		assert.ok( !!group, "Data record is non-null" );
		if (!group) return;
		assert.ok( group.title == "Updated Group Title", "Title was updated correctly" );
	});

	it('testAPIDeleteServerGroup', async () => {
		// test app/delete_server_group api

		const params = {"id":fixture.state.group_id, "session_id":fixture.state.session_id};

		/** @type {HttpJsonResult<{code: string | number}>} */
		const [err, resp, data] = await new Promise(resolve => fixture.engine.request.json( fixture.apiURL + '/app/delete_server_group', params, (...result) => resolve(result)));

		assert.ok( !err && !Buffer.isBuffer(data), "No error requesting API" );
		assert.ok( resp.statusCode == 200, "HTTP 200 from API" );
		assert.ok( "code" in data, "Found code prop in JSON response" );
		assert.ok( data.code == 0, "Code is zero (no error)" );

		// check to see that group actually got deleted from storage
		const [readError, group] = await new Promise(resolve => fixture.server.Storage.listFind( 'global/server_groups', { id: fixture.state.group_id }, (...result) => resolve(result)));
		assert.ok( !readError, "No error expected for missing data" );
		assert.ok( !group, "Data record should be null (deleted)" );

		delete fixture.state.group_id;
	});
}

module.exports = { registerResourceTests };
