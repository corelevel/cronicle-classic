import { test as base, expect, type Page } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { configureTestServer, testEnv } from '../../scripts/installation';

import { displayName } from '../../package.json';

const test = base.extend<{}, { serverURL: string }>({
	serverURL: [async ({}, use) => {
		const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cronicle-browser-'));
		try {
			fs.cpSync('dist', cwd, { recursive: true, verbatimSymlinks: true });
			fs.symlinkSync(path.resolve('node_modules'), path.join(cwd, 'node_modules'), 'dir');
			const url = await configureTestServer(path.join(cwd, 'conf/config.json'));
			const env = testEnv();
			execFileSync(process.execPath, ['bin/storage-cli.js', 'setup'], { cwd, env });
			const server = spawn(process.execPath, ['lib/main.js', '--debug', '--master'], {
				cwd, env, stdio: ['ignore', 'ignore', 'inherit']
			});
			const stopped = once(server, 'exit');
			try {
				await expect.poll(async () => {
					if (server.exitCode !== null) throw Error(displayName + ' exited during startup');
					return fetch(url).then(res => res.ok).catch(() => false);
				}).toBe(true);
				await use(url);
			}
			finally {
				server.kill('SIGTERM');
				const timer = setTimeout(() => server.kill('SIGKILL'), 5000);
				await stopped;
				clearTimeout(timer);
			}
		}
		finally {
			fs.rmSync(cwd, { force: true, recursive: true });
		}
	}, { scope: 'worker' }],
	baseURL: async ({ serverURL }, use) => use(serverURL)
});

async function login(page: Page, password = 'admin') {
	await page.goto('/');
	await page.locator('#fe_login_username').fill('admin');
	await page.locator('#fe_login_password').fill(password);
	await page.locator('#fe_login_password').press('Enter');
}

test('invalid credentials leave the dashboard inaccessible', async ({ page }) => {
	await login(page, 'incorrect');
	await expect(page.getByText(/Username or password incorrect/)).toBeVisible();
	await expect(page.locator('#page_Home')).toBeHidden();
});

test('dashboard and protected navigation after logout', async ({ page }) => {
	await login(page);
	await expect(page.locator('#page_Home')).toContainText('Active Jobs');
	await page.locator('.logout').click();
	await expect(page.locator('#fe_login_username')).toBeVisible();
	await page.goto('/#Schedule');
	await page.reload();
	await expect(page.locator('#fe_login_username')).toBeVisible();
	await expect(page.locator('#page_Schedule')).toBeHidden();
});

test('create, edit, run and delete an on-demand event', async ({ page }) => {
	await login(page);
	await page.locator('#tab_Schedule').click();
	await page.getByText('Add Event...', { exact: true }).click();
	await page.locator('#fe_ee_title').fill('Browser test');
	await page.locator('#fe_ee_cat').selectOption('general');
	await page.locator('#fe_ee_target').selectOption('maingrp');
	await page.locator('#fe_ee_plugin').selectOption('testplug');
	await page.locator('#fe_ee_pp_duration').fill('1');
	await page.locator('#fe_ee_timing').selectOption('demand');
	await page.getByText('Create Event', { exact: true }).click();
	const schedule = page.locator('#page_Schedule');
	const eventTitles = schedule.locator('.td_big .link');
	await eventTitles.getByText('Browser test', { exact: true }).click();
	const title = 'Edited browser test';
	await page.locator('#fe_ee_title').fill(title);
	await page.getByText('Save Changes', { exact: true }).click();
	await expect(page.getByText('The event was saved successfully.')).toBeVisible();
	await page.reload();
	await expect(page.locator('#fe_ee_title')).toHaveValue(title);
	await page.getByText('Run Now', { exact: true }).click();
	await expect(page.getByText(/has been started/)).toBeVisible();
	await page.locator('#tab_History').click();
	const completed = page.locator('#page_History tr').filter({ hasText: title });
	await expect(completed.last()).toContainText('Success');
	await page.locator('#tab_Schedule').click();
	await eventTitles.getByText(title, { exact: true }).click();
	await page.getByText('Delete Event...', { exact: true }).click();
	await page.getByText('Delete', { exact: true }).click();
	await expect(schedule.getByText('Add Event...', { exact: true })).toBeVisible();
	await expect(schedule).not.toContainText(title);
});

test('duplicate plugin parameter IDs show a validation error', async ({ page }) => {
	await login(page);
	await expect(page.locator('#page_Home')).toContainText('Active Jobs');
	await page.goto('/#Admin?sub=edit_plugin&id=testplug');
	await page.getByText('Add Parameter...', { exact: true }).click();
	await page.locator('#fe_epp_id').fill('duration');
	await page.locator('#fe_epp_title').fill('Duplicate');
	await page.getByText('Add', { exact: true }).click();
	await expect(page.locator('#fe_epp_id')).toHaveClass(/invalid/);
	await expect(page.getByText(/parameter ID is already taken/)).toBeVisible();
});

test.describe('display timezone', () => {
	test.use({ timezoneId: 'America/New_York' });
	for (const serverTime of [true, false]) {
		test(serverTime ? 'defaults to server time' : 'can use browser time', async ({ page }) => {
			await page.route('**/api/app/config*', async route => {
				const response = await route.fetch();
				const body = (await response.text()).replace(/^app\.receiveConfig\((.*)\);\s*$/s, (_, json) => {
					const payload = JSON.parse(json);
					if (payload.config) {
						payload.config.tz = 'UTC';
						if (serverTime) delete payload.config.use_server_timezone;
						else payload.config.use_server_timezone = false;
					}
					return 'app.receiveConfig(' + JSON.stringify(payload) + ');';
				});
				await route.fulfill({ response, body });
			});
			await login(page);
			await expect(page.locator('#page_Home')).toContainText('Active Jobs');
			const header = await page.evaluate(() => {
				const { app } = window as unknown as { app: { setHeaderClock(epoch: number): void } };
				app.setHeaderClock(Date.UTC(2026, 6, 1, 2, 30) / 1000);
				return document.querySelector('#d_tab_time span')?.textContent;
			});
			expect(header).toBe(serverTime ? '2026-07-01 02:30:00 UTC · Idle' : '2026-06-30 22:30:00 EDT · Idle');
		});
	}
});
