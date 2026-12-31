import { defineConfig } from '@playwright/test';

// Playwright's WebKit cannot load GIO modules built for the VS Code snap runtime.
if (process.platform === 'linux' && process.env.GIO_MODULE_DIR?.includes('/snap/code/')) {
	delete process.env.GIO_MODULE_DIR;
}

export default defineConfig({
	testDir: './test/e2e',
	projects: (['chromium', 'firefox', 'webkit'] as const).map(browserName => ({
		name: browserName,
		use: { browserName }
	})),
	expect: { timeout: 10000 },
	timeout: 45000,
	reporter: 'list'
});
