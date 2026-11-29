<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { JournalStatus } from '@hledger-web/contracts';
	import { HelpCircle, PanelLeft, Search } from 'lucide-svelte';
	import DateRangeControl from './DateRangeControl.svelte';
	import SyncIndicator from './SyncIndicator.svelte';
	import ThemeToggle from './ThemeToggle.svelte';
	import type { Filters } from '$lib/filters';

	interface Props {
		filters: Filters;
		journal: JournalStatus | null;
		onmenu: () => void;
		onopenpalette: () => void;
		onopenhelp: () => void;
		ondaterange: (range: { from?: string; to?: string }) => void;
	}

	let { filters, journal, onmenu, onopenpalette, onopenhelp, ondaterange }: Props = $props();

	const sections = [
		{ id: 'overview', label: 'Overview', href: '/' },
		{ id: 'register', label: 'Register', href: '/transactions' },
		{ id: 'accounts', label: 'Accounts', href: '/accounts' },
		{ id: 'settings', label: 'Settings', href: '/settings' }
	] as const;

	const current = $derived.by(() => {
		const path = page.url.pathname;
		if (path.startsWith('/transactions')) return sections[1];
		if (path.startsWith('/accounts')) return sections[2];
		if (path.startsWith('/settings')) return sections[3];
		return sections[0];
	});
</script>

<header
	class="chrome relative z-30 flex h-[var(--titlebar-h)] shrink-0 items-center gap-2 border-b border-[var(--color-line)] px-2 sm:px-3"
>
	<button type="button" class="icon-btn lg:hidden" aria-label="Open navigation" onclick={onmenu}>
		<PanelLeft class="size-4" aria-hidden="true" />
	</button>

	<a
		href={resolve('/')}
		class="flex shrink-0 items-center gap-2 pr-1"
		aria-label="hledger-web overview"
	>
		<span
			class="grid size-[26px] place-items-center bg-[var(--color-accent)] text-[15px] leading-none text-[var(--color-accent-contrast)]"
			aria-hidden="true"
		>
			<span class="display -mt-px font-bold">h</span>
		</span>
		<span class="hidden items-baseline gap-1.5 sm:flex">
			<span class="display text-[15px] leading-none">hledger</span>
			<span class="text-[9.5px] font-semibold tracking-[0.08em] text-[var(--color-subtle)]">
				WORKBENCH
			</span>
		</span>
	</a>

	<span class="hidden h-4 w-px bg-[var(--color-line)] sm:block" aria-hidden="true"></span>

	<nav class="hidden min-w-0 items-center gap-0.5 md:flex" aria-label="Breadcrumb">
		{#each sections as section (section.id)}
			{#if section.id === current.id}
				<span
					class="rounded-[2px] bg-[var(--color-accent-soft)] px-1.5 py-0.5 text-[11.5px] font-semibold text-[var(--color-accent)]"
				>
					{section.label}
				</span>
			{:else}
				<a
					href={resolve(section.href)}
					class="rounded px-1.5 py-0.5 text-[11.5px] text-[var(--color-subtle)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
				>
					{section.label}
				</a>
			{/if}
			{#if section.id !== 'settings'}
				<span class="text-[9px] text-[var(--color-line-strong)]" aria-hidden="true">/</span>
			{/if}
		{/each}
	</nav>

	<div class="flex min-w-0 flex-1 justify-center px-1 sm:px-3">
		<button
			type="button"
			class="group flex h-[28px] w-full max-w-[34rem] items-center gap-2 border border-[var(--color-line)] bg-[var(--color-bg)] px-2.5 text-left text-[11.5px] text-[var(--color-subtle)] hover:border-[var(--color-line-strong)] hover:bg-[var(--color-panel)] hover:text-[var(--color-muted)]"
			onclick={onopenpalette}
			aria-label="Global search"
			title="Search or jump to (Ctrl K)"
			data-testid="global-search"
		>
			<Search class="size-3.5 shrink-0" aria-hidden="true" />
			<span class="min-w-0 flex-1 truncate">
				<span class="hidden sm:inline">Search transactions, accounts, or run a command…</span>
				<span class="sm:hidden">Search…</span>
			</span>
			<kbd class="kbd hidden sm:inline-flex">Ctrl K</kbd>
		</button>
	</div>

	<div class="flex shrink-0 items-center gap-1">
		<DateRangeControl {filters} onapply={ondaterange} />

		<div class="hidden sm:block">
			<SyncIndicator {journal} compact />
		</div>

		<button
			type="button"
			class="icon-btn hidden sm:inline-flex"
			aria-label="Keyboard shortcuts"
			title="Keyboard shortcuts (?)"
			onclick={onopenhelp}
			data-testid="shortcuts-button"
		>
			<HelpCircle class="size-4" aria-hidden="true" />
		</button>
		<ThemeToggle />
	</div>
</header>
