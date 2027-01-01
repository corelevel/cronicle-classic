const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomUUID, randomBytes } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const { testEnv } = require('./installation');

/** @param {string} log @param {string} marker */
function checkEvidence(log, marker) {
	const lines = log.split(/\r?\n/).filter(line => line.startsWith('cluster-probe '));
	assert.deepEqual(lines, ['cluster-probe host=worker marker=' + marker], 'Unexpected worker probe output');
}

/** @param {number} deadline */
function remaining(deadline) {
	const ms = Math.ceil(deadline - performance.now());
	if (ms <= 0) throw Error('Stage deadline expired');
	return ms;
}

/** @param {unknown} err */
function message(err) {
	return err instanceof Error ? err.message : String(err);
}

async function run() {
	const project = require('../package.json').name + '-test-' + randomUUID();
	const fixture = path.resolve(__dirname, '../test/cluster');
	const env = { ...testEnv(), CLUSTER_IMAGE: project, CLUSTER_SECRET: randomBytes(32).toString('hex') };
	const interrupt = new AbortController();
	const stop = () => interrupt.abort(Error('Interrupted'));
	process.on('SIGINT', stop);
	process.on('SIGTERM', stop);

	let dir = '', stage = 'preparation', session = '', origin = '';
	let submission = 'no submission', jobId = '';
	/** @type {{hostname: string, master: number, disabled: boolean | number, uptime: number} | null} */
	let workerState = null;
	/** @type {{id: string, complete?: number, code?: number, hostname?: string} | null} */
	let jobState = null;
	let imageStarted = false, composeStarted = false;
	let deadline = performance.now() + 600_000;
	console.log('Cluster project ' + project);

	/** @param {string} value */
	function redact(value) {
		let safe = value.replaceAll(env.CLUSTER_SECRET, '[redacted]');
		if (session) safe = safe.replaceAll(session, '[redacted]');
		return safe.split('\n').map(line =>
			/password|secret_key|authorization|cookie|session_id|api_key|x-session-id|[?&]t=|\btoken\b/i.test(line)
				? '[credential-bearing line omitted]' : line.replace(/\b[a-f0-9]{32,}\b/gi, '[redacted]')
		).join('\n');
	}

	/** @param {string} file @param {string[]} args @param {number} timeout @param {boolean} [finalizing] @returns {Promise<string>} */
	function command(file, args, timeout, finalizing = false) {
		return new Promise((resolve, reject) => {
			if (!finalizing) interrupt.signal.throwIfAborted();
			const child = spawn(file, args, { cwd: dir || undefined, env, detached: true,
				stdio: ['ignore', 'pipe', 'pipe'] });
			let stdout = '', stderr = '', failure = '';
			child.stdout.setEncoding('utf8');
			child.stderr.setEncoding('utf8');
			child.stdout.on('data', chunk => { stdout = (stdout + chunk).slice(-65536); });
			child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-65536); });
			// A distribution build and Docker CLI plugins can spawn their own processes.
			// Wait for close after killing the process group before removing its workspace.
			function cancel() {
				failure = interrupt.signal.aborted && !finalizing ? 'Interrupted' : 'Command timed out';
				if (child.pid) {
					try { process.kill(-child.pid, 'SIGKILL'); }
					catch (err) { if (/** @type {NodeJS.ErrnoException} */ (err).code !== 'ESRCH') failure += ': ' + message(err); }
				}
			}
			const timer = setTimeout(cancel, timeout);
			if (!finalizing) interrupt.signal.addEventListener('abort', cancel, { once: true });
			child.once('error', err => { failure = err.message; });
			child.once('close', (code, signal) => {
				clearTimeout(timer);
				interrupt.signal.removeEventListener('abort', cancel);
				if (failure || code !== 0) {
					reject(Error(redact([failure || file + ' exited ' + (signal || code), (stderr || stdout).slice(-4096)].join(' ').trim())));
				}
				else resolve(stdout.trim());
			});
		});
	}

	/** @param {string[]} args @param {number} timeout @param {boolean} [finalizing] */
	function compose(args, timeout, finalizing = false) {
		return command('docker', ['compose', '-p', project, '-f', path.join(fixture, 'compose.yaml'), ...args], timeout, finalizing);
	}

	/** @param {string} name @param {number} ms */
	function enter(name, ms) {
		interrupt.signal.throwIfAborted();
		stage = name;
		deadline = performance.now() + ms;
	}

	/** @param {() => Promise<boolean>} observe */
	async function until(observe) {
		while (!await observe()) {
			await sleep(Math.min(1000, remaining(deadline)), undefined, { signal: interrupt.signal });
		}
	}

	/** @param {string} endpoint @param {object} [body] */
	function request(endpoint, body) {
		return fetch(origin + '/api/' + endpoint, {
			method: body ? 'POST' : 'GET',
			headers: { ...(session && { 'x-session-id': session }), ...(body && { 'content-type': 'application/json' }) },
			body: body && JSON.stringify(body), redirect: 'error',
			signal: AbortSignal.any([interrupt.signal, AbortSignal.timeout(Math.min(10_000, remaining(deadline)))])
		});
	}

	/** @param {string} endpoint @param {object} [body] @param {boolean} [allowMissingJob] */
	async function api(endpoint, body = {}, allowMissingJob = false) {
		const response = await request(endpoint, body);
		if (!response.ok) throw Error(endpoint + ' HTTP ' + response.status);
		const data = await response.json();
		if (allowMissingJob && data.code === 'job' && /^Failed to fetch job details:.*(?:not found|no such|FileNotFound)/i.test(data.description)) return null;
		if (data.code !== 0) throw Error(endpoint + ' failed: ' + data.code + ' ' + data.description);
		return data;
	}

	try {
		await command('docker', ['info', '--format', '{{.ServerVersion}}'], Math.min(10_000, remaining(deadline)));
		dir = await fs.mkdtemp(path.join(os.tmpdir(), project + '-'));
		await command(process.execPath, [path.join(__dirname, 'build.js')], remaining(deadline));
		for (const file of ['Dockerfile', '.dockerignore', 'start.js']) {
			await fs.copyFile(path.join(fixture, file), path.join(dir, file));
		}
		imageStarted = true;
		await command('docker', ['build', '-t', project, '.'], remaining(deadline));
		enter('daemon startup', 90_000);
		composeStarted = true;
		await compose(['up', '-d', '--wait', '--pull', 'never'], remaining(deadline));
		const port = await compose(['port', 'master', '3012'], remaining(deadline));
		assert.match(port, /^127\.0\.0\.1:\d+$/);
		origin = 'http://' + port;

		enter('worker registration and status', 30_000);
		const login = await api('user/login', { username: 'admin', password: 'admin' });
		assert.equal(typeof login.session_id, 'string');
		assert.ok(login.session_id.length);
		session = login.session_id;
		const { servers } = await api('app/get_servers');
		assert.equal(servers.master.master, 1);
		assert.ok(!servers.worker, 'Worker was already registered');
		await api('app/add_server', { hostname: 'worker' });
		await until(async () => {
			const peer = (await api('app/get_servers')).servers.worker;
			if (!peer) return false;
			workerState = { hostname: peer.hostname, master: peer.master, disabled: peer.disabled, uptime: peer.uptime };
			return peer.hostname === 'worker' && peer.master === 0 && !peer.disabled && peer.uptime > 0;
		});
		console.log('Worker status received');
		enter('job submission', 30_000);
		const marker = randomUUID();
		const event = await api('app/create_event', {
			title: 'Cluster test ' + marker, enabled: 1, category: 'general', plugin: 'shellplug',
			target: 'worker', retries: 0, multiplex: 0, queue: 0,
			params: { script: '#!/bin/sh\nprintf "cluster-probe host=%s marker=%s\\n" "$(uname -n)" ' + marker + '\n', annotate: 0, json: 0 }
		});
		assert.match(event.id, /^\w+$/);
		submission = 'submission outcome unknown';
		const { ids } = await api('app/run_event', { id: event.id });
		assert.ok(Array.isArray(ids) && ids.length === 1 && typeof ids[0] === 'string');
		assert.match(ids[0], /^\w+$/);
		jobId = ids[0];
		submission = 'submitted';
		console.log('Job ' + jobId + ' marker ' + marker);

		enter('job completion', 90_000);
		await until(async () => {
			const result = await api('app/get_job_status', { id: jobId }, true);
			if (!result) return false;
			const { id, complete, code, hostname } = result.job;
			jobState = { id, complete, code, hostname };
			assert.equal(id, jobId);
			if (!complete) return false;
			assert.equal(code, 0, 'Worker job failed');
			return true;
		});
		enter('archived job log', 30_000);
		await until(async () => {
			const response = await request('app/get_job_log?id=' + jobId);
			if (response.status === 404) {
				await response.body?.cancel();
				return false;
			}
			assert.equal(response.status, 200);
			assert.match(response.headers.get('content-type') || '', /^text\/plain\b/);
			checkEvidence(await response.text(), marker);
			return true;
		});
		console.log('Verified worker execution and archived log for ' + jobId);
	}
	catch (err) {
		process.exitCode = 1;
		console.error(redact(stage + ': ' + message(err)));
		console.error(redact(JSON.stringify({ project, submission, jobId, workerState, jobState })));
		for (const service of ['master', 'worker']) {
			try {
				const logs = composeStarted && await compose(['logs', '--no-color', '--tail', '60', service], 5000, true);
				console.error(service + ': ' + (logs ? redact(logs) : 'no daemon output available'));
			}
			catch (error) { console.error(service + ' logs unavailable: ' + redact(message(error))); }
		}
	}
	finally {
		/** @param {() => Promise<unknown>} action */
		async function cleanup(action) {
			try { await action(); }
			catch (err) {
				process.exitCode = 1;
				console.error('Cleanup: ' + redact(message(err)));
			}
		}
		if (composeStarted) {
			await cleanup(() => compose(['down', '--volumes', '--remove-orphans'], 60_000, true));
			for (const args of [['ps', '-aq'], ['volume', 'ls', '-q']]) {
				await cleanup(async () => {
					const leftovers = await command('docker', [...args, '--filter', 'label=com.docker.compose.project=' + project], 5000, true);
					assert.equal(leftovers, '', 'Resources remain for ' + project);
				});
			}
		}
		if (imageStarted) await cleanup(async () => {
			const id = await command('docker', ['image', 'ls', '-q', project], 5000, true);
			if (id) await command('docker', ['image', 'rm', project], 30_000, true);
		});
		if (dir) await cleanup(() => fs.rm(dir, { recursive: true, force: true }));
		if (interrupt.signal.aborted) process.exitCode = 1;
		process.off('SIGINT', stop);
		process.off('SIGTERM', stop);
		if (!process.exitCode) console.log('Cluster teardown complete');
	}
}

if (require.main === module) run().catch(err => { console.error(message(err)); process.exitCode = 1; });
