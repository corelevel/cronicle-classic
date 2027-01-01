const { IncomingMessage, ServerResponse } = require('node:http');
const { Socket } = require('node:net');

/** @template {object} P @template {object} Q @param {P} params @param {Q} query */
function apiRequest(params, query) {
	const request = new IncomingMessage(new Socket());
	return { params, query, cookies: {}, request, response: new ServerResponse(request) };
}

/** @param {string} id @returns {FinishingJob} */
function localJob(id) {
	return {
		id, event: 'unit-event', event_title: 'Unit Event', category: 'general',
		target: 'allgrp', hostname: 'localhost', command: 'true', params: {},
		now: 1, time_start: 1, log_file: 'logs/jobs/' + id + '.log'
	};
}

module.exports = { apiRequest, localJob };
