const { describe, before, after } = require('node:test');
const { createFixture } = require('./fixture');
const { registerBuildTests } = require('./build');

const { registerServerTests } = require('./server');

const { registerSessionTests } = require('./session');

const { registerResourceTests } = require('./resources');

const { registerKeyTests } = require('./api-keys');

const { registerEventTests } = require('./events');

const { registerJobTests } = require('./jobs');

const { registerHistoryTests } = require('./history');

const { registerSchedulerTests } = require('./scheduler-rules');

const { registerScheduledTests } = require('./scheduled-jobs');

const { registerDetachedTests } = require('./detached-jobs');

const { registerCleanupTests } = require('./cleanup');

describe('Cronicle', { concurrency: false }, () => {
	const fixture = createFixture();
	before(fixture.start);
	after(fixture.stop);
	registerBuildTests();
	registerServerTests(fixture);
	registerSessionTests(fixture);
	registerResourceTests(fixture);
	registerKeyTests(fixture);
	registerEventTests(fixture);
	registerJobTests(fixture);
	registerHistoryTests(fixture);
	registerSchedulerTests(fixture);
	registerScheduledTests(fixture);
	registerDetachedTests(fixture);
	registerCleanupTests(fixture);
});
