import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import FilterChips from './FilterChips.svelte';
import type { FilterChip } from '$lib/filters';

const chips: FilterChip[] = [
	{ id: 'q', label: 'Search', value: 'coffee', patch: { q: undefined } },
	{
		id: 'date',
		label: 'Date',
		value: '2026-01-01 → 2026-01-31',
		patch: { from: undefined, to: undefined }
	}
];

describe('FilterChips', () => {
	it('renders each active filter and calls onremove with its patch', async () => {
		const onremove = vi.fn();
		const onclear = vi.fn();
		render(FilterChips, { props: { chips, onremove, onclear } });

		expect(screen.getByTestId('filter-chips')).toHaveTextContent('Search');
		expect(screen.getByTestId('filter-chips')).toHaveTextContent('coffee');

		await fireEvent.click(screen.getByRole('button', { name: 'Remove Search filter' }));
		expect(onremove).toHaveBeenCalledWith(chips[0]);

		await fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
		expect(onclear).toHaveBeenCalledOnce();
	});

	it('renders nothing when there are no chips', () => {
		render(FilterChips, { props: { chips: [], onremove: vi.fn(), onclear: vi.fn() } });
		expect(screen.queryByTestId('filter-chips')).not.toBeInTheDocument();
	});
});
