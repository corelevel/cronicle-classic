// Cronicle Auto Installer
// Copyright (c) 2015 - 2023 Joseph Huckaby, MIT License.

// To install, issue this command as root:
// curl -s "https://raw.githubusercontent.com/corelevel/cronicle-classic/master/bin/install.js" | node

var path = require('path');
var fs = require('fs');
var os = require('os');
var cp = require('child_process');

// The bootstrap installer can also be piped to Node before a package exists.
var displayName = 'Cronicle Classic';
var localManifest = path.resolve(__dirname, '../package.json');
if (path.isAbsolute(__filename) && fs.existsSync(localManifest)) {
	displayName = JSON.parse(fs.readFileSync(localManifest, 'utf8')).displayName || displayName;
}
var installer_version = '1.5';
var base_dir = '/opt/cronicle-classic';
var legacy_dir = '/opt/cronicle';
var log_file = '';
var gh_repo = 'corelevel/cronicle-classic';
var gh_releases_url = 'https://api.github.com/repos/' + gh_repo + '/releases';
var args = process.argv.slice(2);
var unitFileIndex = args.indexOf('--unit-file');
/** @type {string | undefined} */
var unitFile;
if (unitFileIndex !== -1) {
	var filename = args[unitFileIndex + 1];
	if (!filename || filename.startsWith('--')) {
		console.error('--unit-file requires a file path');
		process.exit(1);
	}
	unitFile = path.resolve(filename);
	args.splice(unitFileIndex, 2);
}
var branch = 'master';
var requestedVersion = '';
if (args.length === 2 && args[0] === '--branch') {
	branch = args[1];
	var invalidPart = branch.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock'));
	if (invalidPart || branch.startsWith('-') || branch.endsWith('.') || branch === '@' ||
		branch.includes('..') || branch.includes('@{') || /[\x00-\x20\x7f~^:?*\[\\]/.test(branch)) {
		console.error('Invalid branch name: ' + branch);
		process.exit(1);
	}
}
else if (args.length === 1 && /^\d/.test(args[0])) requestedVersion = args[0];
else if (args.length && !(args.length === 1 && args[0].toUpperCase() === 'HEAD')) {
	console.error('Usage: node install.js [--branch <name> | <version> | HEAD] [--unit-file <file>]');
	process.exit(1);
}


// don't allow npm to delete these (ugh)
var packages_to_check = ['couchbase', 'redis', 'ioredis', 'ioredis-timeout', 'sqlite3'];
/** @type {Record<string, string>} */
var packages_to_rescue = {};

// Fail before downloading or installing anything when the runtime cannot start Cronicle Classic.
if (parseInt(process.versions.node, 10) < 26) {
	console.error("\nERROR: You are using an incompatible version of Node.js (" + process.version + ").  " + displayName + " requires v26.0.0 or later.  Instructions: https://nodejs.org/en/download/package-manager\n");
	process.exit(1);
}

// Error out if we have low memory
if ((os.totalmem() < 64 * 1024 * 1024) && !process.env['CRONICLE_DANGER']) {
	console.error("\nERROR: The current machine has less than 64 MB of total RAM.  " + displayName + " will likely fail to install successfully under such low memory conditions.\n\nTo ignore this error and attempt the install anyway, set a CRONICLE_DANGER environment variable.  Do this at your own risk.\n");
	process.exit(1);
}

// make sure we have NPM available
try { cp.execSync('which npm'); }
catch (err) {
	console.error("\nERROR: NPM cannot be found.  " + displayName + " requires both Node.js and NPM to be preinstalled.  Instructions: https://nodejs.org/en/download/\n");
	process.exit(1);
}

/** @param {NodeJS.ProcessEnv} installEnv */
var restore_packages = function(installEnv) {
	// restore packages that npm killed during upgrade
	var cmd = "npm install";
	var num_found = 0;
	for (var pkg in packages_to_rescue) {
		cmd += ' ' + pkg + '@' + packages_to_rescue[pkg];
		num_found++;
	}
	if (!num_found) return; // nothing to restore
	if (log_file) {
		fs.appendFileSync(log_file, "\nExecuting npm command to restore lost packages: " + cmd + "\n");
		cmd += ' >>' + log_file + ' 2>&1';
	}
	cp.execSync(cmd, { env: installEnv });
};

/** @param {string} msg */
var print = function(msg) { 
	process.stdout.write(msg); 
	if (log_file) fs.appendFileSync(log_file, msg);
};
/** @param {string} msg */
var warn = function(msg) { 
	process.stderr.write(msg); 
	if (log_file) fs.appendFileSync(log_file, msg);
};
/** @param {string} msg @returns {never} */
function die(msg) {
	warn( "\nERROR: " + msg.trim() + "\n\n" );
	process.exit(1);
}
/** @param {string} msg */
var logonly = function(msg) {
	if (log_file) fs.appendFileSync(log_file, msg);
};

if (process.getuid?.() !== 0) {
	die( "The " + displayName + " auto-installer must be run as root." );
}

/** @param {string} dir */
function installedPackage(dir) {
	var manifest = path.join(dir, 'package.json');
	try {
		var pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
		if (pkg && pkg.name === 'Cronicle') return pkg;
		if (pkg && pkg.name === 'cronicle-classic' && pkg.version) return pkg;
		if (dir === base_dir) die("Unrecognized application in " + manifest);
	}
	catch (err) {
		if (!(err instanceof Error && 'code' in err) || err.code !== 'ENOENT') die("Cannot read " + manifest + ": " + err);
	}
	return null;
}

/** @param {unknown} version */
function supportsClassicUpgrade(version) {
	if (typeof version !== 'string') return false;
	var match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[\w.-]+)?(?:\+[\w.-]+)?$/.exec(version);
	if (!match) return false;
	var [, major, minor, patch, prerelease] = match;
	if (Number(major) !== 0) return true;
	if (Number(minor) !== 9) return Number(minor) > 9;
	return Number(patch) > 149 || (Number(patch) === 149 && !prerelease);
}

var installed = installedPackage(base_dir);
if (!installed) {
	installed = installedPackage(legacy_dir);
	if (installed) base_dir = legacy_dir;
}
if (installed && installed.name === 'Cronicle' && !supportsClassicUpgrade(installed.version)) {
	die("Detected Cronicle version " + JSON.stringify(installed.version ?? null) +
		". Upgrade Cronicle to 0.9.149 or later before installing Cronicle Classic.");
}
if (installed && installed.displayName) displayName = installed.displayName;
var log_dir = base_dir + '/logs';
print("Installation directory: " + base_dir + "\n");

// create base and log directories
var dedicatedAccount = !installed || fs.existsSync(path.join(base_dir, '.cronicle-service-account'));
try {
	fs.mkdirSync(base_dir, { recursive: true, mode: 0o755 });
	fs.mkdirSync(log_dir, { recursive: true, mode: 0o755 });
}
catch (err) { die("Failed to prepare installation directories: " + err); }

// Keep privileged installer output outside service-writable runtime directories.
log_file = (dedicatedAccount ? base_dir : log_dir) + '/install.log';
logonly( "\nStarting install run: " + (new Date()).toString() + "\n" );

print( 
	"\n" + displayName + " Installer v" + installer_version + "\n" +
	"Copyright (c) 2015 - 2022 PixlCore.com. MIT Licensed.\n" + 
	"Log File: " + log_file + "\n\n" 
);

process.chdir( base_dir );

var is_preinstalled = !!installed;
var cur_version = installed && installed.version;
var new_version = requestedVersion || branch;

var is_running = false;
if (is_preinstalled && installed.name !== 'Cronicle') {
	var pid_file = log_dir + '/cronicled.pid';
	try {
		var pid = fs.readFileSync(pid_file, 'utf8').trim();
		if (/^[1-9]\d*$/.test(pid)) is_running = process.kill(Number(pid), 0);
	}
	catch (err) {;}
}

if (installed && installed.name === 'Cronicle') checkLegacyDaemonBeforeUpgrade();

function checkLegacyDaemonBeforeUpgrade() {
	var config;
	try { config = JSON.parse(fs.readFileSync('conf/config.json', 'utf8')); }
	catch (err) { die("Cannot read the legacy daemon configuration: " + (err instanceof Error ? err.message : String(err))); }
	var daemonPidFile = process.env.CRONICLE_pid_file || config.pid_file || path.join(log_dir, 'cronicled.pid');
	var daemonPid;
	try { daemonPid = fs.readFileSync(daemonPidFile, 'utf8').trim(); }
	catch (err) {
		if (!(err instanceof Error && 'code' in err) || err.code !== 'ENOENT') die("Cannot check the Cronicle PID file: " + (err instanceof Error ? err.message : String(err)));
	}
	if (daemonPid) {
		if (!/^[1-9]\d*$/.test(daemonPid)) die("Invalid Cronicle PID file: " + daemonPidFile);
		try {
			process.kill(Number(daemonPid), 0);
		}
		catch (err) {
			if (!(err instanceof Error && 'code' in err) || err.code !== 'ESRCH') die("Cannot check the Cronicle process: " + (err instanceof Error ? err.message : String(err)));
			daemonPid = null;
		}
		if (daemonPid) {
			var snapshot;
			try {
				snapshot = cp.execFileSync('ps', ['-ww', '-p', daemonPid, '-o', 'uid=', '-o', 'args='],
					{ encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
			}
			catch (err) { die("Cannot verify the process in the Cronicle PID file. Confirm shutdown and retry."); }
			var match = /^(\d+)\s+Cronicle Server$/.exec(snapshot);
			if (match) {
				if (match[1] === '0') warn("WARNING: Cronicle is running as root (UID 0).\n");
				die("Stop the Cronicle daemon before upgrading to Classic.");
			}
		}
	}

	// A stopped process has no observable effective UID. Inspect the launch settings instead.
	var serviceUser;
	if (process.platform === 'linux') {
		try {
			var unit = cp.execFileSync('systemctl', ['show', 'cronicle.service', '--property=LoadState,User,DynamicUser'],
				{ encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
			if (/^LoadState=loaded$/m.test(unit)) {
				var user = /^User=(.*)$/m.exec(unit);
				serviceUser = user?.[1] || (/^DynamicUser=yes$/m.test(unit) ? 'cronicle' : 'root');
			}
		}
		catch (err) { /* Manual starts and other init systems may have no systemd unit. */ }
	}
	var configuredUid = config.uid;
	/** @param {unknown} user */
	var rootUser = user => user === 'root' || String(user) === '0';
	if (serviceUser && !rootUser(serviceUser)) print("Cronicle service is configured to run as " + serviceUser + ".\n");
	else if (configuredUid && !rootUser(configuredUid)) print("Cronicle has a configured daemon UID of " + configuredUid + ".\n");
	else if (serviceUser || rootUser(configuredUid)) warn("WARNING: Cronicle is configured to run as root (UID 0). This upgrade preserves its service configuration. We recommend configuring the service to run under a dedicated non-root account such as cronicle-classic.\n");
	else warn("WARNING: Could not verify the stopped Cronicle daemon's previous user. If it was started as root, it ran as root.\n");
}

if (requestedVersion) {
	print("Fetching release list...\n");
	logonly("Releases URL: " + gh_releases_url + "\n");
	cp.exec('curl -fsSL "' + gh_releases_url + '"', function(err, stdout) {
		if (err) die("Failed to fetch release list: " + err);
		var releases;
		try { releases = JSON.parse(stdout); }
		catch (err) { die("Failed to parse JSON from GitHub: " + err); }
		if (!Array.isArray(releases)) die("Unexpected response from GitHub Releases API");
		var release = releases.find(rel => rel.tag_name.replace(/^\D+/, '') === requestedVersion);
		if (!release) die("Release not found: " + requestedVersion);
		install(release.tarball_url.replace(/[^\w:/.-]+/g, ''));
	});
}
else {
	install('https://github.com/' + gh_repo + '/archive/refs/heads/' + branch.split('/').map(encodeURIComponent).join('/') + '.tar.gz');
}

function migrateClientTitle() {
	var configFile = fs.realpathSync(path.join(base_dir, 'conf/config.json'));
	var source = fs.readFileSync(configFile, 'utf8');
	// Preserve numeric literals, including values outside JS integer precision.
	var config = JSON.parse(source, (key, value, context) =>
		typeof value === 'number' ? JSON.rawJSON(context.source ?? String(value)) : value
	);
	if (config.client?.name !== 'Cronicle') return;

	// Classic supplies its display name when the title has no explicit override.
	delete config.client.name;
	var stat = fs.statSync(configFile);
	var tempDir = fs.mkdtempSync(path.join(path.dirname(configFile), '.cronicle-title-'));
	var tempFile = path.join(tempDir, 'config.json');
	try {
		fs.writeFileSync(tempFile, JSON.stringify(config, null, '\t') + '\n', { mode: 0o600 });
		fs.chownSync(tempFile, stat.uid, stat.gid);
		fs.chmodSync(tempFile, stat.mode & 0o7777);
		fs.renameSync(tempFile, configFile);
	}
	finally {
		fs.rmSync(tempDir, { recursive: true, force: true });
	}
}

/** @param {string} tarball_url */
function install(tarball_url) {
	// sanity check
	if (requestedVersion && is_preinstalled && installed.name === 'cronicle-classic' && cur_version === requestedVersion) {
		print("\nVersion " + cur_version + " is already installed.\n\n");
		process.exit(0);
	}
	
	// proceed with installation
	if (is_preinstalled) print("Upgrading " + displayName + " from v"+cur_version+" to "+new_version+"...\n");
	else print("Installing " + displayName + " "+new_version+"...\n");
	
	if (is_running) {
		print("\n");
		try { cp.execSync( base_dir + "/bin/control.sh stop", { stdio: 'inherit' } ); }
		catch (err) { die("Failed to stop " + displayName + ": " + err); }
		print("\n");
	}
	
	// download tarball and expand into current directory
	logonly( "Tarball URL: " + tarball_url + "\n" );
	
	cp.exec('curl -fL "' + tarball_url + '" | tar zxf - --strip-components 1', function (err, stdout, stderr) {
		if (err) {
			print( stdout.toString() );
			warn( stderr.toString() );
			die("Failed to download release: " + tarball_url + ": " + err);
		}
		else {
			logonly( stdout.toString() + stderr.toString() );
		}
		
		try {
			var json = JSON.parse(fs.readFileSync(base_dir + '/package.json', 'utf8'));
			if (json.displayName) displayName = json.displayName;
		}
		catch (err) {
			die("Failed to download package: " + tarball_url + ": " + err);
		}
		
		print( is_preinstalled ? "Updating dependencies...\n" : "Installing dependencies...\n");
		
		var npm_cmd = is_preinstalled ? "npm update --unsafe-perm" : "npm install --unsafe-perm";
		logonly( "Executing command: " + npm_cmd + "\n" );
		
		// temporarily stash add-on modules that were installed separately (thanks npm)
		if (is_preinstalled) packages_to_check.forEach( function(pkg) {
			if (fs.existsSync('node_modules/' + pkg)) {
				packages_to_rescue[pkg] = JSON.parse( fs.readFileSync('node_modules/' + pkg + '/package.json', 'utf8') ).version;
			}
		});
		
		// install dependencies via npm
		var installEnv = { ...process.env, CRONICLE_BOOTSTRAP_INSTALL: '1', CRONICLE_INSTALL_UPGRADE: is_preinstalled ? '1' : '0' };
		cp.exec(npm_cmd, { env: installEnv }, function (err, stdout, stderr) {
			if (err) {
				print( stdout.toString() );
				warn( stderr.toString() );
				if (is_preinstalled) restore_packages(installEnv);
				die("Failed to install dependencies: " + err);
			}
			else {
				logonly( stdout.toString() + stderr.toString() );
			}
			
			// Run registration from the privileged bootstrap, independently of npm lifecycle hooks.
			if (!is_preinstalled && fs.existsSync('bin/register-service.sh')) {
				print("Registering the startup service...\n");
				try {
					var registerArgs = ['bin/register-service.sh'];
					if (unitFile) registerArgs.push('--unit-file', unitFile);
					cp.execFileSync('sh', registerArgs, { env: installEnv, stdio: 'inherit' });
				}
				catch (err) { die("Failed to register the startup service. See the error above."); }
			}
			else if (is_preinstalled && installed.name === 'cronicle-classic' && dedicatedAccount &&
				process.platform === 'linux' && fs.existsSync('/run/systemd/system')) {
				var unit = cp.spawnSync('systemctl', ['show', 'cronicleclassic.service', '--property=LoadState', '--value'], { encoding: 'utf8' });
				if (unit.stdout?.trim() === 'not-found') {
					warn("Startup service cronicleclassic.service is missing. To register it, run as root: npm --prefix " + base_dir + " run boot\n");
				}
			}

			print("Running post-install script...\n");
			logonly( "Executing command: node bin/build.js dist\n" );
			
			// finally, run postinstall script
			cp.exec('node bin/build.js dist', function (err, stdout, stderr) {
				if (is_preinstalled) {
					// for upgrades only print output on error
					if (err) {
						print( stdout.toString() );
						warn( stderr.toString() );
						if (is_preinstalled) restore_packages(installEnv);
						die("Failed to run post-install: " + err);
					}
					else {
						if (is_preinstalled) restore_packages(installEnv);
						if (installed.name === 'Cronicle') {
							try { migrateClientTitle(); }
							catch (err) { die("Failed to migrate the web title in conf/config.json: " + (err instanceof Error ? (('code' in err && err.code) || err.name) : String(err))); }
						}
						print("Upgrade complete.\n\n");
						
						if (is_running) {
							try { cp.execSync( base_dir + "/bin/control.sh start", { stdio: 'inherit' } ); }
							catch (err) { die("Failed to start " + displayName + ": " + err); }
							print("\n");
						}
					}
				} // upgrade
				else {
					// first time install, always print output
					print( stdout.toString() );
					warn( stderr.toString() );
					
					if (err) {
						die("Failed to run post-install: " + err);
					}
					else {
						print("Installation complete.\n\n");
					}
				} // first install
				
				logonly( "Completed install run: " + (new Date()).toString() + "\n" );
				
				process.exit(0);
			} ); // build.js
		} ); // npm
	} ); // download
}
