const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');

const root = path.resolve(__dirname, '..');

// Never inherit an operator's storage, credentials or cluster settings.
function testEnv() {
	return Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^CRONICLE_/i.test(key)));
}

/** @param {string} dir */
function stage(dir) {
	// Explicit inputs exclude developer symlinks, previous bundles and runtime data.
	for (const entry of ['package.json', 'package-lock.json', 'LICENSE', 'packaging/systemd', 'bin', 'lib', 'sample_conf',
		'htdocs/blank.html', 'htdocs/index-dev.html', 'htdocs/favicon.ico', 'htdocs/images',
		'htdocs/css/style.css', 'htdocs/js/pages', 'htdocs/js/app.js', 'htdocs/js/home-worker.js']) {
		fs.cpSync(path.join(root, entry), path.join(dir, entry), { recursive: true,
			filter(file) {
				if (fs.lstatSync(file).isSymbolicLink()) throw Error('Unexpected source link ' + file);
				return true;
			}
		});
	}
	fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
}

// Both the daemon and storage-cli consume this file. Keep their paths local
// even when a developer has edited the sample configuration.
/** @param {string} file */
async function configureTestServer(file) {
	const config = JSON.parse(fs.readFileSync(file, 'utf8'));
	const port = await freePort();
	config.base_app_url = 'http://127.0.0.1:' + port;
	Object.assign(config.WebServer, {
		http_port: port, bind_address: '127.0.0.1', https: false, https_force: false,
		http_htdocs_dir: 'htdocs'
	});
	config.Storage.engine = 'Filesystem';
	config.Storage.Filesystem = { base_dir: 'data', key_namespaces: 1 };
	config.log_dir = 'logs';
	config.queue_dir = 'queue';
	config.pid_file = 'logs/cronicled.pid';
	config.copy_job_logs_to = '';
	config.universal_web_hook = '';
	config.udp_broadcast_port = 0;
	config.scheduler_startup_grace = 0;
	config.track_manual_jobs = true;
	fs.writeFileSync(file, JSON.stringify(config));
	return config.base_app_url;
}

/** @returns {Promise<number>} */
function freePort() {
	return new Promise((resolve, reject) => {
		const listener = net.createServer();
		listener.once('error', reject);
		listener.listen(0, '127.0.0.1', () => {
			const address = listener.address();
			listener.close(() => {
				if (address && typeof address === 'object') resolve(address.port);
				else reject(Error('Missing TCP address'));
			});
		});
	});
}

module.exports = { stage, configureTestServer, testEnv };
