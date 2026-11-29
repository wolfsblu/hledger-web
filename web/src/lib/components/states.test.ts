import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import EmptyState from './EmptyState.svelte';
import ErrorPanel from './ErrorPanel.svelte';

describe('EmptyState', () => {
	it('explains the next action and exposes action buttons', async () => {
		const clear = vi.fn();
		render(EmptyState, {
			props: {
				title: 'No transactions match these filters',
				description: 'Try a broader date range or clear the search.'
			}
		});
		expect(screen.getByTestId('empty-state')).toHaveTextContent(
			'No transactions match these filters'
		);
		expect(screen.getByTestId('empty-state')).toHaveTextContent('Try a broader date range');
		expect(clear).not.toHaveBeenCalled();
	});
});

describe('ErrorPanel', () => {
	it('renders a status, message and retry action', async () => {
		const retry = vi.fn();
		render(ErrorPanel, {
			props: {
				title: 'The transaction list could not be loaded',
				message: 'The API is unavailable',
				status: 503,
				onretry: retry
			}
		});

		expect(screen.getByTestId('error-panel')).toHaveAttribute('role', 'alert');
		expect(screen.getByTestId('error-panel')).toHaveTextContent('HTTP 503');
		expect(screen.getByTestId('error-panel')).toHaveTextContent('The API is unavailable');
		await fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
		expect(retry).toHaveBeenCalledOnce();
	});
});
