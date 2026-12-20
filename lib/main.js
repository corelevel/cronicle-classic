#!/usr/bin/env node

// Cronicle Server - Main entry point
// Copyright (c) 2015 - 2023 Joseph Huckaby
// Released under the MIT License

// Cronicle's UI does not currently implement CSRF token handling.
// Force this off in code so upgrades do not require user configuration changes.
process.env.CRONICLE_User__use_csrf = "false";

// Fail early with a useful message, before loading any dependencies that require modern Node.js.
if (parseInt(process.versions.node, 10) < 26) {
	console.error("\nERROR: You are using an incompatible version of Node.js (" + process.version + ").  Cronicle Classic requires v26.0.0 or later.  Instructions: https://nodejs.org/en/download/package-manager\n");
	process.exit(1);
}

var PixlServer = require("pixl-server");

// chdir to the proper server root dir
process.chdir( require('path').dirname( __dirname ) );

var server = new PixlServer({
	
	__name: 'Cronicle',
	__version: require('../package.json').version,
	
	configFile: "conf/config.json",
	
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
