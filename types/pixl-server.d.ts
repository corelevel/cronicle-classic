declare module 'pixl-acl' {
	class ACL {
		constructor(ranges?: string | string[])
		checkAll(ips: string[]): boolean
	}
	export = ACL
}

declare module 'pixl-server/component' {
	import { EventEmitter } from 'node:events'
	class Component extends EventEmitter {
		__name: string
		logger: import('pixl-logger')
		startup(callback: (error?: Error) => void): void
		shutdown(callback: (error?: Error) => void): void
		logDebug(level: number, message: string, data?: unknown): void
		logError(code: string | number, message: string, data?: unknown): void
		logTransaction(code: string | number, message: string, data?: unknown): void
	}
	export = Component
}

declare module 'pixl-server-api' {
	import Component = require('pixl-server/component')
	class Api extends Component {
		__name: 'API'
		config: {get(key: 'base_uri'): string}
		addNamespace(name: string, prefix: string, target: object): void
	}
	export = Api
}

declare module 'pixl-server-user' {
	import Component = require('pixl-server/component')
	type ErrorResponse = (response: {code: string, description: string}) => void
	class User extends Component {
		config: { get<K extends keyof ServerSettings['User']>(key: K): ServerSettings['User'][K]; get(key: 'external_user_api'): string | undefined }
		normalizeUsername(username: string): string
		usernameMatch: RegExp
		registerHook(name: 'after_create' | 'after_update' | 'after_delete' | 'after_login', handler: (args: {user: ApiPrincipal}) => void): void
		registerHook(name: 'before_login' | 'before_resume_session', handler: (args: {user: ApiPrincipal, resp?: ClientBootstrap}, callback: import('async').ErrorCallback) => void): void
		__name: 'User'
		requireParams(params: object, rules: Record<string, RegExp>, callback: ErrorResponse): boolean
		doError(code: string, description: string, callback: ErrorResponse): false
	}
	export = User
}

declare module 'pixl-server-web' {
	import Component = require('pixl-server/component')
	class WebServer extends Component {
		config: {get(key: 'https' | 'https_force'): boolean; get(key: 'http_port' | 'https_port'): number}
		http: import('node:http').Server
		https?: import('node:https').Server
		addURIFilter(pattern: RegExp, name: string, filter: (args: GroupScope, callback: (handled: boolean) => void) => void): void
		addMethodHandler(method: string, name: string, handler: EngineOperations['corsPreflight']): void
		defaultACL: import('pixl-acl')
		getSelfURL(request: import('node:http').IncomingMessage, uri?: string): string | null
	}
	export = WebServer
}

declare module 'pixl-server' {
	import { EventEmitter } from 'node:events'
	import Component = require('pixl-server/component')
	interface ServerOptions {
		__name: string
		__version: string
		config?: Record<string, unknown>
		configFile?: string
		components: (new () => Component)[]
		applyConfigOverrides?(this: Server): void
	}
	class Server extends EventEmitter {
		constructor(options: ServerOptions)
		hostname: string
		ip: string
		started: number
		debug: boolean
		shut: boolean
		tickTimer?: NodeJS.Timeout
		components: Component[]
		__name: string
		__version: string
		config: {
			get<K extends keyof ServerSettings>(key: K): ServerSettings[K]
			get(): ServerSettings
			get(key: string): unknown
			get(key: 'remote_server_auth_window'): number | undefined
			set(key: string, value: unknown): void
			delete(key: string): void
			getPath(path: string): unknown
			setPath(path: string, value: unknown): void
		}
		logDebug(level: number, message: string, data?: unknown): void
		logError(code: string | number, message: string, data?: unknown): void
		applyConfigOverrides(): void
		startup(callback: () => void): void
		shutdown(callback?: () => void): void
	}
	export = Server
}
