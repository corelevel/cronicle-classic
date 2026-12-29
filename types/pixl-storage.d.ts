declare module 'pixl-server-storage' {
	import Component = require('pixl-server/component')
	type Done = (error?: NodeJS.ErrnoException | null) => void
	type Result<T> = (...args: [error: NodeJS.ErrnoException, value?: null] | [error: null, value: T]) => void
	type Read<T> = (...args: [error: NodeJS.ErrnoException] | [error: null, value: T, info?: unknown]) => void
	type Header = { type: 'list', first_page: number, last_page: number, length: number, page_size: number }
	type CompletedJob = {id: string, time_start: number, elapsed: number, log_expire_days?: number}
	type Attribution = {username?: string, created?: number, api_key?: string, api_key_id?: string, api_title?: string}
	type ListRead<T = unknown> = (...args: [error: NodeJS.ErrnoException, items?: null, header?: Header | null] | [error: null, items: T[], header: Header]) => void
	interface AdminLists {
		'global/categories': Attribution & {id: string, title: string, enabled: number | boolean}
		'global/plugins': Attribution & {id: string, title: string, enabled: number | boolean, command: string} & LaunchPlugin
		'global/server_groups': ClusterGroup
		'global/servers': ClusterMember
		'global/api_keys': Attribution & Extract<ApiPrincipal, {key: string}>
		'global/schedule': Attribution & ScheduledEvent & {category: string, target: string, params: Record<string, unknown>, chain_disabled?: boolean, detached?: number, plugin: string, chain?: string}
	}
	type ListKey = 'global/users' | 'global/plugins' | 'global/categories' | 'global/server_groups' | 'global/schedule' | 'global/servers' | 'global/api_keys'
	class Storage extends Component {
		config: {set(key: string, value: unknown): void}
		prepConfig(): void
		head(key: string, callback: Result<{len: number, mod: number}>): void
		enqueue(task: (item: object, callback: Done) => void): void
		listShift(key: string, callback: Result<DispatchEvent>): void
		listSplice(key: string, offset: number, length: number, replacements: null, callback: Result<unknown[]>): void
		listFindReplace(key: string, criteria: object, item: object, callback: Done): void
		get(key: `sessions/${string}`, callback: Read<{username: string}>): void
		__name: 'Storage'
		get(key: `users/${string}`, callback: Read<Extract<ApiPrincipal, {username: string}> & {created: number, password: string}>): void
		get(key: `jobs/${string}`, callback: Read<FinishingJob>): void
		get(key: 'global/state', callback: Read<CronicleServices['state']>): void
		get(key: ListKey, callback: Read<Header>): void
		get(key: string, callback: Read<unknown>): void
		put(key: string, value: unknown, callback: Done): void
		delete(key: string, callback: Done): void
		queue: { length(): number }
		enqueue<const T extends object>(task: T & { action: 'custom', handler: (task: NoInfer<T>, done: Done) => void }): void
		waitForQueueDrain(callback: () => void): void
		getStream(key: string, callback: Read<import('node:stream').Readable>): void
		putStream(key: string, stream: import('node:stream').Readable, callback: Done): void
		isBinaryKey(key: string): boolean
		listCreate(key: string, options: {page_size?: number} | null, callback: Result<Header>): void
		listDelete(key: string, entire: boolean | null, callback: Done): void
		listPush(key: string, item: object, callback: Done): void
		listPush(key: string, items: unknown[], options: {page_size: number}, callback: Done): void
		listPop(key: string, callback: Result<unknown>): void
		listGet<K extends keyof AdminLists>(key: K, start: number, length: number, callback: ListRead<AdminLists[K]>): void
		listFind<K extends keyof AdminLists>(key: K, criteria: object, callback: (...args: [NodeJS.ErrnoException, null] | [null, AdminLists[K] | null, number?]) => void): void
		listFindUpdate<K extends keyof AdminLists>(key: K, criteria: object, updates: object, callback: (...args: [Error, (AdminLists[K] | null)?] | [null, AdminLists[K]]) => void): void
		listFindDelete<K extends keyof AdminLists>(key: K, criteria: object, callback: Result<AdminLists[K]>): void
		listUnshift(key: string, value: object, callback: Done): void
		lock(key: string, wait: boolean, callback: () => void): void
		unlock(key: string): void
		expire(key: string, epoch: number): void
		listGet(key: `global/event_queue/${string}`, start: number, length: number, callback: ListRead<DispatchEvent>): void
		listGet(key: 'logs/activity', start: number, length: number, callback: ListRead<object>): void
		listGet(key: 'logs/completed' | `logs/events/${string}`, start: number, length: number, callback: ListRead<{id: string, category: string}>): void
		listGet(key: string, start: number, length: number, callback: ListRead): void
		listGetInfo(key: string, callback: Result<Header>): void
		_listLoadPage(key: string, index: number, create: boolean, callback: Result<{items: unknown[]}>): void
		listEach(key: 'global/users', iterator: (item: {username: string}, index: number, callback: Done) => void, callback: Done): void
		listEach(key: 'global/schedule', iterator: (item: {id: string}, index: number, callback: Done) => void, callback: Done): void
		listEach(key: 'logs/completed', iterator: (item: CompletedJob, index: number, callback: Done) => void, callback: Done): void
		runMaintenance(date: string | Date | undefined, callback: Done): void
		addRecordType(type: string, handlers: {delete(key: string, value: unknown, callback: Done): void}): void
	}
	export = Storage
}

declare module 'pixl-server-storage/standalone' {
	import Storage = require('pixl-server-storage')
	class StandaloneStorage extends Storage {
		constructor(config: Record<string, unknown>, callback?: (error?: NodeJS.ErrnoException | null) => void)
	}
	export = StandaloneStorage
}
