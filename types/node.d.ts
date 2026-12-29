/// <reference path="./pixl-class.d.ts" />
/// <reference path="./engine.d.ts" />
/// <reference path="./pixl-storage.d.ts" />
/// <reference path="./pixl-server.d.ts" />
/// <reference path="./jstimezonedetect.d.ts" />
/// <reference path="./pixl-tools.d.ts" />
/// <reference path="./async.d.ts" />
/// <reference lib="es2026.json" />

// Configuration files are operator supplied. Storage engines accept additional options.
interface CronicleConfig {
	uid?: string | number
	Storage: Record<string, any>
	NewStorage?: Record<string, any>
	User: Record<string, any>
	WebServer: Record<string, any>
	[key: string]: any
}

// pixl-cli installs these globals via cli.global().
declare const Tools: typeof import('pixl-tools')
declare function print(message: string): void
declare function verbose(message: string): void
declare function die(message: string): never
declare const bold: { (message: string): string, yellow: typeof cyan, red: typeof cyan }
declare function cyan(message: string): string
declare function green(message: string): string
declare function magenta(message: string): string
declare function gray(message: string): string

declare module 'uncatch' {
	export function on(event: 'uncaughtException', listener: (reason: unknown) => void): NodeJS.EventEmitter
}

declare module 'uglify-js' {
	export function minify(sources: string[]): { code: string } | { error: unknown, code?: never }
}

declare module 'netmask' {
	export class Netmask {
		constructor(network: string)
		broadcast: string | undefined
	}
}

declare module 'pixl-mail' {
	class Mailer {
		constructor(host?: string, port?: number)
		setOptions(options: Record<string, unknown>): void
		send(template: string | Buffer, substitutions: Record<string, unknown>,
			callback: (error: Error | null | undefined, rendered?: string) => void): void
	}
	export = Mailer
}

interface LaunchCategory {
	title: string
	enabled: number | boolean
	max_children?: number
	notify_success?: string
	notify_fail?: string
	web_hook?: string
	memory_limit?: number
	memory_sustain?: number
	cpu_limit?: number
	cpu_sustain?: number
}
interface LaunchPlugin {
	title: string
	enabled: number | boolean
	command: string
	cwd?: string
	uid?: string | number
	gid?: string | number
	env?: Record<string, string>
	params?: {id: string, type: string, value?: unknown}[]
}
interface PluginUpdate extends Record<string, unknown> {
	update_event?: object
	html?: {content?: string}
}
interface LocalLaunch extends JobIdentity, Record<string, unknown> {
	time_start: number
	progress?: number
	time_dead?: number
	catch_up?: number | boolean
	timeout?: number
	memory_limit?: number
	memory_sustain?: number
	cpu_limit?: number
	cpu_sustain?: number
	log_max_size?: number
	web_hook?: string
	notify_fail?: string
	chain_disabled?: boolean
	chain_params?: object
	chain_data?: object
	command: string
	event_title: string
	params: Record<string, unknown>
	now: number
	when?: number
	cwd?: string
	uid?: string | number
	gid?: string | number
	env?: Record<string, string>
	log_file?: string
	pid?: number
	code?: number
	description?: string
	complete?: number | boolean
	update_event?: object
	time_end?: number
	elapsed?: number
	log_file_size?: number
	log_expire_days?: number
	notify_success?: string
	abort_reason?: string
	notes?: string
	chain?: string
	chain_error?: string
	retries?: number
	retry_delay?: number
	cpu?: {count: number, total: number, max: number, min: number, current: number}
	mem?: {count: number, total: number, max: number, min: number, current: number}
}
type FinishingJob = LocalLaunch & {log_file: string}
type DispatchEvent = ScheduledEvent & ScopedRecord & {
	plugin: string
	params: Record<string, unknown>
	queue_max?: number
	now?: number
	chain_disabled?: boolean
	multiplex?: number | boolean
	stagger?: number
}
type LaunchReply = StorageRead<LocalLaunch[]>
type JobUpdate = {id: string, chain_disabled?: boolean} & Record<string, unknown>
type JobAbort = {id: string, reason?: string, no_rewind?: boolean | number}
type JobLogFile = {id: string, hostname?: string, log_file: string, event_title?: string}
type JobIdentity = ScopedRecord & {id: string, event: string, hostname: string}
type JobStreamReply = ApiFailure & ((status: string, headers: Record<string, string>, body: string | import('node:stream').Readable) => void)
type ClusterMember = {hostname: string, ip?: string}
interface ClusterPeer extends ClusterMember {
	master?: boolean | number
	socket?: import('socket.io-client').Socket & {_pixl_disconnected?: boolean}
	socketReconnectDelay?: number
	socketReconnectTimer?: NodeJS.Timeout
	disabled?: boolean | number
	active_jobs?: Record<string, LocalLaunch>
	queue?: Record<string, QueueTask>
	epoch?: number
	uptime?: number
	data?: {cpu?: number, mem?: number}
	clock_drift?: number
}
interface ClusterSocketEvents {
	authenticate(params: {master_hostname?: string, now?: string | number, token: string}): void
	launch_job(job: LocalLaunch): void
	abort_job(stub: {id: string, reason?: string}): void
	update_job(stub: {id: string}): void
	restart_server(args: {reason?: string}): void
	shutdown_server(args: {reason?: string}): void
	watch_job_log(args: {id: string, token?: string, display?: boolean, timezone?: string}): void
	groups_changed(): void
	logout(): void
	master_ping(): void
	error(error: Error): void
}
interface BroadcastSocket {
	id: string
	_pixl_master?: boolean
	_pixl_auth?: boolean
	_pixl_user?: ApiPrincipal
	emit(event: string, data: object): void
	disconnect(): void
}
interface LogSocket {
	id: string
	request: {connection: {remoteAddress?: string}}
	_pixl_log_watcher?: NodeJS.Timeout
	_pixl_disconnected?: boolean
	emit(event: 'log_data', data: string[]): void
}
interface ClusterSocket extends BroadcastSocket, Omit<LogSocket, 'emit'> {
	client: {conn: {remoteAddress?: string}}
	on<K extends keyof ClusterSocketEvents>(event: K, handler: ClusterSocketEvents[K]): void
	on(event: 'disconnect', handler: () => void): void
}
type ClusterGroup = {id: string, title: string, regexp: string, master?: number | boolean}
type PeerHealth = {code: 0, tick_age: number} | {code: string, description: string}
type HttpJsonResult<T> = [Error, import('node:http').IncomingMessage | null, Buffer | null] | [null, import('node:http').IncomingMessage, T]
interface ClientBootstrap {
	epoch: number
	servers: Record<string, ClusterMember>
	nearby: Record<string, ClusterMember>
	activeJobs: Record<string, ScopedRecord>
	eventQueue: Record<string, number>
	state: {enabled: number | boolean}
	server_groups?: ClusterGroup[]
	schedule?: ScopedRecord[]
	categories?: CategoryParams[]
	plugins?: PluginParams[]
}
interface ActivityContext {
	user?: ApiPrincipal
	admin_user?: {username: string}
	ip?: string
	request?: {headers: import('node:http').IncomingHttpHeaders}
}
type ApiSession = {type: 'api', username?: never} | {type: 'user', username: string}
type ApiPrincipal = {active: number | boolean, privileges: Record<string, number | boolean>} & (
	{key: string, id: string, title: string, username?: string} |
	{username: string, key?: never, id?: never, title?: never}
)
type StorageRead<T> = (...result: [Error, null?, ...unknown[]] | [null, T, ...unknown[]]) => void | false
type ApiCredentials = {api_key?: string, session_id?: string}
interface ApiArgs<P, Q = Record<string, string>> extends GroupScope {
	params: P & ApiCredentials
	query: Q & ApiCredentials
	cookies: Record<string, string>
	request: import('node:http').IncomingMessage
	response: import('node:http').ServerResponse
	user?: ApiPrincipal
	session?: ApiSession
}
type ApiReply<S extends object = Record<never, never>> = (response: ({code: 0} & S) | {code: string | 1, description: string}) => void
type PageQuery = {offset?: string | number, limit?: string | number}
type ListPage<T> = {rows: T[], list: {length: number}}
interface CategoryParams {
	id?: string
	title?: string
	description?: string
	enabled?: number | boolean
	abort_jobs?: number
	created?: number
	modified?: number
	username?: string
	api_key_id?: string
	api_title?: string
}
interface EventParams extends Partial<ScheduledEvent> {
	category?: string
	target?: string
	plugin?: string
	params?: Record<string, unknown>
	post_data?: unknown
	created?: number
	modified?: number
	username?: string
	api_key_id?: string
	api_title?: string
	max_children?: number
	timeout?: number
	abort_jobs?: number
	reset_cursor?: number
}
interface PluginParams {
	enabled?: number | boolean
	id?: string
	title?: string
	command?: string
	params?: {id: string, type: string, title?: string}[]
	abort_jobs?: number
	username?: string
	created?: number
	modified?: number
}
interface ApiKeyParams {
	id?: string
	title?: string
	description?: string
	active?: number | string
	key?: string
	username?: string
	created?: number
	modified?: number
	privileges?: Record<string, number | boolean>
}
type ApiFailure = (response: {code: string, description: string}, status?: string, headers?: Record<string, string>) => void
type GroupScope = {server_groups?: {id: string, regexp: string}[]}
type ScopedRecord = {category: string, target: string}
type ChainFields = {chain_disabled?: unknown, chain?: string, chain_error?: string, chain_params?: object}
type SessionResult = [Error, null, null] | [null, ApiSession, ApiPrincipal]
type SessionCallback = (...result: SessionResult) => void | false

interface ScheduledEvent {
	queue?: number | boolean
	id: string
	title: string
	enabled: number | boolean
	catch_up?: number | boolean
	timezone?: string
	timing?: Partial<Record<'minutes' | 'hours' | 'weekdays' | 'days' | 'months' | 'years', number[]>>
	notify_fail?: string
	web_hook?: string
	chain_error?: string
}

declare module 'pixl-perf' {
	type Timestamp = [number, number]
	class Perf {
		scale: number
		perf: Record<string, { start?: Timestamp, end?: Timestamp | number, elapsed: number }>
		setScale(scale: number): void
		begin(id?: string): { end(): number | undefined } | undefined
		end(id?: string, start?: Timestamp): number | undefined
		metrics(): { scale: number, perf: Record<string, number>, counters: Record<string, number> }
		summarize(prefix?: string): string
	}
	export = Perf
}

declare module 'pixl-json-stream' {
	class JSONStream<Input extends object = Record<string, unknown>> {
		constructor(input: NodeJS.ReadableStream, output: NodeJS.WritableStream)
		recordRegExp: RegExp
		on(event: 'json', listener: (record: Input) => void): this
		on(event: 'text', listener: (line: string) => void): this
		on(event: 'error', listener: (error: Error | string, input?: string) => void): this
		emit(event: 'text', line: string): boolean
		write(record: object): boolean
	}
	export = JSONStream
}

interface PluginJob<Params> {
	id: string
	log_file: string
	hostname: string
	now: number
	params: Params
	chain?: string
	chain_description?: string
	escape_chain_description?: string
}

declare module 'pixl-request' {
	type Response = import('node:http').IncomingMessage & { statusCode: number, statusMessage: string }
	type RequestError = Error & { code?: string | number }
	type Perf = import('pixl-perf')
	type BufferedResult = [null, Response, Buffer, Perf] |
		[RequestError, (Response | null)?, (Buffer | null)?, Perf?]

	class Request {
		constructor(userAgent?: string)
		setTimeout(milliseconds: number): void
		setConnectTimeout(milliseconds: number): void
		setIdleTimeout(milliseconds: number): void
		setFollow(redirects: number): void
		setHeader(name: string, value: string): void
		json<T>(url: string, data: object | null, callback: (...result: HttpJsonResult<T>) => void): void
		json<T>(url: string, data: object | null, options: object, callback: (...result: HttpJsonResult<T>) => void): void
		get(url: string, callback: (...result: BufferedResult) => void): void
		get(url: string, options: object, callback: (...result: BufferedResult) => void): void
		post(url: string, options: object, callback: (...result: BufferedResult) => void): void
		request(url: string, options: { method: string, rejectUnauthorized?: boolean, data?: Buffer },
			callback: (...result: BufferedResult) => void): void
	}
	export = Request
}

declare module 'pixl-logger' {
	class Logger {
		archive(source: string, dest: string, epoch: number, done: (err: Error | null) => void): void
		rotate(source: string, dest: string, done: (err: Error | null) => void): void
		constructor(file: string, columns: string[], options?: { debugLevel?: number, sync?: boolean, echo?: boolean, color?: boolean })
		set(key: 'hostname' | 'component', value: string): void
		set(key: 'debugLevel', value: number): void
		set(key: 'sync', value: boolean): void
		debug(level: number, message: string, data?: unknown): void
		error(code: string | number, message: string, data?: unknown): void
		transaction(code: string | number, message: string, data?: unknown): void
	}
	export = Logger
}

type CliScalar = string | number | boolean
type CliArguments = Record<string, CliScalar | CliScalar[] | undefined>

declare module 'pixl-args' {
	class Args {
		constructor(argv: string[], defaults?: CliArguments)
		get(): CliArguments
	}
	export = Args
}

declare module 'pixl-cli' {
	export const args: CliArguments
	export function global(): void
	export const progress: {
		start(options: { max: number }): void
		update(value: number): void
		end(): void
	}
}

declare module 'sanitize-html' {
	function sanitizeHtml(html: string, options?: {
		allowedTags?: string[] | false
		allowedAttributes?: Record<string, (string | { name: string, values: string[], multiple?: boolean })[]> | false
	}): string
	export = sanitizeHtml
}

// Fresh source checkouts have the template before installation creates conf/setup.json.
declare module '*/conf/setup.json' {
	const setup: typeof import('../defaults/setup.json')
	export = setup
}
