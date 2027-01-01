#!/usr/bin/env node

// Cronicle Server - Main entry point
// Copyright (c) 2015 - 2023 Joseph Huckaby
// Released under the MIT License

const { displayName, version } = require('../package.json');

// Cronicle's UI does not currently implement CSRF token handling.
// Force this off in code so upgrades do not require user configuration changes.
process.env.CRONICLE_User__use_csrf = "false";

// Fail early with a useful message, before loading any dependencies that require modern Node.js.
if (parseInt(process.versions.node, 10) < 26) {
	console.error("\nERROR: You are using an incompatible version of Node.js (" + process.version + ").  " + displayName + " requires v26.0.0 or later.  Instructions: https://nodejs.org/en/download/package-manager\n");
	process.exit(1);
}

if (process.getuid?.() === 0 && require('fs').existsSync(require('path').join(__dirname, '../.cronicle-service-account'))) {
	console.error("Start the daemon with bin/control.sh start or run it as cronicle-classic.");
	process.exit(1);
}

var PixlServer = require("pixl-server");

// chdir to the proper server root dir
process.chdir( require('path').dirname( __dirname ) );

var server = new PixlServer({
	
	__name: displayName,
	__version: version,
	
	configFile: "conf/config.json",

	applyConfigOverrides: function() {
		if (this.config.getPath('client/name') === undefined) this.config.setPath('client/name', displayName);
		if (this.config.getPath('WebServer/http_server_signature') === undefined) {
			this.config.setPath('WebServer/http_server_signature', displayName);
		}
		// PixlServer derives the public CRONICLE_ config prefix from __name.
		// Use the original name for config lookup, including on reload.
		var configContext = new Proxy(this, {
			get: function(server, key) {
				if (key === '__name') return 'Cronicle';
				if (key === 'logDebug' || key === 'logError') return server[key].bind(server);
				return Reflect.get(server, key);
			}
		});
		PixlServer.prototype.applyConfigOverrides.call(configContext);
	},
	
	components: [
		require('pixl-server-storage'),
		require('pixl-server-web'),
		require('pixl-server-api'),
		require('pixl-server-user'),
		require('./engine.js')
	]
	
});

server.startup( function() {
	// server startup complete
	process.title = server.__name + ' Server';
} );
