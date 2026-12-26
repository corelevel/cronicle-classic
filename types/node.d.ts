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
