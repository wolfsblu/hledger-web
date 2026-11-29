import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import type { SavedView } from '@hledger-web/contracts';
import SavedViewsMenu from './SavedViewsMenu.svelte';

const view: SavedView = {
	id: '00000000-0000-4000-8000-000000000001',
	name: 'Coffee expenses',
	query: { limit: 50, q: 'coffee', account: 'expenses:food' },
	sort: 'relevance',
	createdAt: '2026-11-29T10:00:00.000Z',
	updatedAt: '2026-11-29T10:00:00.000Z'
};

function setup() {
	const onapply = vi.fn();
	const oncreate = vi.fn().mockResolvedValue(undefined);
	const onrename = vi.fn().mockResolvedValue(undefined);
	const ondelete = vi.fn().mockResolvedValue(undefined);
	render(SavedViewsMenu, {
		props: {
			views: [view],
			suggestedName: '“coffee” · food',
			onapply,
			oncreate,
			onrename,
			ondelete
		}
	});
	return { onapply, oncreate, onrename, ondelete };
}

describe('SavedViewsMenu', () => {
	it('applies a saved view', async () => {
		const { onapply } = setup();
		await fireEvent.click(screen.getByTestId('saved-views-button'));
		await fireEvent.click(screen.getByTestId(`saved-view-apply-${view.id}`));
		expect(onapply).toHaveBeenCalledWith(view);
	});

	it('creates a view from the suggested current-filter name', async () => {
		const { oncreate } = setup();
		await fireEvent.click(screen.getByTestId('saved-views-button'));
		await fireEvent.click(screen.getByTestId('save-current-view'));

		const input = await screen.findByTestId('saved-view-name');
		expect(input).toHaveValue('“coffee” · food');
		await fireEvent.input(input, { target: { value: 'Coffee run' } });
		await fireEvent.click(screen.getByTestId('save-view-submit'));

		await waitFor(() => expect(oncreate).toHaveBeenCalledWith('Coffee run'));
	});

	it('renames a view', async () => {
		const { onrename } = setup();
		await fireEvent.click(screen.getByTestId('saved-views-button'));
		await fireEvent.click(screen.getByRole('button', { name: 'Rename Coffee expenses' }));

		const input = await screen.findByTestId('saved-view-name');
		expect(input).toHaveValue('Coffee expenses');
		await fireEvent.input(input, { target: { value: 'Coffee food' } });
		await fireEvent.click(screen.getByTestId('save-view-submit'));

		await waitFor(() => expect(onrename).toHaveBeenCalledWith(view, 'Coffee food'));
	});

	it('requires confirmation before deleting', async () => {
		const { ondelete } = setup();
		await fireEvent.click(screen.getByTestId('saved-views-button'));
		await fireEvent.click(screen.getByRole('button', { name: 'Delete Coffee expenses' }));

		expect(await screen.findByText(/This removes the stored filter set/)).toBeInTheDocument();
		expect(ondelete).not.toHaveBeenCalled();
		await fireEvent.click(screen.getByTestId('confirm-delete-view'));
		await waitFor(() => expect(ondelete).toHaveBeenCalledWith(view));
	});

	it('shows mutation errors without closing the dialog', async () => {
		const oncreate = vi.fn().mockRejectedValue(new Error('Saved view name is invalid'));
		render(SavedViewsMenu, {
			props: {
				views: [],
				suggestedName: 'View',
				onapply: vi.fn(),
				oncreate,
				onrename: vi.fn(),
				ondelete: vi.fn()
			}
		});
		await fireEvent.click(screen.getByTestId('saved-views-button'));
		await fireEvent.click(screen.getByTestId('save-current-view'));
		await fireEvent.input(await screen.findByTestId('saved-view-name'), {
			target: { value: 'Bad' }
		});
		await fireEvent.click(screen.getByTestId('save-view-submit'));

		expect(await screen.findByRole('alert')).toHaveTextContent('Saved view name is invalid');
		expect(screen.getByTestId('saved-view-name')).toBeInTheDocument();
	});
});
