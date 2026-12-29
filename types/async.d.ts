import 'async'

declare module 'async' {
	// In v2 the wrapper defers a synchronous callback and forwards its arguments.
	export function ensureAsync<Args extends unknown[]>(fn: (...args: Args) => void): (...args: Args) => void
}
