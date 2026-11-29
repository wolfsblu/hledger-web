<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { SavedView } from '@hledger-web/contracts';
	import { CornerDownLeft, Search } from 'lucide-svelte';
	import { savedViewToFilters, transactionsQuery } from '$lib/filters';
	import { applyTheme } from '$lib/theme';
	import Modal from './Modal.svelte';

	interface Props {
		open: boolean;
		savedViews: SavedView[];
		onclose: () => void;
		onfocussearch: () => void;
		onopenhelp: () => void;
	}

	let { open, savedViews, onclose, onfocussearch, onopenhelp }: Props = $props();

	interface Action {
		id: string;
		label: string;
		group: string;
		hint?: string;
		run: () => void;
	}

	let query = $state('');
	let active = $state(0);

	$effect(() => {
		if (open) {
			query = '';
			active = 0;
		}
	});

	function navigate(path: '/' | '/transactions' | '/accounts' | '/settings') {
		onclose();
		void goto(resolve(path));
	}

	const actions = $derived<Action[]>([
		{
			id: 'dash',
			label: 'Go to dashboard',
			group: 'Navigate',
			hint: 'g d',
			run: () => navigate('/')
		},
		{
			id: 'txns',
			label: 'Go to transactions',
			group: 'Navigate',
			hint: 'g t',
			run: () => navigate('/transactions')
		},
		{
			id: 'accounts',
			label: 'Go to accounts',
			group: 'Navigate',
			hint: 'g a',
			run: () => navigate('/accounts')
		},
		{
			id: 'settings',
			label: 'Go to settings',
			group: 'Navigate',
			hint: 'g s',
			run: () => navigate('/settings')
		},
		{
			id: 'search',
			label: 'Search transactions',
			group: 'Search',
			hint: '/',
			run: () => {
				onclose();
				onfocussearch();
			}
		},
		...savedViews.map<Action>((view) => ({
			id: `view-${view.id}`,
			label: view.name,
			group: 'Saved views',
			hint: 'apply filters',
			run: () => {
				onclose();
				const query = transactionsQuery(savedViewToFilters(view));
				void goto(resolve(`/transactions?${query}`));
			}
		})),
		{
			id: 'theme',
			label: 'Toggle light / dark theme',
			group: 'Appearance',
			run: () => {
				const current = document.documentElement.dataset.theme;
				applyTheme(current === 'dark' ? 'light' : 'dark');
				onclose();
			}
		},
		{
			id: 'help',
			label: 'Keyboard shortcuts',
			group: 'Help',
			hint: '?',
			run: () => {
				onclose();
				onopenhelp();
			}
		}
	]);

	const filtered = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		if (!needle) return actions;
		return actions.filter(
			(action) =>
				action.label.toLowerCase().includes(needle) || action.group.toLowerCase().includes(needle)
		);
	});

	const groups = $derived.by(() => {
		const groups: Array<[string, Action[]]> = [];
		for (const action of filtered) {
			const existing = groups.find(([name]) => name === action.group);
			if (existing) existing[1].push(action);
			else groups.push([action.group, [action]]);
		}
		return groups;
	});

	const flat = $derived(filtered);

	function run(action: Action | undefined) {
		if (!action) return;
		action.run();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			if (flat.length > 0) active = (active + 1) % flat.length;
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			if (flat.length > 0) active = (active - 1 + flat.length) % flat.length;
		} else if (event.key === 'Enter') {
			event.preventDefault();
			run(flat[active]);
		}
	}
</script>

<Modal
	{open}
	title="Command palette"
	description="Navigate, search, and apply saved views."
	{onclose}
	position="top"
>
	<div class="space-y-3">
		<div class="relative">
			<Search
				class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted)]"
				aria-hidden="true"
			/>
			<input
				data-autofocus
				type="text"
				bind:value={query}
				oninput={() => (active = 0)}
				{onkeydown}
				placeholder="Type a command or search for a page…"
				class="w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-bg)] py-2.5 pl-9 pr-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-subtle)]"
				aria-label="Command palette"
				aria-controls="command-results"
				aria-activedescendant={flat[active] ? `command-${flat[active]!.id}` : undefined}
				role="combobox"
				aria-expanded="true"
				aria-autocomplete="list"
				data-testid="command-input"
			/>
		</div>

		<div id="command-results" class="max-h-[55vh] space-y-3 overflow-y-auto" role="listbox">
			{#if flat.length === 0}
				<p class="px-2 py-6 text-center text-sm text-[var(--color-muted)]">No matching actions.</p>
			{/if}
			{#each groups as [group, groupActions] (group)}
				<div>
					<p
						class="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-subtle)]"
					>
						{group}
					</p>
					<div class="space-y-0.5">
						{#each groupActions as action (action.id)}
							{@const index = flat.indexOf(action)}
							<button
								id={`command-${action.id}`}
								type="button"
								role="option"
								aria-selected={index === active}
								class="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm"
								class:bg-[var(--color-panel-raised)]={index === active}
								class:text-[var(--color-text)]={index === active}
								class:text-[var(--color-muted)]={index !== active}
								onmouseenter={() => (active = index)}
								onclick={() => run(action)}
							>
								<span class="truncate">{action.label}</span>
								{#if action.hint}
									<kbd
										class="shrink-0 rounded border border-[var(--color-line)] bg-[var(--color-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-subtle)]"
									>
										{action.hint}
									</kbd>
								{/if}
							</button>
						{/each}
					</div>
				</div>
			{/each}
		</div>

		<p
			class="flex items-center gap-2 border-t border-[var(--color-line)] pt-3 text-[11px] text-[var(--color-subtle)]"
		>
			<CornerDownLeft class="size-3.5" aria-hidden="true" />
			Enter to run · ↑ ↓ to move · Esc to close
		</p>
	</div>
</Modal>
