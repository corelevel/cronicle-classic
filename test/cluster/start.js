const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const role = process.argv[2];
if (!['master', 'worker'].includes(role) || !process.env.CLUSTER_SECRET) {
	throw Error('Expected a cluster role and fixture secret');
}
const config = JSON.parse(fs.readFileSync('conf/config.json', 'utf8'));
Object.assign(config, {
	secret_key: process.env.CLUSTER_SECRET,
	base_app_url: 'http://' + role + ':3012',
	server_comm_use_hostnames: true,
	udp_broadcast_port: 0,
	scheduler_startup_grace: 0,
	track_manual_jobs: true
});
delete process.env.CLUSTER_SECRET;
Object.assign(config.WebServer, { bind_address: '0.0.0.0', http_port: 3012 });
fs.writeFileSync('conf/config.json', JSON.stringify(config), { mode: 0o600 });
const args = [process.execPath, 'lib/main.js', '--foreground', '--echo'];
if (role === 'master') {
	execFileSync(process.execPath, ['bin/storage-cli.js', 'setup'], { stdio: 'inherit' });
	args.push('--master');
}
process.execve(process.execPath, args, process.env);
