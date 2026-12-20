const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { gunzipSync } = require('node:zlib');
const { Script } = require('node:vm');
const { stage } = require('./installation');

const output = path.resolve('dist');
const dir = fs.mkdtempSync('.cronicle-build-');
try {
	stage(dir);
	execFileSync(process.execPath, ['bin/build.js', 'dist'], { cwd: dir, stdio: 'inherit' });
	const html = fs.readFileSync(path.join(dir, 'htdocs/index.html'), 'utf8');
	new Script(fs.readFileSync(path.join(dir, 'htdocs/js/_combo.js'), 'utf8'), { filename: '_combo.js' });
	for (const file of ['index.html', 'js/_combo.js', 'css/_combo.css']) {
		const target = path.join(dir, 'htdocs', file);
		const bytes = fs.readFileSync(target);
		if (!bytes.length || !gunzipSync(fs.readFileSync(target + '.gz')).equals(bytes) ||
			(file !== 'index.html' && !html.includes('"' + file + '"'))) {
			throw Error('Invalid production asset ' + file);
		}
	}
	fs.unlinkSync(path.join(dir, 'node_modules'));
	fs.rmSync(path.join(dir, 'logs'), { recursive: true });
	fs.writeFileSync(path.join(dir, '.cronicle-build'), '');
	if (fs.existsSync(output)) {
		if (!fs.existsSync(path.join(output, '.cronicle-build')) ||
			['data', 'queue', 'logs'].some(name => fs.existsSync(path.join(output, name)))) {
			throw Error('Refusing to replace an unknown or active installation in dist/');
		}
		fs.rmSync(output, { recursive: true });
	}
	fs.renameSync(dir, output);
	console.log('Validated distribution in dist/');
}
finally {
	fs.rmSync(dir, { recursive: true, force: true });
}
