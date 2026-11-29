import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import type { Transaction } from '@hledger-web/contracts';
import TransactionTable from './TransactionTable.svelte';

function makeTransaction(index: number): Transaction {
	const day = new Date(Date.UTC(2026, 0, 1 + Math.floor(index / 3)));
	const date = day.toISOString().slice(0, 10);
	return {
		id: `txn-${String(index).padStart(5, '0')}`,
		date,
		date2: null,
		status: index % 5 === 0 ? 'pending' : 'cleared',
		code: null,
		description: `Transaction ${index} Coffee`,
		comment: null,
		payee: 'Fixture',
		postings: [
			{
				index: 0,
				account: 'expenses:food:coffee',
				amount: '4.75',
				commodity: '$',
				direction: 'debit',
				status: 'cleared',
				comment: null,
				tags: []
			}
		],
		source: null,
		importBatchId: null,
		tags: [],
		previousId: null
	};
}

describe('TransactionTable virtualization', () => {
	it('keeps the DOM small for a 10k-row result set', () => {
		const items = Array.from({ length: 10_000 }, (_, index) => makeTransaction(index));
		const { container } = render(TransactionTable, {
			props: {
				items,
				total: 10_000,
				sort: 'date_desc',
				activeId: null,
				resetKey: 'test',
				onopen: vi.fn(),
				onactive: vi.fn()
			}
		});

		const renderedRows = container.querySelectorAll('[data-testid^="transaction-row-"]');
		expect(renderedRows.length).toBeGreaterThan(0);
		expect(renderedRows.length).toBeLessThan(60);
		expect(screen.getByText(/Showing 10,000 of 10,000/)).toBeInTheDocument();
		const groupHeaders = container.querySelectorAll('[role="row"]');
		expect(groupHeaders.length).toBeLessThan(80);
	}, 15_000);
});
