const { it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { promisify } = require('node:util');
const { gunzipSync } = require('node:zlib');
const { runInNewContext } = require('node:vm');
const { displayName } = require('../../package.json');
const { copyCompress, bundleCompress } = require('../../bin/build-tools');

function registerBuildTests() {
	it('testBuildCopyAndCompression', async () => {
		const dir = fs.mkdtempSync(path.resolve('data', 'copy-'));
		const source = path.join(dir, 'source');
		const dest = path.join(dir, 'copy');
		const expected = Buffer.from('asset contents');
		fs.writeFileSync(source, expected);
		await promisify(copyCompress)(source, dest);
		assert.ok(gunzipSync(fs.readFileSync(dest + '.gz')).equals(expected), 'Compressed asset is complete at callback');
		assert.ok(fs.readFileSync(dest).equals(expected), 'Copied asset is complete at callback');
	});

	it('testBuildContinuesAfterMessage', () => {
		const dir = fs.mkdtempSync(path.resolve('data', 'build-message-'));
		try {
			fs.mkdirSync(path.join(dir, 'bin'));
			fs.mkdirSync(path.join(dir, 'defaults'));
			fs.copyFileSync(require.resolve('../../bin/build.js'), path.join(dir, 'bin/build.js'));
			fs.symlinkSync(require.resolve('../../bin/build-tools.js'), path.join(dir, 'bin/build-tools.js'));
			const steps = [
				{ action: 'printMessage', lines: ['Starting [displayName]'] },
				['copyFile', 'defaults/setup.json', 'copied.json']
			];
			fs.writeFileSync(path.join(dir, 'defaults/setup.json'), JSON.stringify({ build: { dev: steps } }));
			const output = cp.execFileSync(process.execPath, ['bin/build.js', 'dev'], { cwd: dir, encoding: 'utf8' });
			assert.ok(output.includes('Starting ' + displayName), 'Build printed the configured message');
			assert.ok(fs.existsSync(path.join(dir, 'copied.json')), 'Build ran the step following the message');
			assert.ok(output.includes('Build complete.'), 'Build reached the series completion callback');
		}
		finally { fs.rmSync(dir, { recursive: true, force: true }); }
	});

	it('testOptionalMinification', async () => {
		const dir = fs.mkdtempSync(path.resolve('data', 'minify-'));
		const html = path.join(dir, 'index.html');
		const bundle = path.join(dir, 'bundle.js');
		const tag = '<script src="bundle.js"></script>';
		const block = '<!-- BUILD: JS_START --><script src="first.js"></script><script src="second.js"></script><!-- BUILD: JS_END -->';
		fs.writeFileSync(html, block);
		fs.writeFileSync(path.join(dir, 'first.js'), '/* remove this comment */ globalThis.result = 6;');
		fs.writeFileSync(path.join(dir, 'second.js'), 'globalThis.result *= 7;');
		await promisify(bundleCompress)({
			html_file: html, dest_bundle: bundle, dest_bundle_tag: tag, match_key: 'JS', uglify: true
		});
		const code = fs.readFileSync(bundle, 'utf8');
		assert.equal(runInNewContext(code + '\nresult'), 42, 'Bundled scripts execute in HTML order');
		assert.ok(!code.includes('remove this comment'), 'Minification removed the source comment');
		assert.equal(fs.readFileSync(html, 'utf8'), tag, 'HTML references the minified bundle');
	});
}

module.exports = { registerBuildTests };
