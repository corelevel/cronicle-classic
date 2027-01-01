const moment = require('moment-timezone');

/** @typedef {{date_time_format?: unknown} | null | undefined} LogClient */

/** @param {LogClient} client */
function dateTimePattern(client) {
	const pattern = client && client.date_time_format;
	// Keep Moment literals and escaped characters while removing timezone tokens.
	const display = typeof pattern === 'string' && pattern.replace(/\[[^\]]*\]|\\.|\s*(?:ZZ?|zz?)/g,
		token => token.startsWith('[') || token.startsWith('\\') ? token : '').trim();
	return display || 'YYYY-MM-DD HH:mm:ss';
}

const timestamp = /^(# (?:Date\/Time:|Job failed at|Job completed successfully at) |\[)(\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2})(?: \(GMT([+-]\d+(?:\.\d+)?)\)|(?=\] ))/;

/** @param {LogClient} client @param {unknown} [timezone] @returns {(line: string) => string} */
function logLineFormatter(client, byteString = false, timezone) {
	const zone = typeof timezone === 'string' && moment.tz.zone(timezone) ? timezone : Intl.DateTimeFormat().resolvedOptions().timeZone;
	const pattern = dateTimePattern(client);
	/** @type {number | undefined} */
	let offset;
	return function(line) {
		return line.replace(timestamp, (original, prefix, stamp, recordedOffset) => {
			// Shell-plugin annotations omit the offset. Use the job header's
			// offset when available, or worker-local time for a live tail.
			if (recordedOffset !== undefined) offset = Number(recordedOffset) * 60;
			const input = 'YYYY/MM/DD HH:mm:ss';
			const time = offset === undefined ? moment(stamp, input, true) :
				moment.utc(stamp, input, true).utcOffset(offset, true);
			if (!time.isValid()) return original;
			const formatted = time.tz(zone).format(pattern);
			return prefix + (byteString ? Buffer.from(formatted).toString('latin1') : formatted);
		});
	};
}

/** @param {AsyncIterable<Buffer>} source @param {LogClient} client @param {unknown} [timezone] */
async function* formatLogStream(source, client, timezone) {
	const formatLogLine = logLineFormatter(client, true, timezone);
	// Only the start of each line can contain a Cronicle timestamp. Bound the
	// carry even when a plugin writes a very long line without a newline.
	let pending = '';
	let atLineStart = true;
	for await (const chunk of source) {
		// Latin-1 maps bytes one-to-one, including split UTF-8 characters.
		const lines = (pending + chunk.toString('latin1')).split('\n');
		pending = lines.pop() ?? '';
		const output = [];
		for (const line of lines) {
			output.push(atLineStart ? formatLogLine(line) : line, '\n');
			atLineStart = true;
		}
		if (!atLineStart || pending.length >= 80 || (pending && !/^[#\[]/.test(pending))) {
			output.push(atLineStart ? formatLogLine(pending) : pending);
			if (pending) atLineStart = false;
			pending = '';
		}
		if (output.length) yield Buffer.from(output.join(''), 'latin1');
	}
	if (pending) yield Buffer.from(formatLogLine(pending), 'latin1');
}

module.exports = { dateTimePattern, logLineFormatter, formatLogStream };
