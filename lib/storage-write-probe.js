const { randomUUID } = require('node:crypto');

/** @param {import('pixl-server-storage')} storage @param {(error?: NodeJS.ErrnoException | null) => void} callback */
module.exports = function probeStorageWrite(storage, callback) {
	const key = 'test/cronicle-probe-' + randomUUID();
	storage.put(key, { probe: true }, function(err) {
		if (err) return callback(err);
		storage.delete(key, callback);
	});
};
