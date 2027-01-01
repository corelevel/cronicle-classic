#!/usr/bin/env node

// URL Plugin for Cronicle
// Invoked via the 'HTTP Client' Plugin
// Copyright (c) 2017 - 2026 Joseph Huckaby
// Released under the MIT License

// Job Params: 
//		method, url, headers, data, timeout, follow, ssl_cert_bypass, success_match, error_match

var fs = require('fs');
var os = require('os');
var cp = require('child_process');
var path = require('path');
var JSONStream = require('pixl-json-stream');
var Tools = require('pixl-tools');
var PixlRequest = require('pixl-request');

// setup stdin / stdout streams 
process.stdin.setEncoding('utf8');
process.stdout.setEncoding('utf8');

/**
 * @typedef {{
 *   method: string, url?: string, headers?: string, data?: string,
 *   timeout?: string | number, connect_timeout?: string | number, idle_timeout?: string | number,
 *   follow?: number | boolean, ssl_cert_bypass?: number | boolean,
 *   success_match?: string, error_match?: string
 * }} UrlParams
 */
/** @type {JSONStream<PluginJob<UrlParams>>} */
var stream = new JSONStream( process.stdin, process.stdout );
stream.on('json', function(job) {
	// got job from parent
	var params = job.params;
	var request = new PixlRequest();
	
	/** @param {string} text */
	var print = function(text) {
		fs.appendFileSync( job.log_file, text );
	};
	
	// timeouts
	request.setTimeout( parseInt(String(params.timeout || 0)) * 1000 );
	request.setIdleTimeout( parseInt(String(params.idle_timeout || params.timeout || 0)) * 1000 );
	request.setConnectTimeout( parseInt(String(params.connect_timeout || 10)) * 1000 );
	
	if (!params.url || !params.url.match(/^https?\:\/\/\S+$/i)) {
		stream.write({ complete: 1, code: 1, description: "Malformed URL: " + (params.url || '(n/a)') });
		return;
	}
	
	// allow URL to be substituted using [placeholders]
	/** @type {string} */
	const url = Tools.sub(params.url, job);
	params.url = url;
	
	print("Sending HTTP " + params.method + " to URL:\n" + params.url + "\n");
	
	// headers
	if (params.headers) {
		// allow headers to be substituted using [placeholders]
		/** @type {string} */
		const headers = Tools.sub( params.headers, job );
		params.headers = headers;
		
		print("\nRequest Headers:\n" + headers.trim() + "\n");
		headers.replace(/\r\n/g, "\n").trim().split(/\n/).forEach( function(pair) {
			if (pair.match(/^([^\:]+)\:\s*(.+)$/)) {
				request.setHeader( RegExp.$1, RegExp.$2 );
			}
		} );
	}
	
	// follow redirects
	if (params.follow) request.setFollow( 32 );
	
	/** @type {{method: string, rejectUnauthorized?: boolean, data?: Buffer}} */
	var opts = {
		method: params.method
	};
	
	// ssl cert bypass
	if (params.ssl_cert_bypass) {
		opts.rejectUnauthorized = false;
	}
	
	// post data
	if (opts.method == 'POST') {
		// SPECIAL CASE: create json-string-escaped version of chain_description, for GH Issue #942
		if (job.chain_description) job.escape_chain_description = JSON.stringify(job.chain_description).replace(/^\"/, '').replace(/\"$/, '');
		
		// allow POST data to be substituted using [placeholders]
		/** @type {string} */
		const body = Tools.sub( params.data, job );
		params.data = body;
		
		print("\nPOST Data:\n" + body.trim() + "\n");
		opts.data = Buffer.from(body);
	}
	
	// matching
	var success_match = new RegExp( params.success_match || '.*' );
	var error_match = new RegExp( params.error_match || '(?!)' );
	
	// send request
	request.request( url, opts, function(...[err, resp, data, perf]) {
		const text = data ? data.toString() : '';
		/** @type {{
		 *   complete: 1, code: number | string, description: string | Error,
		 *   table?: {title: string, header: string[], rows: string[][]},
		 *   chain_data?: {headers: import('node:http').IncomingHttpHeaders, json?: unknown},
		 *   html?: {title: string, content: string}, perf?: ReturnType<import('pixl-perf')['metrics']>
		 * }} */
		const update = { complete: 1, code: 0, description: '' };
		if (err) {
			update.code = err.code || 1;
			update.description = err.message || err;
		}
		else {
			const status = "HTTP " + resp.statusCode + " " + resp.statusMessage;
			if (resp.statusCode < 200 || resp.statusCode >= 400) {
				update.code = resp.statusCode;
				update.description = status;
			}
			else if (text.match(error_match)) {
				update.code = 1;
				update.description = status + ": Response contains error match: " + params.error_match;
			}
			else if (!text.match(success_match)) {
				update.code = 1;
				update.description = status + ": Response missing success match: " + params.success_match;
			}
			else update.description = "Success (" + status + ")";
		}

		print( "\n" + update.description + "\n" );
		
		// add raw response headers into table
		if (resp && resp.rawHeaders) {
			var rows = [];
			print("\nResponse Headers:\n");
			
			for (var idx = 0, len = resp.rawHeaders.length; idx < len; idx += 2) {
				rows.push([ resp.rawHeaders[idx], resp.rawHeaders[idx + 1] ]);
				print( resp.rawHeaders[idx] + ": " + resp.rawHeaders[idx + 1] + "\n" );
			}
			
			update.table = {
				title: "HTTP Response Headers",
				header: ["Header Name", "Header Value"],
				rows: rows.sort( function(a, b) {
					return a[0].localeCompare(b[0]);
				} )
			};
			
			// add response headers to chain_data if applicable
			if (job.chain) {
				update.chain_data = {
					headers: resp.headers
				};
			}
		}
		
		// add raw response content, if text (and not too long)
		if (text && resp && resp.headers['content-type'] && resp.headers['content-type'].match(/(text|javascript|json|css|html)/i)) {
			print("\nRaw Response Content:\n" + text.trim() + "\n");
			
			if (text.length < 32768) {
				update.html = {
					title: "Raw Response Content",
					content: "<pre>" + text.replace(/</g, '&lt;').trim() + "</pre>"
				};
			}
			
			// if response was JSON and chain mode is enabled, chain parsed data
			if (job.chain && (text.length < 1024 * 1024) && resp.headers['content-type'].match(/(application|text)\/json/i)) {
				var json = null;
				try { json = JSON.parse(text); }
				catch (e) {
					print("\nWARNING: Failed to parse JSON response: " + e + " (could not include JSON in chain_data)\n");
				}
				if (json && update.chain_data) update.chain_data.json = json;
			}
		}
		
		if (perf) {
			// passthru perf to cronicle
			update.perf = perf.metrics();
			print("\nPerformance Metrics: " + perf.summarize() + "\n");
		}
		
		stream.write(update);
	} );
});
