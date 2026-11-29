<script lang="ts">
	import type { JournalStatus } from '@hledger-web/contracts';
	import { Keyboard, Menu, Search } from 'lucide-svelte';
	import DateRangeControl from './DateRangeControl.svelte';
	import SyncIndicator from './SyncIndicator.svelte';
	import ThemeToggle from './ThemeToggle.svelte';
	import type { Filters } from '$lib/filters';

	interface Props {
		title: string;
		subtitle?: string;
		filters: Filters;
		journal: JournalStatus | null;
		onmenu: () => void;
		onopenpalette: () => void;
		onopenhelp: () => void;
		ondaterange: (range: { from?: string; to?: string }) => void;
	}

	let { title, subtitle, filters, journal, onmenu, onopenpalette, onopenhelp, ondaterange }: Props =
		$props();
</script>

<header
	class="sticky top-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--color-line)] bg-[var(--color-bg)]/92 px-4 py-3 backdrop-blur sm:px-6"
>
	<button
		type="button"
		class="grid size-9 place-items-center rounded-lg border border-[var(--color-line)] text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] lg:hidden"
		aria-label="Open navigation"
		onclick={onmenu}
	>
		<Menu class="size-4" aria-hidden="true" />
	</button>

	<div class="min-w-0 flex-1">
		<h1 class="truncate text-base font-semibold tracking-tight sm:text-lg">{title}</h1>
		{#if subtitle}
			<p class="truncate text-[11px] text-[var(--color-muted)]">{subtitle}</p>
		{/if}
	</div>

	<div class="flex flex-wrap items-center gap-2">
		<DateRangeControl {filters} onapply={ondaterange} />

		<button
			type="button"
			class="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-panel)] px-2.5 text-xs text-[var(--color-muted)] transition hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
			onclick={onopenpalette}
			aria-label="Global search"
			title="Global search (Ctrl K)"
			data-testid="global-search"
		>
			<Search class="size-3.5" aria-hidden="true" />
			<span class="hidden sm:inline">Search</span>
			<kbd
				class="hidden rounded border border-[var(--color-line)] bg-[var(--color-bg)] px-1 font-mono text-[10px] sm:inline"
			>
				⌘K
			</kbd>
		</button>

		<SyncIndicator {journal} />
		<button
			type="button"
			class="inline-flex size-9 items-center justify-center rounded-lg border border-[var(--color-line)] bg-[var(--color-panel)] text-[var(--color-muted)] transition hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
			aria-label="Keyboard shortcuts"
			title="Keyboard shortcuts (?)"
			onclick={onopenhelp}
			data-testid="shortcuts-button"
		>
			<Keyboard class="size-4" aria-hidden="true" />
		</button>
		<ThemeToggle />
	</div>
</header>
