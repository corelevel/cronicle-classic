type ClientListName = 'schedule' | 'categories' | 'plugins' | 'server_groups'
type CronicleRuntime = CronicleServices & EngineOperations & import('pixl-server/component')

interface EngineOperations {
	abortAllLocalJobs: () => void
	abortJob: (stub: JobAbort) => boolean
	abortLocalJob: (stub: JobAbort) => void
	abortLocalPendingJob: (stub: JobAbort) => void
	addServer: (server: ClusterMember, args?: ActivityContext) => void
	afterUserChange: (action: string, args: { user: ApiPrincipal; }) => void
	afterUserLogin: (args: { user: ApiPrincipal; }) => void
	archiveLogs: () => void
	authSocketEmit: (key: string, data: Record<string, unknown>, server_groups?: ClusterGroup[]) => void
	beforeUserLogin: (args: { user: ApiPrincipal; resp?: ClientBootstrap; }, callback: import('async').ErrorCallback) => void
	calcBroadcastIP: () => string | undefined
	chainReaction: (old_job: { id: string; event: string; event_title: string; chain_disabled?: boolean; notify_fail?: string; chain_data?: object; code?: number | string; description?: string; chain_params?: object; }, chain_event_id: string) => void
	checkAllEventQueues: (callback?: () => void) => void
	checkEventQueues: (event_ids: string | string[], callback?: () => void) => void
	checkEventTimingMoment: (timing: ScheduledEvent['timing'] | false | null, margs: import('moment').Moment) => boolean
	checkMasterEligibility: (callback?: () => void) => void
	checkServerClock: (slave: ClusterPeer) => void
	checkServerJobs: (slave: ClusterPeer) => void
	chooseServer: (candidates: ClusterPeer[], event: { id: string; algo?: string; }) => ClusterPeer
	connectToSlave: (slave: ClusterPeer) => void
	corsPreflight: (args: { request: import('node:http').IncomingMessage; }, callback: (status: string, headers: import('node:http').OutgoingHttpHeaders, body: null) => void) => void
	deleteEventQueues: (event_ids: string | string[], callback?: () => void) => void
	deleteExpiredJobData: (key: string, data: unknown, callback: () => void) => void
	discoveryBroadcast: (type: 'heartbeat', message: { hostname: string; ip: string; action?: string; }, callback?: () => void) => void
	discoveryReceive: (msg: Buffer, rinfo: import('node:dgram').RemoteInfo) => void
	discoveryTick: () => void
	doError: (code: string, msg: string, callback: ApiFailure) => false
	emergencyShutdown: (err: unknown) => void
	enqueueExternal: (task: QueueTask, callback?: () => void) => void
	enqueueInternal: (task: QueueTask) => void
	fetchStoreJobLog: (job: JobLogFile & { hostname: string; }) => void
	filterActiveJobsForUser: <T extends ScopedRecord>(args: GroupScope, user: ApiPrincipal, jobs: Record<string, T>) => Record<string, Omit<T, "api_key"> & ScopedRecord>
	filterScheduleForUser: <T extends ScopedRecord>(args: GroupScope, user: ApiPrincipal, schedule?: T[] | null) => Omit<T, "api_key">[]
	findJob: (stub: string | { id: string; }) => LocalLaunch | false
	finishJob: (job: LocalLaunch) => void
	finishLocalJob: (job: FinishingJob) => void
	forceNoCacheResponse: (args: { response: import('node:http').ServerResponse; }) => void
	getAllActiveJobs: (inc_pending?: boolean) => Record<string, LocalLaunch>
	getAllServers: () => Record<string, ClusterMember & { master: number; uptime: number; data: {cpu?: number, mem?: number}; disabled: number | boolean; }>
	getClientInfo: (args: { request: { headers: import('node:http').IncomingHttpHeaders; }; ips?: string[]; user?: ApiPrincipal; admin_user?: { username: string; }; }, params?: object) => { ips?: string[]; headers?: import('node:http').IncomingHttpHeaders; username?: string; api_key_id?: string; api_title?: string; }
	getSafeRequestHeaders: (args: { request: { headers: import('node:http').IncomingHttpHeaders; }; }) => Omit<import("node:http").IncomingHttpHeaders, "authorization" | "cookie" | "proxy-authorization" | "x-api-key" | "x-session-id">
	getServerBaseAPIURL: (hostname: string, ip?: string) => string
	getUniqueID: (prefix: string) => string
	getWorkerServerBaseAPIURL: (hostname: string, ip?: string) => string
	goMaster: () => void
	goSlave: () => void
	handleChildResponse: (job: LocalLaunch, worker: { child_exited?: boolean; }, data: PluginUpdate) => void
	handleNewSocket: (socket: ClusterSocket) => void
	hasCategoryPrivilege: (user: ApiPrincipal, cat_id: string) => boolean
	hasGroupPrivilege: (args: GroupScope, user: ApiPrincipal, grp_id: string) => boolean
	hasPrivilege: (user: ApiPrincipal, priv_id: string) => boolean
	insertNewEvent: (event: { id: string; }, callback: (error?: Error | null) => void) => void
	isChainRestricted: (user: ApiPrincipal) => boolean
	isProcessRunning: (pid: number) => boolean
	launchJob: (event: DispatchEvent, callback: LaunchReply) => void
	launchLocalJob: (job: LocalLaunch) => void
	launchOrQueueJob: (event: DispatchEvent, callback: LaunchReply) => void
	loadSession: (args: { cookies: Record<string, string>; request: { headers: import('node:http').IncomingHttpHeaders; }; params: { api_key?: string; session_id?: string; }; query: { api_key?: string; session_id?: string; }; }, callback: SessionCallback) => void
	logActivity: (action: string, orig_data: Record<string, unknown>, args?: ActivityContext) => void
	logError: (code: string | number, msg: string, data?: unknown) => void
	logTransaction: (code: string | number, msg: string, data?: unknown) => void
	masterConflict: (slave: ClusterMember) => void
	masterFailover: () => void
	masterSocketEmit: (event: string, data: object) => void
	monitorAllActiveJobs: () => void
	monitorExternalQueue: () => void
	monitorInternalQueue: () => void
	monitorServerResources: (callback?: (() => void) | null) => void
	prepareChainData: (user: ApiPrincipal, existing: ChainFields, updates: ChainFields & { update_event?: ChainFields; }, callback: ApiFailure) => boolean
	protectJobChains: (job: ChainFields & { id?: string; title?: string; update_event?: ChainFields & { id?: string; }; }) => void
	pruneUsedMasterTokens: () => void
	reconnectToSlave: (slave: ClusterPeer) => void
	recoverJobLogs: () => void
	removeServer: (server: ClusterMember, args?: ActivityContext) => void
	requireAdmin: (session: ApiSession, user: ApiPrincipal, callback: ApiFailure) => boolean
	requireCategoryPrivilege: (user: ApiPrincipal, cat_id: string, callback: ApiFailure) => boolean
	requireGroupPrivilege: (args: GroupScope, user: ApiPrincipal, grp_id: string, callback: ApiFailure) => boolean
	requireMaster: (args: { request: { url?: string; }; }, callback: ApiFailure) => boolean
	requireParams: (params: object, rules: Record<string, RegExp>, callback: ApiFailure) => boolean
	requirePrivilege: (user: ApiPrincipal, priv_id: string, callback: ApiFailure) => boolean
	requireValidEventData: (event: { title?: string; notes?: string; params?: unknown; timezone?: string; timing?: unknown; cwd?: unknown; uid?: unknown; gid?: unknown; env?: unknown; }, callback: ApiFailure) => boolean
	requireValidEventParams: (params: object, plugin: { params?: { id: string; }[]; }, callback: ApiFailure) => boolean
	requireValidJobUpdates: (updates: object, callback: ApiFailure) => updates is {chain_disabled?: never}
	requireValidPluginCommand: (command: string, callback: ApiReply) => boolean
	requireValidPluginParams: (params: unknown, callback: ApiReply) => boolean
	requireValidUser: (session: ApiSession | null, user: ApiPrincipal | null, callback: ApiFailure) => boolean
	restartLocalServer: (args: { reason?: string; }) => void
	rewindJob: (job: { event: string; now: number; catch_up?: number | boolean; multiplex?: number | boolean; }) => void
	runJobAgain: (old_job: LocalLaunch) => void
	runMaintenance: (callback?: () => void) => void
	schedulerMinuteTick: (dargs?: ReturnType<typeof Tools.getDateArgs> | null, catch_up_only?: boolean) => void
	sendEventErrorEmail: (event: { id: string; notify_fail?: string; description?: string; notes?: string; }, overrides?: { description?: string; }) => void
	sendMasterPings: () => void
	setupCluster: () => void
	setupDiscovery: (callback?: () => void) => void
	setupQueue: () => void
	setupScheduler: () => void
	shutdownCluster: () => void
	shutdownDiscovery: () => void
	shutdownLocalServer: (args: { reason?: string; }) => void
	shutdownQueue: () => void
	shutdownScheduler: (callback?: () => void) => void
	slaveBroadcastAll: (key: string, data?: object) => void
	slaveFailover: () => void
	slaveNotifyGroupChange: () => void
	startSocketListener: () => void
	stripLegacyAPIKey: <T extends object>(item: T) => Omit<T, "api_key">
	tick: () => void
	updateClientData: (name: ClientListName) => void
	updateJob: (stub: JobUpdate) => boolean
	updateLocalJob: (stub: JobUpdate) => boolean
	uploadJobLog: (job: JobLogFile, callback?: (err?: Error) => void) => void
	validateOptionalParams: (params: object, rules: Record<string, [string | RegExp, RegExp]>, callback: ApiFailure) => boolean
	watchJobLog: (args: Parameters<ClusterSocketEvents['watch_job_log']>[0], socket: LogSocket) => void
}

type ServerSettings = Omit<typeof import('../sample_conf/config.json'), 'job_env' | 'web_hook_text_templates'> & {
	job_env: NodeJS.ProcessEnv
	web_hook_text_templates: Record<string, string>
	allow_event_updates_from_jobs?: boolean
	broadcast_ip?: string
	custom_live_log_socket_url?: string
	gzip_opts?: import('node:zlib').ZlibOptions
	job_startup_grace?: number
	mail_options?: Record<string, unknown>
	master?: boolean
	max_clock_drift?: number
	monitor_res_freq?: number
	ps_monitor_cmd?: string
	remote_server_port?: number
	sanitize_html_config?: import('sanitize-html').IOptions
	socket_io_transports?: string[]
	uid?: string | number
	web_hook_config_keys?: string[]
	web_hook_custom_data?: Record<string, unknown>
	web_hook_custom_opts?: Record<string, unknown>
}

type QueueTask = (LocalLaunch & {action: 'launchLocalJob'}) | {action: 'masterSocketEmit', key: string, data: object, when?: number}

interface CronicleServices {
	activeJobs: Record<string, FinishingJob>
	deadJobs: Record<string, LocalLaunch>
	eventQueue: Record<string, number>
	kids: Record<string, {pid?: number, child?: import('node:child_process').ChildProcess, log_fd?: number | null,
		child_exited?: boolean, kill_timer?: NodeJS.Timeout, complete_timer?: NodeJS.Timeout}>
	state: {
		enabled: boolean | number
		stats: Record<string, number>
		cursors: Record<string, number>
		flagged_jobs?: Record<string, {cpu?: number, mem?: number}>
		chainDisabledJobs?: Record<string, boolean>
		jobCodes?: Record<string, string | number | undefined>
		robins?: Record<string, number>
	}
	multi: {
		master: boolean, slave: boolean, cluster: boolean, eligible: boolean, masterHostname: string,
		masterIP?: string, lastPingSent: number, lastPingReceived: number, data: {cpu?: number, mem?: number}
	}
	slaves: Record<string, ClusterPeer>
	sockets: Record<string, BroadcastSocket>
	usedMasterTokens: Record<string, number>
	internalQueue: Record<string, QueueTask> | null
	serverGroups: ClusterGroup[]
	nearbyServers: Record<string, ClusterMember & {now: number}>
	schedulerGraceTimer?: NodeJS.Timeout
	gcTimer?: NodeJS.Timeout
	schedulerTicking: boolean
	lastTick: number
	lastMSR: number
	becameMaster: boolean
	recoveredJobLogs: boolean
	io: import('socket.io').Server
	discoveryListener: import('node:dgram').Socket | null
	broadcastIP?: string
	lastDiscoveryBroadcast: number
	numSocketClients: number
	_uniqueIDCounter: number
	tz: string
	defaultWebHookTextTemplates: Record<string, string>
	jobUpdateKeys: string[]
	config: {get(key: 'email_on_manual_abort'): boolean | undefined}
	debugLevel(level: number): boolean
	server: import('pixl-server') & {
		Storage: import('pixl-server-storage')
		WebServer: import('pixl-server-web')
		API: import('pixl-server-api')
		User: import('pixl-server-user')
	}
	storage: import('pixl-server-storage')
	web: import('pixl-server-web')
	api: import('pixl-server-api')
	usermgr: import('pixl-server-user')
	request: import('pixl-request')
}
