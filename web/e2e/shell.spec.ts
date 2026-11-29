import { expect, test, type Page } from '@playwright/test';

const API = 'http://127.0.0.1:8099';

async function open(page: Page, path: string) {
	await page.goto(path);
	await expect(page.locator('[data-hydrated="true"]')).toBeVisible();
}

test.beforeEach(async ({ request }) => {
	await request.post(`${API}/__test/reset`);
});

test('dashboard, accounts, and settings render real API data', async ({ page }) => {
	await open(page, '/');
	await expect(page.getByRole('heading', { name: 'Recent transactions' })).toBeVisible();
	await expect(page.getByText('Coffee House #233')).toBeVisible();
	await expect(page.getByText('generation 1', { exact: true })).toBeVisible();

	await open(page, '/accounts');
	await expect(page.getByTestId('account-search')).toBeVisible();
	await page.getByTestId('account-search').fill('expenses:food:coffee');
	await page.getByRole('link', { name: 'expenses:food:coffee' }).click();
	await expect(page).toHaveURL(/account=expenses%3Afood%3Acoffee/);
	await expect(page.getByTestId('filter-chips')).toContainText('expenses:food:coffee');

	await open(page, '/settings');
	await expect(page.getByText('/e2e/fixture.journal')).toBeVisible();
	await expect(page.getByRole('radio', { name: /Light/ })).toBeVisible();
});

test('command palette navigates and changes theme', async ({ page }) => {
	await open(page, '/transactions');

	await page.keyboard.press('Control+K');
	await expect(page.getByTestId('command-input')).toBeVisible();
	await page.getByTestId('command-input').fill('accounts');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/accounts$/);

	await page.keyboard.press('Control+K');
	const themeBefore = await page.locator('html').getAttribute('data-theme');
	await page.getByRole('option', { name: /Toggle light \/ dark theme/ }).click();
	await expect(page.locator('html')).not.toHaveAttribute('data-theme', themeBefore ?? 'light');
});
