#!/usr/bin/env node

// CLI for Storage System
// Copyright (c) 2015 Joseph Huckaby
// Released under the MIT License

const { displayName } = require('../package.json');
var path = require('path');
var cp = require('child_process');
var os = require('os');
var fs = require('fs');
var async = require('async');
var bcrypt = require('bcryptjs');

var Args = require('pixl-args');
var Tools = require('pixl-tools');
var StandaloneStorage = require('pixl-server-storage/standalone');

// chdir to the proper server root dir
process.chdir( path.dirname( __dirname ) );

// load app's config file
/** @type {CronicleConfig} */
var config = require(path.resolve(__dirname, '../conf/config.json'));

// shift commands off beginning of arg array
var argv = process.argv.slice(2);
var firstOption = argv.findIndex(arg => arg.startsWith('-'));
var commands = argv.splice(0, firstOption < 0 ? argv.length : firstOption);

var cmd = commands.shift() || '';

// now parse rest of cmdline args, if any
var args = new Args( argv, {
	debug: false,
	verbose: false,
	quiet: false
} ).get();

// Keyed commands consume one positional operand before the storage engine starts.
const keyedCommands = new Set([
	'get', 'fetch', 'view', 'cat', 'put', 'save', 'store', 'edit', 'vi', 'delete',
	'list_create', 'list_pop', 'list_get', 'list_info', 'list_delete'
]);
let recordKey = '';
if (keyedCommands.has(cmd)) {
	const operand = commands.shift();
	if (operand === undefined) {
		if (!args.quiet) process.stderr.write("Missing storage key for " + cmd + "\n");
		process.exit(1);
	}
	recordKey = operand;
}

// copy debug flag into config (for standalone)
config.Storage.debug = args.debug;

// disable storage transactions for CLI
config.Storage.transactions = false;

/** @param {string} msg */
var print = function(msg) {
	// print message to console
	if (!args.quiet) process.stdout.write(msg);
};
/** @param {string} msg */
var verbose = function(msg) {
	// print only in verbose mode
	if (args.verbose) print(msg);
};
/** @param {string} msg */
var warn = function(msg) {
	// print to stderr unless quiet
	if (!args.quiet) process.stderr.write(msg);
};
/** @param {string} msg */
var verbose_warn = function(msg) {
	// verbose print to stderr unless quiet
	if (args.verbose && !args.quiet) process.stderr.write(msg);
};

if (config.uid && (process.getuid?.() !== 0)) {
	print( "ERROR: Must be root to use this script.\n" );
	process.exit(1);
}

// make sure cronicle isn't running (except for read-only commands)
if (!cmd.toString().match(/^(export|get|fetch|view|cat|list_get|list_info)$/)) {
	var is_running = false;
	var pid_file = config.log_dir + '/cronicled.pid';
	try {
		var pid = fs.readFileSync(pid_file, { encoding: 'utf8' });
		is_running = process.kill( Number(pid), 0 );
	}
	catch (err) {;}
	if (is_running && !args.force) {
		print( "ERROR: Please stop " + displayName + " before running this script.\n" );
		process.exit(1);
	}
}

// determine server hostname
var hostname = (process.env['HOSTNAME'] || process.env['HOST'] || os.hostname()).toLowerCase();

// find the first external IPv4 address
var ip = '';
var ifaces = os.networkInterfaces();
var addrs = Object.values(ifaces).flatMap(items => items || []);
var addr = addrs.find(item => item.family === 'IPv4' && !item.internal);
if (addr && addr.address && addr.address.match(/^\d+\.\d+\.\d+\.\d+$/)) {
	ip = addr.address;
}
else {
	print( "ERROR: Could not determine server's IP address.\n" );
	process.exit(1);
}

var isArray = Array.isArray;

// prevent logging transactions to STDOUT
config.Storage.log_event_types = {};

// allow APPNAME_key env vars to override config
var env_regex = new RegExp( "^CRONICLE_(.+)$" );
for (const [env_key, value] of Object.entries(process.env)) {
	if (value !== undefined && env_key.match(env_regex)) {
		var env_path = RegExp.$1.trim().replace(/^_+/, '').replace(/_+$/, '').replace(/__/g, '/');
		/** @type {string | number | boolean} */
		var env_value = value;
		
		// massage value into various types
		if (env_value === 'true') env_value = true;
		else if (env_value === 'false') env_value = false;
		else if (env_value.match(/^\-?\d+$/)) env_value = parseInt(env_value);
		else if (env_value.match(/^\-?\d+\.\d+$/)) env_value = parseFloat(env_value);
		
		Tools.setPath(config, env_path, env_value);
	}
}

// construct standalone storage server
var storage = new StandaloneStorage(config.Storage, function(err) {
	if (err) throw err;
	// storage system is ready to go
	
	// become correct user
	if (config.uid && (process.getuid?.() === 0)) {
		verbose( "Switching to user: " + config.uid + "\n" );
		if (!process.setuid) throw new Error("Cannot switch user on this platform");
		process.setuid( config.uid );
	}
	
	// custom job data expire handler
	storage.addRecordType( 'cronicle_job', {
		'delete': function(key, value, callback) {
			storage.delete( key, function(err) {
				storage.delete( key + '/log.txt.gz', function(err) {
					callback();
				} ); // delete
			} ); // delete
		}
	} );
	
	// process command
	verbose("\n");
	
	const key = recordKey;
	switch (cmd) {
		case 'setup':
		case 'install':
			// setup new master server
			var setup = require('../conf/setup.json');
			
			// make sure this is only run once
			storage.get( 'global/users', function(...[err]) {
				if (!err) {
					print( "Storage has already been set up.  There is no need to run this command again.\n\n" );
					process.exit(1);
				}
				
				async.eachSeries( setup.storage,
					function(params, callback) {
						verbose( "Executing: " + JSON.stringify(params) + "\n" );
						// [ "listCreate", "global/users", { "page_size": 100 } ]
						const [func, ...values] = params;
						if (typeof func !== 'string') return callback(new Error('Missing storage setup method'));
						
						// massage a few params
						if (typeof(values[1]) == 'object') {
							var obj = values[1];
							if ('created' in obj && obj.created) obj.created = Tools.timeNow(true);
							if ('modified' in obj && obj.modified) obj.modified = Tools.timeNow(true);
							if ('regexp' in obj && obj.regexp && (obj.regexp == '_HOSTNAME_')) obj.regexp = '^(' + Tools.escapeRegExp( hostname ) + ')$';
							if ('hostname' in obj && obj.hostname && (obj.hostname == '_HOSTNAME_')) obj.hostname = hostname;
							if ('ip' in obj && obj.ip && (obj.ip == '_IP_')) obj.ip = ip;
						}
						
						// call storage directly
						const method = /** @type {unknown} */ (Reflect.get(storage, func));
						if (typeof method !== 'function') return callback(new Error('Unknown storage setup method: ' + func));
						Reflect.apply(method, storage, [...values, callback]);
					},
					function(err) {
						if (err) throw err;
						
						print("\n");
						print( "Setup completed successfully!\n" );
						print( "This server ("+hostname+") has been added as the single primary master server.\n" );
						print( "An administrator account has been created with username 'admin' and password 'admin'.\n" );
						print( "You should now be able to start the service by typing: '" + path.join(__dirname, 'control.sh') + " start'\n" );
						print( "Then, the web interface should be available at: http://"+hostname+":"+config.WebServer.http_port+"/\n" );
						print( "Please allow for up to 60 seconds for the server to become master.\n\n" );
						
						storage.shutdown( function() { process.exit(0); } );
					}
				);
			} );
		break;
		
		case 'admin':
			// create or replace admin account
			// Usage: ./storage-cli.js admin USERNAME PASSWORD [EMAIL]
			var username = commands.shift();
			var password = commands.shift();
			var email = commands.shift() || 'admin@localhost';
			if (!username || !password) {
				print( "\nUsage: bin/storage-cli.js admin USERNAME PASSWORD [EMAIL]\n\n" );
				process.exit(1);
			}
			if (!username.match(/^[\w\-\.]+$/)) {
				print( "\nERROR: Username must contain only alphanumerics, dash and period.\n\n" );
				process.exit(1);
			}
			username = username.toLowerCase();
			
			const created = Tools.timeNow(true);
			const salt = Tools.generateUniqueID(64);
			var user = {
				username: username,
				password: bcrypt.hashSync(password + salt),
				full_name: "Administrator",
				email: email,
				active: 1,
				created: created,
				modified: created,
				salt: salt,
				privileges: { admin: 1 }
			};

			storage.put( 'users/' + username, user, function(err) {
				if (err) throw err;
				print( "\nAdministrator '"+username+"' created successfully.\n" );
				print("\n");
				
				storage.shutdown( function() { process.exit(0); } );
			} );
		break;
		
		case 'get':
		case 'fetch':
		case 'view':
		case 'cat':
			// get storage key
			// Usage: ./storage-cli.js get users/example
			storage.get( key, function(...[err, data]) {
				if (err) throw err;
				if (storage.isBinaryKey(key)) print( String(data) + "\n" );
				else print( ((typeof(data) == 'object') ? JSON.stringify(data, null, "\t") : data) + "\n" );
				print("\n");
				
				storage.shutdown( function() { process.exit(0); } );
			} );
		break;
		
		case 'put':
		case 'save':
		case 'store':
			// put storage key (read data from STDIN)
			// Usage: cat USER.json | ./storage-cli.js put users/example
			var json_raw = '';
			var rl = require('readline').createInterface({ input: process.stdin });
			rl.on('line', function(line) { json_raw += line; });
			rl.on('close', function() {
				print( "Writing record from STDIN: " + key + "\n" );
				
				var data = null;
				try { data = JSON.parse(json_raw); }
				catch (err) {
					warn( "Failed to parse JSON for key: " + key + ": " + err + "\n" );
					process.exit(1);
				}
				
				storage.put( key, data, function(err) {
					if (err) {
						warn( "Failed to store record: " + key + ": " + err + "\n" );
						process.exit(1);
					}
					print("Record successfully saved: "+key+"\n");
					
					storage.shutdown( function() { process.exit(0); } );
				} );
			});
		break;
		
		case 'edit':
		case 'vi':
			
			const editor = cmd === 'vi' ? 'vi' : process.env.EDITOR;
			if (!editor) {
				warn( "No EDITOR environment variable is set.\n" );
				process.exit(1);
			}
			
			storage.get( key, function(...[err, data]) {
				if (err) data = {};
				print("Spawning editor to edit record: " + key + "\n");
				
				// save to local temp file
				var temp_file = path.join( os.tmpdir(), 'cli-temp-' + process.pid + '.json' );
				fs.writeFileSync( temp_file, JSON.stringify(data, null, "\t") + "\n" );
				var stats = fs.statSync( temp_file );
				var old_mod = Math.floor( stats.mtime.getTime() / 1000 );
				
				// spawn vi but inherit terminal
				var child = cp.spawn( editor, [temp_file], {
					stdio: 'inherit'
				} );
				child.on('exit', function () {
					var stats = fs.statSync( temp_file );
					var new_mod = Math.floor( stats.mtime.getTime() / 1000 );
					if (new_mod != old_mod) {
						print("Saving new data back into record: "+key+"\n");
						
						var json_raw = fs.readFileSync( temp_file, { encoding: 'utf8' } );
						fs.unlinkSync( temp_file );
						
						var data = JSON.parse( json_raw );
						
						storage.put( key, data, function(err) {
							if (err) throw err;
							print("Record successfully saved with your changes: "+key+"\n");
							
							storage.shutdown( function() { process.exit(0); } );
						} );
					}
					else {
						fs.unlinkSync( temp_file );
						print("File has not been changed, record was not touched: "+key+"\n");
						
						storage.shutdown( function() { process.exit(0); } );
					}
				} );
				
			} ); // got data
		break;
		
		case 'delete':
			// delete storage key
			// Usage: ./storage-cli.js delete users/example
			storage.delete( key, function(err) {
				if (err) throw err;
				print("Record '"+key+"' deleted successfully.\n");
				print("\n");
				
				storage.shutdown( function() { process.exit(0); } );
			} );
		break;
		
		case 'list_create':
			// create new list
			// Usage: ./storage-cli.js list_create key
			storage.listCreate( key, null, function(...[err]) {
				if (err) throw err;
				print("List created successfully: " + key + "\n");
				print("\n");
				
				storage.shutdown( function() { process.exit(0); } );
			} );
		break;
		
		case 'list_pop':
			// pop item off end of list
			// Usage: ./storage-cli.js list_pop key
			storage.listPop( key, function(...[err, item]) {
				if (err) throw err;
				print("Item popped off list: " + key + ": " + JSON.stringify(item, null, "\t") + "\n");
				print("\n");
				
				storage.shutdown( function() { process.exit(0); } );
			} );
		break;
		
		case 'list_get':
			// fetch items from list
			// Usage: ./storage-cli.js list_get key idx len
			var idx = parseInt( commands.shift() || '0' );
			var len = parseInt( commands.shift() || '0' );
			storage.listGet( key, idx, len, function(...[err, items]) {
				if (err) throw err;
				print("Got " + items.length + " items.\n");
				print("Items from list: " + key + ": " + JSON.stringify(items, null, "\t") + "\n");
				print("\n");
				
				storage.shutdown( function() { process.exit(0); } );
			} );
		break;
		
		case 'list_info':
			// fetch info about list
			// Usage: ./storage-cli.js list_info key
			
			storage.listGetInfo( key, function(...[err, list]) {
				if (err) throw err;
				print("List Header: " + key + ": " + JSON.stringify(list, null, "\t") + "\n\n");
				var page_idx = list.first_page;
				var item_idx = 0;
				async.whilst(
					function() { return page_idx <= list.last_page; },
					function(callback) {
						// load each page
						storage._listLoadPage(key, page_idx++, false, function(...[err, page]) {
							if (err) return callback(err);
							print("Page " + Math.floor(page_idx - 1) + ": " + page.items.length + " items\n");
							callback();
						} ); // page loaded
					},
					function(err) {
						// all pages iterated
						if (err) throw err;
						print("\n");
						
						storage.shutdown( function() { process.exit(0); } );
					} // pages complete
				); // whilst
			} );
		break;
		
		case 'list_delete':
			// delete list
			// Usage: ./storage-cli.js list_delete key
			storage.listDelete( key, null, function(err) {
				if (err) throw err;
				print("List deleted successfully: " + key + "\n");
				print("\n");
				
				storage.shutdown( function() { process.exit(0); } );
			} );
		break;
		
		case 'maint':
		case 'maintenance':
			// perform daily maintenance, specify date or defaults to current day
			// Usage: ./storage-cli.js maint 2015-05-31
			storage.runMaintenance( commands.shift(), function() {
				print( "Daily maintenance completed successfully.\n" );
				print("\n");
				
				storage.shutdown( function() { process.exit(0); } );
			} );
		break;
		
		case 'export':
			// export all storage data (except completed jobs, sessions)
			var file = commands.shift();
			export_data(file);
		break;
		
		case 'import':
			// import storage data from file
			var file = commands.shift();
			import_data(file);
		break;
		
		default:
			print("Unknown command: " + cmd + "\n");
			storage.shutdown( function() { process.exit(0); } );
		break;
		
	} // switch
});

/** @param {string | undefined} file */
function export_data(file) {
	// export data to file or stdout (except for completed jobs, logs, and sessions)
	// one record per line: KEY - JSON
	/** @type {import("stream").Writable} */
	var stream = file ? fs.createWriteStream(file) : process.stdout;
	
	// file header (for humans)
	var file_header = "# " + displayName + " Data Export v1.0\n" +
		"# Hostname: " + hostname + "\n" + 
		"# Date/Time: " + (new Date()).toString() + "\n" + 
		"# Format: KEY - JSON\n\n";
	
	stream.write( file_header );
	verbose_warn( file_header );
	
	if (file) verbose_warn("Exporting to file: " + file + "\n\n");
	
	// need to handle users separately, as they're stored as a list + individual records
	storage.listEach( 'global/users',
		function(item, idx, callback) {
			var username = item.username;
			var key = 'users/' + username.toString().toLowerCase().replace(/\W+/g, '');
			verbose_warn( "Exporting user: " + username + "\n" );
			
			storage.get( key, function(...[err, user]) {
				if (err) {
					// user deleted?
					warn( "\nFailed to fetch user: " + key + ": " + err + "\n\n" );
					return callback();
				}
				
				stream.write( key + ' - ' + JSON.stringify(user) + "\n", 'utf8', callback );
			} ); // get
		},
		function(err) {
			// ignoring errors here
			// proceed to the rest of the lists
			async.eachSeries(
				/** @type {const} */ ([
					'global/users',
					'global/plugins',
					'global/categories',
					'global/server_groups',
					'global/schedule',
					'global/servers',
					'global/api_keys'
				]),
				function(list_key, callback) {
					// first get the list header
					verbose_warn( "Exporting list: " + list_key + "\n" );
					
					storage.get( list_key, function(...[err, list]) {
						if (err) return callback( new Error("Failed to fetch list: " + list_key + ": " + err) );
						
						stream.write( list_key + ' - ' + JSON.stringify(list) + "\n" );
						
						// now iterate over all the list pages
						var page_idx = list.first_page;
						
						async.whilst(
							function() { return page_idx <= list.last_page; },
							function(callback) {
								// load each page
								var page_key = list_key + '/' + page_idx;
								page_idx++;
								
								verbose_warn( "Exporting list page: " + page_key + "\n");
								
								storage.get(page_key, function(...[err, page]) {
									if (err) return callback( new Error("Failed to fetch list page: " + page_key + ": " + err) );
									
									// write page data
									stream.write( page_key + ' - ' + JSON.stringify(page) + "\n", 'utf8', callback );
								} ); // page get
							}, // iterator
							callback
						); // whilst
						
					} ); // get
				}, // iterator
				function(err) {
					if (err) {
						warn( "\nEXPORT ERROR: " + err + "\n" );
						process.exit(1);
					}
					
					verbose_warn( "\nExport completed at " + (new Date()).toString() + ".\nExiting.\n\n" );
					
					if (file) stream.end();
					
					storage.shutdown( function() { process.exit(0); } );
				} // done done
			); // list eachSeries
		} // done with users
	); // users listEach
};

/** @param {string | undefined} file */
function import_data(file) {
	// import storage data from specified file or stdin
	// one record per line: KEY - JSON
	print( "\n" + displayName + " Data Importer v1.0\n" );
	if (file) print( "Importing from file: " + file + "\n" );
	else print( "Importing from STDIN\n" );
	print( "\n" );
	
	var count = 0;
	var queue = async.queue( function(line, callback) {
		// process each line
		if (line.match(/^(\w[\w\-\.\/]*)\s+\-\s+(\{.+\})\s*$/)) {
			var key = RegExp.$1;
			var json_raw = RegExp.$2;
			print( "Importing record: " + key + "\n" );
			
			var data = null;
			try { data = JSON.parse(json_raw); }
			catch (err) {
				warn( "Failed to parse JSON for key: " + key + ": " + err + "\n" );
				return callback();
			}
			
			storage.put( key, data, function(err) {
				if (err) {
					warn( "Failed to store record: " + key + ": " + err + "\n" );
					return callback();
				}
				count++;
				callback();
			} );
		}
		else callback();
	}, 1 );
	
	// setup readline to line-read from file or stdin
	var readline = require('readline');
	var rl = readline.createInterface({
		input: file ? fs.createReadStream(file) : process.stdin
	});
	
	rl.on('line', function(line) {
		// enqueue each line
		queue.push( line );
	});
	
	rl.on('close', function() {
		// end of input stream
		var complete = function() {
			// finally, delete state so cronicle recreates it
			storage.delete( 'global/state', function(err) {
				// ignore error here, as state may not exist yet
				print( "\nImport complete. " + count + " records imported.\nExiting.\n\n" );
				storage.shutdown( function() { process.exit(0); } );
			});
		};
		
		// fire complete on queue drain
		if (queue.idle()) complete();
		else queue.drain = complete;
	}); // rl close
};
