declare module 'pixl-tools' {
	type DateInput = number | string | Date
	interface CalendarTime { year: number, mon: number, mday: number, hour: number, min: number, sec: number }
	interface DateArgs extends CalendarTime {
		epoch: number, wday: number, msec: number, offset: number, hour12: number,
		yyyy: string, yy: string, mm: string, dd: string, hh: string, mi: string, ss: string,
		ampm: string, AMPM: string, yyyy_mm_dd: string, hh_mi_ss: string, tz: string,
		mmm: string, mmmm: string, ddd: string, dddd: string
	}
	export function timeNow(floor?: boolean): number
	export function getDateArgs(time?: DateInput): DateArgs
	export function getTimeFromArgs(time: CalendarTime): number
	export function normalizeTime(time: DateInput, parts: Partial<CalendarTime>): number
	export function formatDate(time: DateInput, template: string): string
	export function shortFloat(value: number | string, places?: number): number
	export function zeroPad(value: string | number, length: number): string
	export function commify(value: number | string): string
	export function pluralize(word: string, count: number): string
	export function getTextFromBytes(bytes: number, precision?: number, unit?: number): string
	export function getTextFromSeconds(seconds: number, abbreviate?: boolean, omitSecondary?: boolean): string
	export function getErrorDescription(error: NodeJS.ErrnoException): string
	export function sub(text: string | undefined, values: object): string
	export function escapeRegExp(text: string): string
	export function setPath(target: object, path: string, value: unknown): boolean
	export function composeQueryString(values: object): string
	export function generateUniqueID(length?: number): string
	export function digestHex(input: string | Buffer, algorithm?: string, length?: number): string
	export function numKeys(input: object): number
	export function hashValuesToArray<T>(input: Record<string, T>): T[]
	export function isaHash(input: unknown): boolean
	export function isaArray(input: unknown): boolean
	export function copyHash<T extends object>(hash: T, deep?: boolean): T
	export function copyHashRemoveKeys<T extends object, K extends string>(hash: T, remove: Record<K, 1 | true>): Omit<T, K>
	export function mergeHashes<A extends object, B extends object>(a: A, b: B): { [K in keyof A as K extends keyof B ? never : K]: A[K] } & B
	export function mergeHashInto(target: object, source: object): void
	export function findObject<T>(items: readonly T[], criteria: object): T | null
	export function findObjects<T>(items: readonly T[], criteria: object): T[]
	export function findObjectsIdx<T>(items: readonly T[], criteria: object, limit?: number): number[]
	export function randArray<T>(items: readonly T[]): T | undefined
	export function getpwnam(user: string | number, cache?: boolean): {
		username: string, uid: number, gid: number, dir: string, shell: string
	} | null
	export function getgrnam(group: string | number, cache?: boolean): { name: string, gid: number } | null

	type GlobCallback = (error: NodeJS.ErrnoException | null, files?: string[]) => void
	export function glob(pattern: string, options: object, callback: GlobCallback): void
	export function glob(pattern: string, callback: GlobCallback): void
	export namespace glob { function sync(pattern: string, options?: object): string[] }
	export namespace mkdirp {
		function sync(path: string, options?: number | { mode?: number }): string | undefined
	}
}
