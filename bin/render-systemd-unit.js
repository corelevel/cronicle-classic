const fs = require('node:fs');
const path = require('node:path');

const template = fs.readFileSync(process.argv[2], 'utf8');
const root = path.resolve(process.argv[3] || '.');
if (/[\x00-\x1f\x7f]/.test(root)) {
	throw new Error('The systemd installation path cannot contain control characters.');
}

// Percent signs introduce systemd specifiers in both path and command settings.
const unitPath = root.replaceAll('%', '%%');
const commandPath = unitPath.replace(/["\\]/g, '\\$&');
const rendered = template.split('\n').map(line => {
	const replacement = /^\s*Exec\w+\s*=/.test(line) ? commandPath : unitPath;
	return line.replaceAll('@ROOT_DIR@', () => replacement);
}).join('\n');
process.stdout.write(rendered);
