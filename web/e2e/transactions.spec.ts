import { expect, test, type Page } from '@playwright/test';

const API = 'http://127.0.0.1:8099';

async function open(page: Page, path: string) {
	await page.goto(path);
	await expect(page.locator('[data-hydrated="true"]')).toBeVisible();
}

async function waitHydrated(page: Page) {
	await expect(page.locator('[data-hydrated="true"]')).toBeVisible();
}

test.beforeEach(async ({ request }) => {
	await request.post(`${API}/__test/reset`);
});

test('loads transactions and shows a real total', async ({ page }) => {
	await open(page, '/transactions');

	await expect(page.getByTestId('transaction-rows')).toBeVisible();
	await expect(page.getByTestId('result-total')).toHaveText('240');
	await expect(page.locator('[data-testid^="transaction-row-"]').first()).toBeVisible();
	await expect(page.getByText('Showing 100 of 240')).toBeVisible();

	await page.getByTestId('load-more').click();
	await expect(page.getByText('Showing 200 of 240')).toBeVisible();
	await page.getByTestId('load-more').click();
	await expect(page.getByText('Showing 240 of 240')).toBeVisible();
	await expect(page.getByText('End of results')).toBeVisible();
});

test('responsive headers and toolbar controls stay aligned', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await open(page, '/transactions');

	const toolbar = await Promise.all(
		['search-input', 'open-filters', 'saved-views-button', 'sort-select'].map(async (id) => {
			const box = await page.getByTestId(id).boundingBox();
			expect(box, id).not.toBeNull();
			return Math.round(box!.height);
		})
	);
	expect(new Set(toolbar).size, `toolbar heights: ${toolbar.join(', ')}`).toBe(1);

	for (const width of [1024, 768]) {
		await page.setViewportSize({ width, height: 800 });
		await open(page, '/transactions');
		const boxes = await page.locator('[role="columnheader"]:visible').evaluateAll((headers) =>
			headers.map((header) => {
				const box = header.getBoundingClientRect();
				return { text: header.textContent?.trim(), left: box.left, right: box.right };
			})
		);
		expect(boxes.length).toBeGreaterThan(0);
		for (let index = 1; index < boxes.length; index += 1) {
			expect(
				boxes[index]!.left,
				`${boxes[index - 1]!.text} / ${boxes[index]!.text}`
			).toBeGreaterThanOrEqual(boxes[index - 1]!.right - 1);
		}
	}

	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, '/transactions');
	await expect(page.locator('[role="columnheader"]:visible')).toHaveCount(0);
	await expect(page.locator('[data-testid^="transaction-row-"]').first()).toContainText(
		'Book shop #240'
	);
});

test('searches, filters, and clears through URL state', async ({ page, request }) => {
	await open(page, '/transactions');

	const search = page.getByTestId('search-input');
	await search.fill('coffee');
	await expect(page).toHaveURL(/q=coffee/);
	const coffee = await (await request.get(`${API}/api/v1/transactions?q=coffee&limit=1`)).json();
	await expect(page.getByTestId('result-total')).toHaveText(String(coffee.total));
	await expect(page.getByTestId('filter-chips')).toContainText('coffee');

	await page.getByTestId('open-filters').click();
	await page.getByLabel('Status').selectOption('pending');
	await page.getByRole('button', { name: 'Apply filters' }).click();

	await expect(page).toHaveURL(/status=pending/);
	await expect(page.getByTestId('filter-chips')).toContainText('pending');
	await expect(page.getByTestId('filter-chips')).toContainText('coffee');

	const expected = await (
		await request.get(`${API}/api/v1/transactions?q=coffee&status=pending&limit=1`)
	).json();
	await expect(page.getByTestId('result-total')).toHaveText(String(expected.total));

	await page.getByTestId('open-filters').click();
	await page.getByLabel('Find an account').fill('expenses:food:coffee');
	await page.getByRole('button', { name: 'expenses:food:coffee', exact: true }).click();
	await page.getByRole('button', { name: 'Apply filters' }).click();
	await expect(page.getByTestId('filter-chips')).toContainText('expenses:food:coffee');

	await page.getByRole('button', { name: 'Remove Search filter' }).click();
	await expect(page).not.toHaveURL(/q=coffee/);
	await expect(page).toHaveURL(/status=pending/);

	await page.getByRole('button', { name: 'Clear all' }).click();
	await expect(page).not.toHaveURL(/status=pending/);
	await expect(page).not.toHaveURL(/account=/);
	await expect(page.getByTestId('result-total')).toHaveText('240');
});

test('deep links and back/forward keep every filter', async ({ page }) => {
	await open(page, '/transactions?q=coffee&status=cleared&from=2026-10-01&to=2026-11-30');

	await expect(page.getByTestId('filter-chips')).toContainText('coffee');
	await expect(page.getByTestId('filter-chips')).toContainText('cleared');
	await expect(page.getByTestId('filter-chips')).toContainText('2026-10-01 → 2026-11-30');

	await page.reload();
	await waitHydrated(page);
	await expect(page).toHaveURL(/q=coffee/);
	await expect(page.getByTestId('filter-chips')).toContainText('coffee');

	await page.getByTestId('sort-select').selectOption('amount_desc');
	await expect(page).toHaveURL(/sort=amount_desc/);
	await page.goBack();
	await expect(page).not.toHaveURL(/sort=amount_desc/);
	await expect(page.getByTestId('filter-chips')).toContainText('coffee');
});

test('opens the detail drawer, deep links, and closes with Escape', async ({ page }) => {
	await open(page, '/transactions');

	const firstRow = page.locator('[data-testid^="transaction-row-"]').first();
	const id = (await firstRow.getAttribute('data-testid'))!.replace('transaction-row-', '');
	await firstRow.click();

	const drawer = page.getByTestId('transaction-drawer');
	await expect(drawer).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`txn=${id}`));
	await expect(drawer).toContainText(id);
	await expect(drawer.getByRole('heading', { name: 'Postings' })).toBeVisible();

	await page.keyboard.press('Escape');
	await expect(drawer).not.toBeVisible();
	await expect(page).not.toHaveURL(/txn=/);

	await open(page, `/transactions?txn=${id}`);
	await expect(page.getByTestId('transaction-drawer')).toBeVisible();
	await expect(page.getByTestId('transaction-drawer')).toContainText(id);
});

test('saves, reloads, applies, and deletes a saved view', async ({ page, request }) => {
	await open(page, '/transactions?q=coffee');

	await page.getByTestId('saved-views-button').click();
	await page.getByTestId('save-current-view').click();
	await page.getByTestId('saved-view-name').fill('Coffee only');
	await page.getByTestId('save-view-submit').click();
	await expect(page.getByRole('status').filter({ hasText: 'Saved view' })).toBeVisible();

	// App-state views must survive a journal resync (the SSE refresh path).
	await request.post(`${API}/__test/bump`);
	await expect(page.getByText('Journal refreshed.')).toBeVisible();

	await page.reload();
	await waitHydrated(page);
	await page.getByTestId('saved-views-button').click();
	await expect(page.getByTestId('saved-views-menu')).toContainText('Coffee only');

	await page
		.getByTestId('saved-views-menu')
		.getByTestId(/^saved-view-apply-/)
		.click();
	await expect(page).toHaveURL(/q=coffee/);

	await page.getByTestId('saved-views-button').click();
	await page.getByRole('button', { name: 'Delete Coffee only' }).click();
	await page.getByTestId('confirm-delete-view').click();
	await expect(page.getByRole('status').filter({ hasText: 'Deleted view' })).toBeVisible();

	await page.reload();
	await waitHydrated(page);
	await page.getByTestId('saved-views-button').click();
	await expect(page.getByTestId('saved-views-menu')).toContainText('No saved views yet');
});

test('keyboard navigation opens a transaction and returns to the list', async ({ page }) => {
	await open(page, '/transactions');

	await page.keyboard.press('j');
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('transaction-drawer')).toBeVisible();

	await page.keyboard.press('Escape');
	await expect(page.getByTestId('transaction-drawer')).not.toBeVisible();

	await page.keyboard.press('/');
	await expect(page.getByTestId('search-input')).toBeFocused();

	await page
		.getByTestId('search-input')
		.evaluate((element) => (element as HTMLInputElement).blur());
	await page.locator('h1').click();
	await page.keyboard.press('Shift+Slash');
	await expect(page.getByTestId('shortcut-help')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByTestId('shortcut-help')).not.toBeVisible();

	await open(page, '/');
	await page.keyboard.press('g');
	await page.keyboard.press('t');
	await expect(page).toHaveURL(/\/transactions/);
});

test('journal:updated refreshes data without resetting filters', async ({ page, request }) => {
	await open(page, '/transactions?q=coffee&status=cleared');
	const before = await (
		await request.get(`${API}/api/v1/transactions?q=coffee&status=cleared&limit=1`)
	).json();
	await expect(page.getByTestId('result-total')).toHaveText(String(before.total));
	await expect(page.getByTestId('filter-chips')).toContainText('coffee');

	await request.post(`${API}/__test/bump`);

	await expect(page.getByText('Journal refreshed.')).toBeVisible();
	await expect(page).toHaveURL(/q=coffee/);
	await expect(page).toHaveURL(/status=cleared/);
	await expect(page.getByTestId('filter-chips')).toContainText('coffee');
	await expect(page.getByTestId('result-total')).toHaveText(String(before.total + 1));
});
