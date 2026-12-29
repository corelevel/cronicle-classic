#!/usr/bin/env node

// Simple Node Project Builder
// Copies, symlinks and compresses files into the right locations.
// Can also compact & bundle JS/CSS together for distribution.
// Copyright (c) 2015 Joseph Huckaby, MIT License.

var fs = require('fs');
var path = require('path');
var async = require('async');

var Tools = require('pixl-tools');
var mkdirp = Tools.mkdirp;

var BuildTools = require('./build-tools.js');
/** @typedef {(string | boolean)[] | ({action: string} & Record<string, unknown>)} BuildStep */
/** @type {{ build: Record<string, BuildStep[]> }} */
var setup = require('../sample_conf/setup.json');

var mode = 'dist';
if (process.argv.length > 2) mode = process.argv[2];

var steps = setup.build.common || [];
if (setup.build[mode]) {
	steps = steps.concat( setup.build[mode] );
}

// chdir to the proper server root dir
process.chdir( path.dirname( __dirname ) );

// make sure we have a logs dir
var installLog = 'install.log';
if (!fs.existsSync('.cronicle-service-account')) {
	mkdirp.sync('logs');
	fs.chmodSync('logs', '755');
	installLog = 'logs/install.log';
}

// log to file instead of console
console.log = function(msg, data) {
	if (data) msg += ' ' + JSON.stringify(data);
	fs.appendFile( installLog, msg + "\n", function() {} );
	if (mode == 'dev') process.stdout.write( msg + "\n" );
};

console.log("\nBuilding project ("+mode+")...\n");

const buildActions = new Map(Object.entries(BuildTools));
async.eachSeries( steps, function(step, callback) {
	// foreach step
	
	let name, args;
	if (Array.isArray(step)) {
		[name, ...args] = step;
	}
	else {
		const { action, ...options } = step;
		name = action;
		args = [options];
	}
	console.log(name + ": " + JSON.stringify(Array.isArray(step) ? args : args[0]));
	const tool = buildActions.get(String(name));
	if (!tool) return callback(new Error("Unknown build action: " + name));
	Reflect.apply(tool, null, [...args, callback]);
}, 
function(err) {
	// done with iteration, check for error
	if (err) {
		process.exitCode = 1;
		console.error("\nBuild Error: " + err + "\n");
	}
	else {
		console.log("\nBuild complete.\n");
	}
} );

