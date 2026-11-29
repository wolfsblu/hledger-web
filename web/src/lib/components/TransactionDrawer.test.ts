import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import type { Transaction } from '@hledger-web/contracts';
import TransactionDrawer from './TransactionDrawer.svelte';

const transaction: Transaction = {
	id: 'txn-abc123',
	date: '2026-11-29',
	date2: null,
	status: 'cleared',
	code: 'CARD-1',
	description: 'Coffee with Ana',
	comment: 'Two flat whites',
	payee: 'Cafe Central',
	postings: [
		{
			index: 0,
			account: 'expenses:food:coffee',
			amount: '12.34',
			commodity: '$',
			direction: 'debit',
			status: 'cleared',
			comment: 'card tip included',
			tags: [{ name: 'reviewed', value: 'yes' }]
		},
		{
			index: 1,
			account: 'assets:checking',
			amount: '-12.34',
			commodity: '$',
			direction: 'credit',
			status: 'cleared',
			comment: null,
			tags: []
		}
	],
	source: { file: 'main.ledger', start: 42, end: 48 },
	importBatchId: '00000000-0000-4000-8000-000000000099',
	tags: [{ name: 'reviewed', value: 'yes' }],
	previousId: null
};

describe('TransactionDrawer', () => {
	it('shows exact postings, comments, tags, source and identity', async () => {
		render(TransactionDrawer, {
			props: { open: true, transaction, onclose: vi.fn(), oncopy: vi.fn() }
		});

		expect(await screen.findByRole('dialog')).toHaveAccessibleName('Transaction: Coffee with Ana');
		expect(screen.getByText('expenses:food:coffee')).toBeInTheDocument();
		expect(screen.getAllByText('$12.34').length).toBeGreaterThan(0);
		expect(screen.getByText('-$12.34')).toBeInTheDocument();
		expect(screen.getByText('Two flat whites')).toBeInTheDocument();
		expect(screen.getByText('card tip included')).toBeInTheDocument();
		expect(screen.getAllByText('reviewed: yes').length).toBeGreaterThan(0);
		expect(screen.getByText('main.ledger:42')).toBeInTheDocument();
		expect(screen.getByText('txn-abc123')).toBeInTheDocument();
		expect(screen.getByText('00000000-0000-4000-8000-000000000099')).toBeInTheDocument();
	});

	it('closes on Escape and triggers copy', async () => {
		const onclose = vi.fn();
		const oncopy = vi.fn();
		render(TransactionDrawer, {
			props: { open: true, transaction, onclose, oncopy }
		});

		await fireEvent.click(await screen.findByTestId('copy-transaction-link'));
		expect(oncopy).toHaveBeenCalledOnce();

		await fireEvent.keyDown(document, { key: 'Escape' });
		expect(onclose).toHaveBeenCalledOnce();
	});

	it('shows an actionable error instead of a blank drawer', async () => {
		render(TransactionDrawer, {
			props: {
				open: true,
				transaction: null,
				error: 'That transaction no longer exists in the journal.',
				onclose: vi.fn()
			}
		});
		expect(await screen.findByText(/no longer exists/)).toBeInTheDocument();
		expect(screen.getByRole('dialog')).toBeInTheDocument();
	});
});
