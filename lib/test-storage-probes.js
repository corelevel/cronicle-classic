const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

/** @param {{ok(value: boolean, message: string): void, done(): void}} test */
module.exports = function testStorageMaintenanceProbes(test) {
	const root = path.dirname(__dirname);
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cronicle-storage-probes-'));
	const source = path.join(dir, 'source');
	const target = path.join(dir, 'target');
	const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^CRONICLE_/i.test(key)));

	/** @param {string} command @param {string[]} args @param {string} [store] @param {string} [input] @param {NodeJS.ProcessEnv} [extraEnv] */
	function run(command, args, store = source, input, extraEnv = {}) {
		return spawnSync(process.execPath, ['bin/' + command + '.js', ...args], {
			cwd: dir, env: { ...env, ...extraEnv, CRONICLE_Storage__Filesystem__base_dir: store }, input,
			encoding: 'utf8', timeout: 15000
		});
	}

	try {
		fs.cpSync(path.join(root, 'bin'), path.join(dir, 'bin'), { recursive: true });
		fs.cpSync(path.join(root, 'sample_conf'), path.join(dir, 'conf'), { recursive: true });
		for (const name of ['package.json', 'lib', 'node_modules']) {
			fs.symlinkSync(path.join(root, name), path.join(dir, name));
		}
		fs.mkdirSync(path.join(dir, 'logs'));
		const file = path.join(dir, 'conf/config.json');
		const config = JSON.parse(fs.readFileSync(file, 'utf8'));
		config.Storage.Filesystem.base_dir = source;
		config.Storage.transactions = false;
		config.NewStorage = structuredClone(config.Storage);
		config.NewStorage.Filesystem.base_dir = target;
		fs.writeFileSync(file, JSON.stringify(config));
		test.ok(run('storage-cli', ['setup']).status === 0, 'Initialized disposable source storage');

		const probeKeys = new Set();
		for (const [command, store, logName] of [
			['storage-repair', source, 'StorageRepair.log'],
			['storage-migrate', target, 'StorageMigration.log']
		]) {
			for (const dry of [true, false]) {
				const label = command + (dry ? ' dry run' : ' live run');
				const log = path.join(dir, 'logs', logName);
				fs.writeFileSync(log, '');
				const put = run('storage-cli', ['put', 'test/test1'], store, '{"marker":"keep this record"}');
				test.ok(put.status === 0, label + ' fixture saved');
				const result = run(command, dry ? ['--dryrun'] : ['--verbose']);
				test.ok(result.status === 0, label + ' succeeded: ' + result.stderr);
				const get = run('storage-cli', ['get', 'test/test1'], store);
				test.ok(get.status === 0 && get.stdout.includes('keep this record'), label + ' preserved existing record');
				const transactions = fs.readFileSync(log, 'utf8');
				if (dry) {
					test.ok(!/\[transaction\]\[(put|delete)\]/.test(transactions), label + ' issued no writes or deletes');
				}
				else {
					const key = /\[transaction\]\[put\]\[(test\/[^\]]+)\]/.exec(transactions)?.[1];
					test.ok(!!key && key !== 'test/test1' && !probeKeys.has(key), label + ' used a fresh probe key');
					if (key) {
						probeKeys.add(key);
						test.ok(transactions.includes('[transaction][delete][' + key + ']'), label + ' removed its probe');
					}
				}
			}
		}
		// An incorrect header count triggers a rebuild of two otherwise readable pages.
		const key = 'logs/activity';
		const records = new Map([
			[key, JSON.stringify({ type: 'list', first_page: 0, last_page: 1, page_size: 1, length: 3 })],
			[key + '/0', JSON.stringify({ type: 'list_page', items: [{ id: 'keep-first' }] })],
			[key + '/1', JSON.stringify({ type: 'list_page', items: [{ id: 'keep-second' }] })]
		]);
		for (const [name, json] of records) {
			test.ok(run('storage-cli', ['put', name], source, json).status === 0, 'Created rebuild fixture ' + name);
		}
		const fault = path.join(dir, 'read-fault.cjs');
		fs.writeFileSync(fault, `
			const Storage = require('pixl-server-storage');
			const get = Storage.prototype.get;
			let reads = 0;
			Storage.prototype.get = function(key, callback) {
				if (key === 'logs/activity/1' && ++reads === 2) {
					return callback(Object.assign(new Error('simulated rebuild read failure'), { code: 'EIO' }));
				}
				return get.call(this, key, callback);
			};
		`);
		const failed = run('storage-repair', [], source, undefined, { NODE_OPTIONS: '--require=' + fault });
		test.ok(failed.status === 1 && failed.stderr.includes('simulated rebuild read failure'), 'Rebuild reports the page read failure');
		for (const [name, json] of records) {
			const get = run('storage-cli', ['get', name]);
			test.ok(get.status === 0 && JSON.stringify(JSON.parse(get.stdout)) === json, 'Failed rebuild preserved ' + name);
		}

	}
	finally { fs.rmSync(dir, { recursive: true, force: true }); }
	test.done();
};
