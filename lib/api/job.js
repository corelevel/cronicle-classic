// Cronicle API Layer - Jobs
// Copyright (c) 2015 Joseph Huckaby
// Released under the MIT License

var fs = require('fs');
var path = require('path');
var assert = require("assert");
var async = require('async');

var Class = require("pixl-class");
var Tools = require("pixl-tools");
var { formatLogStream } = require('../log-display');
var { createGunzip } = require('node:zlib');
var LogToken = require('../log-token');

module.exports = Class.create(/** @satisfies {ThisType<CronicleRuntime>} */ ({
	
	//
	// Jobs
	//
	
	/** @param {ApiArgs<object>} args @param {JobStreamReply} callback */
	api_get_job_log: function(args, callback) {
		// view job log (plain text or download)
		// client API, token auth or standard auth
		var self = this;
		var query = args.query;
		this.forceNoCacheResponse(args);
		
		if (!this.requireParams(query, {
			id: /^\w+$/
		}, callback)) return;
		
		var key = 'jobs/' + query.id + '/log.txt.gz';
		
		var finish = function() {
			self.storage.getStream( key, /** @type {StorageRead<import('node:stream').Readable>} */ function(...[err, stream]) {
				if (err || !stream) {
					return callback( "404 Not Found", {}, "(No log file found.)\n" );
				}
				
				/** @type {Record<string, string>} */
				var headers = {
					'Content-Type': "text/plain; charset=utf-8",
					'Content-Encoding': "gzip"
				};
				
				// optional download instead of view
				if (query.download) {
					headers['Content-disposition'] = "attachment; filename=Cronicle-Job-Log-" + query.id + '.txt';
				}
				
				if (!query.download && query.display === '1') {
					delete headers['Content-Encoding'];
					stream = stream.compose(createGunzip()).compose(source => formatLogStream(source, self.server.config.get('client'), query.timezone));
				}

				// pass stream to web server
				callback( "200 OK", headers, stream );
			} );
		}; // finish
		
		// allow token auth (client UI)
		if (query.t) {
			if (!LogToken.verify(this.server.config.get('secret_key'), query.t, 'download_job_log', query.id, this.server.hostname)) {
				return this.doError('auth', "Authentication failed.", callback);
			}
			return finish();
		}
		
		// standard auth flow (api key, etc.)
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireValidUser(session, user, callback)) return;
			
			args.user = user;
			args.session = session;
			
			// Standard authentication identifies the caller, but it does not grant
			// access to every Job artifact.  Load the authoritative Job record and
			// enforce the same placement checks used by status and details APIs.
			self.storage.get( `jobs/${query.id}`, /** @type {StorageRead<JobIdentity>} */ function(...[err, job]) {
				if (err) {
					return self.doError('job', "Failed to fetch job details: " + err, callback);
				}
				if (!self.requireCategoryPrivilege(user, job.category, callback)) return;
				if (!self.requireGroupPrivilege(args, user, job.target, callback)) return;
				return finish();
			} );
		} ); // session
	},
	
	/** @param {ApiArgs<object>} args @param {JobStreamReply} callback */
	api_get_live_job_log: function(args, callback) {
		// get live job job, as it is being written
		// client API, scoped download token auth
		var self = this;
		var query = args.query;
		this.forceNoCacheResponse(args);
		
		if (!this.requireParams(query, {
			id: /^\w+$/,
			t: /^[A-Za-z0-9_.-]+$/
		}, callback)) return;
		
		// auth token validation
		if (!LogToken.verify(this.server.config.get('secret_key'), query.t, 'download_live_job_log', query.id, this.server.hostname)) {
			return this.doError('auth', "Authentication failed.", callback);
		}
		
		var job = this.activeJobs[query.id];
		
		// see if log file exists on this server
		var log_file = this.server.config.get('log_dir') + '/jobs/' + query.id + (job?.detached ? '-detached' : '') + '.log';
		
		fs.stat( log_file, function(err, stats) {
			if (err) {
				return self.doError('job', "Failed to fetch job log: " + err, callback);
			}
			
			/** @type {Record<string, string>} */
			var headers = { 'Content-Type': "text/plain" };
			
			// optional download instead of view
			if (query.download) {
				headers['Content-disposition'] = "attachment; filename=Cronicle-Partial-Job-Log-" + query.id + '.txt';
			}
			
			// get readable stream to file
			var stream = fs.createReadStream( log_file );
			
			// stream to client as plain text
			if (!query.download && query.display === '1') {
				return callback("200 OK", headers, stream.compose(source => formatLogStream(source, self.server.config.get('client'), query.timezone)));
			}
			callback("200 OK", headers, stream);
		} );
	},
	
	/** @param {ApiArgs<{path: string}>} args @param {JobStreamReply} callback */
	api_fetch_delete_job_log: function(args, callback) {
		// fetch and delete job log, part of finish process
		// server-to-server POST, with a single-use credential in the header
		var self = this;
		var params = args.params;
		this.forceNoCacheResponse(args);
		if (args.request.method != 'POST') return callback("405 Method Not Allowed", { Allow: 'POST' }, "POST required.\n");
		
		if (!this.requireParams(params, {
			path: /^[\w\-\.\/]+\.log$/
		}, callback)) return;
		
		var auth = args.request.headers.authorization || '';
		var match = auth.match(/^Bearer (\S+)$/i);
		if (!match || !LogToken.verify(this.server.config.get('secret_key'), match[1], 'fetch_delete_job_log', params.path, this.server.hostname)) {
			return callback( "403 Forbidden", {}, "Authentication failure.\n" );
		}
		
		// Bind authentication to the exact requested path, but only serve files
		// inside this server's job log directory.
		var log_file = this.server.config.get('log_dir') + '/jobs/' + path.basename(params.path);
		
		fs.stat( log_file, function(err, stats) {
			if (err) {
				return callback( "404 Not Found", {}, "Log file not found: "+log_file+".\n" );
			}
			
			/** @type {Record<string, string>} */
			var headers = { 'Content-Type': "text/plain" };
			
			// get readable stream to file
			var stream = fs.createReadStream( log_file );
			
			// stream to client as plain text
			callback( "200 OK", headers, stream );
			
			args.response.on('finish', function() {
				// only delete local log file once log is COMPLETELY sent
				self.logDebug(4, "Deleting log file: " + log_file);
				
				fs.unlink( log_file, function(err) {
					// ignore error
				} );
				
			} ); // response finish
			
		} ); // fs.stat
	},
	
	/** @param {ApiArgs<{id: string, download?: number | string}>} args @param {ApiReply<{token: string}>} callback */
	api_get_log_watch_auth: function(args, callback) {
		// generate auth token for watching live job log stream
		// (websocket to target server which may be a slave, hence might not have storage)
		var self = this;
		var params = args.params;
		if (!this.requireMaster(args, callback)) return;
		this.forceNoCacheResponse(args);
		
		if (!this.requireParams(params, {
			id: /^\w+$/
		}, callback)) return;
		
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireValidUser(session, user, callback)) return;
			
			args.user = user;
			args.session = session;
			
			/** @type {JobIdentity | null} */
			var job = null;
			
			// due to a race condition, the job may not be registered yet
			async.retry( { times: 20, interval: 250 },
				async.ensureAsync( /** @param {import('async').ErrorCallback<'NOPE'>} callback */ function(callback) {
					job = self.findJob(params) || null;
					return job ? callback() : callback("NOPE");
				} ),
				function(err) {
					if (err || !job) return self.doError('job', "Failed to locate job for log watch auth: " + params.id, callback);
					if (!self.requireCategoryPrivilege(user, job.category, callback)) return;
					if (!self.requireGroupPrivilege(args, user, job.target, callback)) return;
					
					// Downloads get their own reusable scope; watch tokens are single-use.
					var action = params.download ? 'download_live_job_log' : 'watch_job_log';
					var token = LogToken.create(self.server.config.get('secret_key'), action, params.id, job.hostname);
					
					callback({ code: 0, token: token });
				}
			); // async.retry
		} );
	},
	
	/** @param {object} updates @param {ApiFailure} callback @returns {updates is {chain_disabled?: never}} */
	requireValidJobUpdates: function(updates, callback) {
		// Reject unsupported fields before applying any changes.  Event value
		// validation alone does not reject arbitrary internal job properties.
		for (var key of Object.keys(updates)) {
			if (!this.jobUpdateKeys.includes(key)) {
				return this.doError('api', "Unsupported job update property: " + key, callback);
			}
		}
		
		return this.requireValidEventData(updates, callback);
	},
	
	/** @param {ApiArgs<{id: string} & Record<string, unknown>>} args @param {ApiReply} callback */
	api_update_job: function(args, callback) {
		// update running job
		var self = this;
		var params = args.params;
		if (!this.requireMaster(args, callback)) return;
		
		if (!this.requireParams(params, {
			id: /^\w+$/
		}, callback)) return;
		
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireValidUser(session, user, callback)) return;
			if (!self.requirePrivilege(user, "edit_events", callback)) return;
			
			args.user = user;
			args.session = session;
			
			var job = self.findJob(params) || null;
			if (!job) return self.doError('job', "Failed to locate job: " + params.id, callback);
			if (!self.requireCategoryPrivilege(user, job.category, callback)) return;
			if (!self.requireGroupPrivilege(args, user, job.target, callback)) return;
			
			// The ID selects the job; it is not an updateable property.  Copy own
			// fields into a fresh object after authentication removes credentials.
			var updates = Object.create(null);
			for (var key of Object.keys(params)) {
				if (key != 'id') updates[key] = params[key];
			}
			if (!self.requireValidJobUpdates(updates, callback)) return;
			if (!self.prepareChainData(user, job, updates, callback)) return;
			var result = self.updateJob(Object.assign(updates, {id: job.id}));
			if (!result) return self.doError('job', "Failed to update job.", callback);
			
			self.logTransaction('job_update', params.id, self.getClientInfo(args, params));
			
			callback({ code: 0 });
		} );
	},
	
	/** @param {ApiArgs<{updates?: ChainFields & Record<string, unknown>}>} args @param {ApiReply<{count: number}>} callback */
	api_update_jobs: function(args, callback) {
		// update multiple running jobs, search based on criteria (plugin, category, event)
		// stash updates in 'updates' key
		var self = this;
		var params = args.params;
		if (!this.requireMaster(args, callback)) return;
		
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireValidUser(session, user, callback)) return;
			if (!self.requirePrivilege(user, "edit_events", callback)) return;
			
			args.user = user;
			args.session = session;
			
			var updates = params.updates;
			delete params.updates;
			if (!updates || !Tools.isaHash(updates)) return self.doError('api', "Missing or malformed updates object.", callback);
			if (!self.requireValidJobUpdates(updates, callback)) return;
			
			var all_jobs = self.getAllActiveJobs(true);
			var jobs_arr = [];
			for (var key in all_jobs) {
				jobs_arr.push( all_jobs[key] );
			}
			var jobs = Tools.findObjects( jobs_arr, params );
			var count = 0;
			var job_updates = [];
			
			for (var idx = 0, len = jobs.length; idx < len; idx++) {
				var job = jobs[idx];
				if (!self.requireCategoryPrivilege(user, job.category, callback)) return;
				if (!self.requireGroupPrivilege(args, user, job.target, callback)) return;
				
				// Validate every job before changing any of them.  Each job keeps its
				// own permanent restriction, including mixed restricted/unrestricted sets.
				var update = Tools.mergeHashes( Tools.copyHash(updates, true), { id: job.id } );
				if (!self.prepareChainData(user, job, update, callback)) return;
				job_updates.push(update);
			}
			
			for (var idx = 0, len = jobs.length; idx < len; idx++) {
				var job = jobs[idx];
				var result = self.updateJob( job_updates[idx] );
				if (result) {
					count++;
					self.logTransaction('job_update', job.id, self.getClientInfo(args, updates));
				}
			} // foreach job
			
			callback({ code: 0, count: count });
		} );
	},
	
	/** @param {ApiArgs<{id: string, no_rewind?: number}>} args @param {ApiReply} callback */
	api_abort_job: function(args, callback) {
		// abort running job
		var self = this;
		var params = args.params;
		if (!this.requireMaster(args, callback)) return;
		
		if (!this.requireParams(params, {
			id: /^\w+$/
		}, callback)) return;
		
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireValidUser(session, user, callback)) return;
			if (!self.requirePrivilege(user, "abort_events", callback)) return;
			
			args.user = user;
			args.session = session;
			
			var job = self.findJob(params) || null;
			if (!job) return self.doError('job', "Failed to locate job: " + params.id, callback);
			if (!self.requireCategoryPrivilege(user, job.category, callback)) return;
			if (!self.requireGroupPrivilege(args, user, job.target, callback)) return;
			
			var reason = '';
			if (user.key) {
				// API Key
				reason = "Manually aborted by API Key: " + user.id + " (" + user.title + ")";
			}
			else {
				reason = "Manually aborted by user: " + user.username;
			}
			
			var result = self.abortJob({
				id: params.id,
				reason: reason,
				no_rewind: 1 // don't rewind cursor for manually aborted jobs
			});
			if (!result) return self.doError('job', "Failed to abort job.", callback);
			
			callback({ code: 0 });
		} );
	},
	
	/** @param {ApiArgs<{no_rewind?: number}>} args @param {ApiReply<{count: number}>} callback */
	api_abort_jobs: function(args, callback) {
		// abort multiple running jobs, search based on criteria (plugin, category, event)
		// by default this WILL rewind catch_up events, unless 'no_rewind' is specified
		// this will NOT abort any detached jobs
		var self = this;
		var params = args.params;
		if (!this.requireMaster(args, callback)) return;
		
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireValidUser(session, user, callback)) return;
			if (!self.requirePrivilege(user, "abort_events", callback)) return;
			
			args.user = user;
			args.session = session;
			
			var reason = '';
			if (user.key) {
				// API Key
				reason = "Manually aborted by API Key: " + user.id + " (" + user.title + ")";
			}
			else {
				reason = "Manually aborted by user: " + user.username;
			}
			
			var no_rewind = params.no_rewind || 0;
			delete params.no_rewind;
			
			var all_jobs = self.getAllActiveJobs(true);
			var jobs_arr = [];
			for (var key in all_jobs) {
				jobs_arr.push( all_jobs[key] );
			}
			var jobs = Tools.findObjects( jobs_arr, params );
			var count = 0;
			
			for (var idx = 0, len = jobs.length; idx < len; idx++) {
				var job = jobs[idx];
				if (!self.requireCategoryPrivilege(user, job.category, callback)) return;
				if (!self.requireGroupPrivilege(args, user, job.target, callback)) return;
			}
			
			for (var idx = 0, len = jobs.length; idx < len; idx++) {
				var job = jobs[idx];
				if (!job.detached) {
					var result = self.abortJob({
						id: job.id,
						reason: reason,
						no_rewind: no_rewind
					});
					if (result) count++;
				}
			} // foreach job
			
			callback({ code: 0, count: count });
		} );
	},
	
	/** @param {ApiArgs<{id: string, need_log?: number}>} args @param {ApiReply<{job: object, token: string}>} callback */
	api_get_job_details: function(args, callback) {
		// get details for completed job
		// need_log: will fail unless job log is also in storage
		var self = this;
		var params = Tools.mergeHashes( args.params, args.query );
		if (!this.requireMaster(args, callback)) return;
		this.forceNoCacheResponse(args);
		
		if (!this.requireParams(params, {
			id: /^\w+$/
		}, callback)) return;
		
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireValidUser(session, user, callback)) return;
			
			args.user = user;
			args.session = session;
			
			// job log must be available for this to work
			self.storage.head( 'jobs/' + params.id + '/log.txt.gz', function(...[err]) {
				if (err && params.need_log) {
					return self.doError('job', "Failed to fetch job details: " + err, callback);
				}
				
				// now fetch job details
				self.storage.get( `jobs/${params.id}`, /** @type {StorageRead<JobIdentity>} */ function(...[err, job]) {
					if (err) {
						return self.doError('job', "Failed to fetch job details: " + err, callback);
					}
					
					if (!self.requireCategoryPrivilege(user, job.category, callback)) return;
					if (!self.requireGroupPrivilege(args, user, job.target, callback)) return;
					
					// generate token for viewing/downloading log
					var token = LogToken.create(self.server.config.get('secret_key'), 'download_job_log', params.id, self.server.hostname);
					
					callback({ code: 0, job: self.stripLegacyAPIKey(job), token: token });
				} ); // job get
			} ); // log head
		} ); // session
	},
	
	/** @param {ApiArgs<{id: string}>} args @param {ApiReply<{job: object}>} callback */
	api_get_job_status: function(args, callback) {
		// get details for job in progress, or completed job
		// can be used for polling for completion, look for `complete` flag
		var self = this;
		var params = Tools.mergeHashes( args.params, args.query );
		if (!this.requireMaster(args, callback)) return;
		
		if (!this.requireParams(params, {
			id: /^\w+$/
		}, callback)) return;
		
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireValidUser(session, user, callback)) return;
			
			args.user = user;
			args.session = session;
			
			// check live jobs first
			var all_jobs = self.getAllActiveJobs();
			var job = all_jobs[ params.id ];
			if (job) {
				if (!self.requireCategoryPrivilege(user, job.category, callback)) return;
				if (!self.requireGroupPrivilege(args, user, job.target, callback)) return;
				
				return callback({
					code: 0, 
					job: Tools.mergeHashes( self.stripLegacyAPIKey(job), {
						elapsed: Tools.timeNow() - job.time_start
					} )
				});
			} // found job
			
			// TODO: Rare but possible race condition here...
			// Slave server may have removed job from activeJobs, and synced with master, 
			// but before master created the job record
			
			// no good?  see if job completed...
			self.storage.get( `jobs/${params.id}`, /** @type {StorageRead<JobIdentity>} */ function(...[err, job]) {
				if (err) {
					return self.doError('job', "Failed to fetch job details: " + err, callback);
				}
				
				if (!self.requireCategoryPrivilege(user, job.category, callback)) return;
				if (!self.requireGroupPrivilege(args, user, job.target, callback)) return;
				
				callback({ code: 0, job: self.stripLegacyAPIKey(job) });
			} ); // job get
		} ); // session
	},
	
	/** @param {ApiArgs<{id: string}>} args @param {ApiReply} callback */
	api_delete_job: function(args, callback) {
		// delete all files for completed job
		var self = this;
		var params = Tools.mergeHashes( args.params, args.query );
		if (!this.requireMaster(args, callback)) return;
		
		if (!this.requireParams(params, {
			id: /^\w+$/
		}, callback)) return;
		
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireAdmin(session, user, callback)) return;
			
			args.user = user;
			args.session = session;
			
			// fetch job details
			self.storage.get( `jobs/${params.id}`, /** @type {StorageRead<JobIdentity>} */ function(...[err, job]) {
				if (err) {
					return self.doError('job', "Failed to fetch job details: " + err, callback);
				}
				
				var stub = { 
					action: 'job_delete', 
					id: job.id,
					event: job.event
				};
				
				async.series(
					[
						function(callback) {
							// update event history
							// ignore error as this may fail for a variety of reasons
							self.storage.listFindReplace( 'logs/events/' + job.event, { id: job.id }, stub, function() { callback(); } );
						},
						function(callback) {
							// update global history
							// ignore error as this may fail for a variety of reasons
							self.storage.listFindReplace( 'logs/completed', { id: job.id }, stub, function() { callback(); } );
						},
						function(callback) {
							// delete job log
							// ignore error as this may fail for a variety of reasons
							self.storage.delete( 'jobs/' + job.id + '/log.txt.gz', function() { callback(); } );
						},
						function(callback) {
							// delete job details
							// this should never fail
							self.storage.delete( 'jobs/' + job.id, callback );
						}
					],
					function(err) {
						// check for error
						if (err) {
							return self.doError('job', "Failed to delete job: " + err, callback);
						}
						
						// add note to admin log
						self.logActivity('job_delete', stub, args);
						
						// log transaction
						self.logTransaction('job_delete', job.id, self.getClientInfo(args));
						
						// and we're done
						callback({ code: 0 });
					}
				); // async.series
			} ); // job get
		} ); // session
	},
	
	/** @param {ApiArgs<object>} args @param {ApiReply<{jobs: Record<string, JobIdentity>}>} callback */
	api_get_active_jobs: function(args, callback) {
		// get all active jobs in progress
		var self = this;
		var params = Tools.mergeHashes( args.params, args.query );
		if (!this.requireMaster(args, callback)) return;
		
		this.loadSession(args, /** @type {SessionCallback} */ function(...[err, session, user]) {
			if (err) return self.doError('session', err.message, callback);
			if (!self.requireValidUser(session, user, callback)) return;
			
			return callback({
				code: 0,
				jobs: self.filterActiveJobsForUser(args, user, /** @type {Record<string, JobIdentity>} */ (self.getAllActiveJobs()))
			});
		} ); // session
	}
	
}));
