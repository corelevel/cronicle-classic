declare module 'pixl-class' {
	type Constructor = new (...args: never[]) => object
	type Instance<C> = C extends Constructor ? InstanceType<C> : object
	type Combine<T> = (T extends unknown ? (part: T) => void : never) extends (part: infer I) => void ? I : never
	type Mixed<M> = M extends {__mixins: readonly (infer C)[]} ? Combine<Instance<C>> : object
	type Parent<M> = M extends {__parent: infer C} ? Instance<C> : object

	export function create<M extends object>(members: M):
		new () => Omit<M, '__mixins' | '__parent'> & Mixed<M> & Parent<M> & import('node:events').EventEmitter
}
