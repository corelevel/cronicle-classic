/// <reference path="./jstimezonedetect.d.ts" />
/// <reference types="jquery" />
// Runtime globals loaded by index-dev.html before the application scripts.
interface BrowserRoute {
	sub?: string
	id?: string
	username?: string
	offset?: number | string
	limit?: number | string
}
interface BrowserNamedRecord { id: string, title: string }
interface BrowserCategory extends BrowserNamedRecord {
	enabled: number | boolean
	description?: string
	color?: string
	max_children: number
}
interface BrowserGroup extends BrowserNamedRecord {
	regexp: string
	master: number | boolean
}
interface BrowserPlugin extends BrowserNamedRecord {
	enabled: number | boolean
	created: number
	modified: number
}
interface BrowserServer {
	hostname: string
	ip?: string
	master?: boolean | number
	nearby?: boolean | number
	disabled?: boolean | number
	uptime: number
	data?: {cpu?: number, mem?: number}
}
type ActivityEntry = {epoch?: number, ip?: string} & (
	{action: `cat_${'create'|'update'|'delete'}`, cat: BrowserNamedRecord} |
	{action: `group_${'create'|'update'|'delete'}`, group: BrowserNamedRecord} |
	{action: `plugin_${'create'|'update'|'delete'}`, plugin: BrowserNamedRecord} |
	{action: `apikey_${'create'|'update'|'delete'}`, api_key: BrowserApiKey} |
	{action: `event_${'create'|'update'|'delete'}`, event: BrowserNamedRecord & {timing?: BrowserTiming, timezone?: string}} |
	{action: `user_${'login'|'create'|'update'|'delete'}`, user: BrowserUser} |
	{action: 'add_server'|'remove_server'|'master_server'|`server_${'add'|'remove'|'master'|'restart'|'shutdown'|'disable'|'enable'}`, hostname: string, manual?: boolean} |
	{action: 'job_run'|'job_complete'|'job_delete', id: string, event: string, hostname?: string, code?: number | string, description?: string} |
	{action: 'state_update', enabled: number | boolean} |
	{action: 'error'|'warning', description: string} |
	{action: 'unknown'}
)
type BrowserTiming = Partial<Record<'years'|'months'|'days'|'weekdays'|'hours'|'minutes', number[]>>
interface BrowserApiKey extends BrowserNamedRecord {
	key: string
	active: number | boolean
	created: number
	username: string
}
interface BrowserUser {
	active: number | boolean
	created: number
	username: string
	full_name: string
	email: string
	privileges: Record<string, number | boolean>
}
interface BrowserAttribution {username?: string, key?: string, api_key?: string, id?: string, api_title?: string, title?: string}
interface BrowserSession {
	user: BrowserUser
	username: string
	session_id: string
}
interface HistoryDataset {
	label: string
	backgroundColor: string
	borderColor: string
	fill: boolean
	data: {x: number, y: number}[]
}
interface JobResourceStats {
	count?: number
	current?: number
	total?: number
	max?: number
	min?: number
}
interface LiveJobProgress {
	time_start: number
	progress?: number
	complete?: boolean | number
	pending?: boolean | number
	when?: number
	pid?: number
	cpu?: JobResourceStats
	mem?: JobResourceStats
}
interface ArchivedJob extends LiveJobProgress {
	id: string
	event: string
	event_title: string
	category: string
	category_title?: string
	plugin: string
	plugin_title?: string
	hostname: string
	time_end: number
	now: number
	elapsed: number
	label?: string
	description?: string
	abort_reason?: string
	unknown?: boolean | number
	code: number | string
	log_file_size?: number
	source?: string
	source_job?: string
	nice_target?: string
	detached_pid?: number
	perf?: string | Record<string, number> | {perf: Record<string, number>, scale?: number}
	table?: {title?: string, caption?: string, header?: string[], filters?: string[], rows: unknown[][]}
	html?: {title?: string, content: string, caption?: string}
}
interface HistoryJob {
	id: string
	event: string
	action: string
	event_title?: string
	category: string
	category_title?: string
	plugin: string
	plugin_title?: string
	hostname: string
	code: number | string
	time_start: number
	elapsed: number
	log_file_size?: number
	cpu?: {total?: number, count?: number, max?: number}
	mem?: {total?: number, count?: number, max?: number}
}
interface HistoryResponse { rows: HistoryJob[], list: {length: number} }
interface BrowserApiPayloads {
	'user/login': BrowserSession
	'user/resume_session': Partial<BrowserSession>
	'/api/user/external_login': Partial<BrowserSession> & {location?: string, description?: string}
	'user/admin_get_user': {user: BrowserUser}
	'user/update': {user: BrowserUser}
	'app/check_user_exists': {user_exists: boolean}
	'app/get_log_watch_auth': {token: string}
	'app/get_job_details': {token: string, job: ArchivedJob}
	'app/run_event': {ids: string[]}
	'app/update_jobs': {count: number}
	'app/abort_jobs': {count: number}
	'app/get_event_history': HistoryResponse
	'app/get_history': HistoryResponse
	'app/create_event': {id: string}
	'app/create_category': {id: string}
	'app/create_plugin': {id: string}
	'app/create_api_key': {id: string}
}
type BrowserApiSuccess<Path extends string> = {code: 0} &
	(Path extends keyof BrowserApiPayloads ? BrowserApiPayloads[Path] : {})
interface PixlApp {
	categories?: BrowserCategory[]
	plugins?: BrowserPlugin[]
	server_groups?: BrowserGroup[]
	confirm(title: string, html: string, button: string, callback: (confirmed: boolean) => void): void
	api: {
		post<Path extends string>(path: Path, params: object | null,
			success?: (response: BrowserApiSuccess<Path>) => void,
			error?: (response: {code: string | number, description: string}) => void): void
	}
	extend(properties: ThisType<PixlApp>): void
	hasPrivilege(id: string): boolean
	[key: string]: any
}
declare var app: PixlApp
declare var config: Record<string, any>
declare var Page: Record<string, any>
declare var Class: typeof import('pixl-class')
declare var Nav: Record<string, any>
declare var Dialog: Record<string, any>
declare var Debug: Record<string, any>
declare var PageManager: new (...args: any[]) => any
declare var Chart: any
declare var io: typeof import('socket.io-client').io
declare var jstz: typeof import('jstimezonedetect')
declare function zxcvbn(password: string): { score: number }
interface Window {
	zxcvbn?: typeof zxcvbn
}
interface Document {
	selection?: { createRange(): any }
}

// Pixl table renderers read optional metadata from the row and header arrays.
type TableRow = any[] & { className?: string, insertAbove?: string }
type TableColumns = string[] & { headerRight?: string }
declare const _months: string[], _days: string[], _day_names: string[], _hour_names: string[], _number_suffixes: string[]
declare function $P(...args: any[]): any
declare function always_array(...args: any[]): any[]
declare function b64_md5(...args: any[]): string
declare function commify(number?: any): string
declare function compose_query_string(queryObj?: any): string
declare function copy_object(...args: any[]): any
declare function deep_copy_object(...args: any[]): any
declare function encode_attrib_entities(...args: any[]): string
declare function encode_entities(...args: any[]): string
declare function escape_regexp(text?: any): string
declare function escape_text_field_value(text?: any): string
declare function find_in_array(...args: any[]): any
declare function find_object(...args: any[]): any
declare function find_objects(...args: any[]): any[]
declare function get_date_args(...args: any[]): any
declare function get_form_table_caption(...args: any[]): string
declare function get_form_table_row(...args: any[]): string
declare function get_form_table_spacer(...args: any[]): string
declare function get_inner_window_size(dom?: any): any
declare function get_scroll_xy(dom?: any): any
declare function get_text_from_bytes(bytes?: any, precision?: any): string
declare function get_text_from_seconds(sec?: any, abbrev?: any, no_secondary?: any): string
declare function get_text_from_seconds_round(sec?: any, abbrev?: any): string
declare function get_unique_id(len?: any, salt?: any): string
declare function hash_keys_to_array(...args: any[]): any[]
declare function hex_md5(...args: any[]): string
declare function hires_time_now(): number
declare function isa_array(...args: any[]): boolean
declare function isa_hash(...args: any[]): boolean
declare function load_script(url?: any): string
declare function merge_objects(...args: any[]): any
declare function normalize_time(...args: any[]): number
declare function num_keys(...args: any[]): number
declare function parse_query_string(url?: any): any
declare function pct(count?: any, max?: any, floor?: any): string
declare function pluralize(word?: any, num?: any): string
declare function render_menu_options(items?: any, sel_value?: any, auto_add?: any): string
declare function short_float(value?: any, places?: any): number
declare function time_now(...args: any[]): number
declare function trim(...args: any[]): string
declare function ucfirst(text?: any): string

// Cronicle form fields use single-value inputs and selects.
interface JQuery<TElement> {
	val(this: JQuery<HTMLElement>): string
}

type BrowserTextInput = HTMLTextAreaElement | {
	id: string
	scrollTop: number
	value: string
	createTextRange(): {collapse(start: boolean): void, moveEnd(unit: string, count: number): void, moveStart(unit: string, count: number): void, select(): void}
}
