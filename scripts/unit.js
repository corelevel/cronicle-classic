const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { stage, configureTestServer, testEnv } = require('./installation');

async function run() {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cronicle-unit-'));
	try {
		stage(dir);
		fs.mkdirSync(path.join(dir, 'logs'));
		const url = await configureTestServer(path.join(dir, 'defaults/config.json'));
		fs.cpSync(path.join(dir, 'defaults'), path.join(dir, 'conf'), { recursive: true });
		const env = { ...testEnv(), UNIT_HTTP_PORT: new URL(url).port };
		fs.cpSync(path.resolve(__dirname, '../test/unit'), path.join(dir, 'test/unit'), { recursive: true });
		execFileSync(process.execPath, ['--test', '--test-reporter=spec', 'test/unit/index.js'], { cwd: dir, env, stdio: 'inherit' });
	}
	finally {
		fs.rmSync(dir, { recursive: true, force: true });
	}
}
run();
