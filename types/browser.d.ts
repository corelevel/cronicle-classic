/// <reference types="jquery" />
// Runtime globals loaded by index-dev.html before the application scripts.
interface PixlApp {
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
	zxcvbn: typeof zxcvbn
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
declare function get_nice_date(...args: any[]): string
declare function get_nice_date_time(...args: any[]): string
declare function get_nice_time(...args: any[]): string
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
