const { promisify } = require('node:util');
const { setTimeout: delay } = require('node:timers/promises');
const PixlServer = require('pixl-server');
const Tools = require('pixl-tools');
const Engine = require('../../lib/engine');
const { displayName, version } = require('../../package.json');

// we need a few config files
/** @type {CronicleConfig} */
const config = require('../../defaults/config.json');
const setup = require('../../defaults/setup.json');

// override things for the unit tests
config.debug = true;
config.echo = false;
config.color = false;
config.master = false;

config.WebServer.bind_address = "127.0.0.1";
config.WebServer.http_port = Number(process.env.UNIT_HTTP_PORT || 4012);
config.base_app_url = "http://127.0.0.1:" + config.WebServer.http_port;
config.udp_broadcast_port = 0;

config.email_from = "test@localhost";
config.smtp_hostname = "localhost";
config.secret_key = "UNIT_TEST";
config.log_filename = "unit.log";
config.pid_file = "logs/unit.pid";
config.debug_level = 10;
config.scheduler_startup_grace = 0;
config.job_startup_grace = 1;
config.Storage.Filesystem.base_dir = "data/unittest";
config.web_hook_config_keys = ["base_app_url", "something_custom"];
config.something_custom = "nonstandard property";
config.track_manual_jobs = true;
config.queue_dir = 'data/unitqueue';
config.User.use_csrf = false;


/** @typedef {import('pixl-server') & {Storage: import('pixl-server-storage'), WebServer: import('pixl-server-web'), API: import('pixl-server-api')}} UnitServer */

function createFixture() {
	const server = /** @type {UnitServer} */ (new PixlServer({
		__name: displayName,
		__version: version,
		config,
		components: [require('pixl-server-storage'), require('pixl-server-web'),
			require('pixl-server-api'), require('pixl-server-user'), Engine]
	}));
	async function start() {
		await promisify(server.startup.bind(server))();
		clearTimeout(server.tickTimer);
		delete server.tickTimer;
		for (const [method, key, record] of structuredClone(setup.storage)) {
			if (typeof key !== 'string' || !record || typeof record !== 'object') {
				throw Error('Invalid storage setup record');
			}
			if ('created' in record && record.created) record.created = Tools.timeNow(true);
			if ('modified' in record && record.modified) record.modified = Tools.timeNow(true);
			if ('regexp' in record && record.regexp === '_HOSTNAME_') record.regexp = '^(' + Tools.escapeRegExp(server.hostname) + ')$';
			if ('hostname' in record && record.hostname === '_HOSTNAME_') record.hostname = server.hostname;
			if ('ip' in record && record.ip === '_IP_') record.ip = server.ip;

			await new Promise((resolve, reject) => {
				/** @param {Error | null | undefined} err */
				const done = err => err ? reject(err) : resolve(undefined);
				if (method === 'listCreate') server.Storage.listCreate(key, record, (...[err]) => done(err));
				else if (method === 'put' || method === 'listPush') server.Storage[method](key, record, done);
				else throw Error('Unknown storage setup method: ' + method);
			});
		}
	}
	async function stop() {
		await delay(500);
		await new Promise(resolve => server.shutdown(() => resolve(undefined)));
		await delay(500);
	}
	return {
		server, config, start, stop,
		/** @param {() => void | Promise<void>} trigger */
		async waitForJobHook(trigger) {
			const engine = /** @type {typeof this.engine & { api_unit_test_web_hook?: (args: {params?: Record<string, unknown>}, callback: ApiReply) => void }} */ (this.engine);
			const previous = engine.api_unit_test_web_hook;
			/** @type {NodeJS.Timeout | undefined} */
			let timer;
			/** @type {Promise<Record<string, unknown>>} */
			const delivery = new Promise((resolve, reject) => {
				timer = setTimeout(() => reject(new Error('Timed out waiting for job completion webhook')), 60000);
				engine.api_unit_test_web_hook = (args, reply) => {
					if (args.params?.action == 'job_complete') resolve(args.params);
					reply({ code: 0 });
				};
			});
			try {
				const [payload] = await Promise.all([delivery, Promise.resolve().then(trigger)]);
				return payload;
			}
			finally {
				clearTimeout(timer);
				if (previous) engine.api_unit_test_web_hook = previous;
				else delete engine.api_unit_test_web_hook;
			}
		},
		state: /** @type {{session_id: string, plugin_id?: string, cat_id?: string, group_id?: string, apikey_id?: string, apikey_key?: string, event_id?: string, job_id?: string, job_log_token?: string, detached_job_id?: string, web_hook_data?: Record<string, unknown>}} */ ({ session_id: '' }),
		get engine() {
			const engine = server.components.find(
				/** @returns {value is InstanceType<typeof Engine> & CronicleServices} */
				value => value instanceof Engine && 'storage' in value && value.storage === server.Storage
			);
			if (!engine) throw new Error('Missing Cronicle engine');
			return engine;
		},
		get apiURL() { return server.config.get('base_app_url') + server.API.config.get('base_uri'); }
	};
}

module.exports = { createFixture };
