<script lang="ts">
	import { browser } from '$app/env';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		JournalStatusEvent,
		JournalUpdatedEvent,
		type JournalStatus
	} from '@hledger-web/contracts';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import AppSidebar from '$lib/components/AppSidebar.svelte';
	import CommandPalette from '$lib/components/CommandPalette.svelte';
	import ShortcutHelp from '$lib/components/ShortcutHelp.svelte';
	import StatusBar from '$lib/components/StatusBar.svelte';
	import TopBar from '$lib/components/TopBar.svelte';
	import { parseFilters, transactionsQuery, type Filters } from '$lib/filters';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	let mobileOpen = $state(false);
	let hydrated = $state(false);
	let paletteOpen = $state(false);
	let helpOpen = $state(false);
	let liveJournal = $state<JournalStatus | null>(null);
	let refreshNotice = $state<string | null>(null);
	let refreshing = $state(false);
	let gPending = false;
	let gTimer: ReturnType<typeof setTimeout> | null = null;
	let noticeTimer: ReturnType<typeof setTimeout> | null = null;
	let latestGeneration = 0;

	const journal = $derived(liveJournal ?? data.journal);
	const currentFilters = $derived.by<Filters>(() => {
		const parsed = parseFilters(page.url.searchParams);
		return parsed.ok ? parsed.filters : {};
	});
	const title = $derived.by(() => {
		if (page.url.pathname.startsWith('/transactions')) return 'Register';
		if (page.url.pathname.startsWith('/accounts')) return 'Chart of accounts';
		if (page.url.pathname.startsWith('/settings')) return 'Settings';
		return 'Overview';
	});

	$effect(() => {
		hydrated = true;
		latestGeneration = data.journal?.generation ?? latestGeneration;
	});

	$effect(() => {
		void page.url.pathname;
		mobileOpen = false;
	});

	$effect(() => {
		if (!browser) return;
		const onKeydown = (event: KeyboardEvent) => {
			const target = event.target;
			const editing =
				target instanceof HTMLElement &&
				(target.tagName === 'INPUT' ||
					target.tagName === 'TEXTAREA' ||
					target.tagName === 'SELECT' ||
					target.isContentEditable);

			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
				event.preventDefault();
				paletteOpen = true;
				return;
			}

			if (editing || event.metaKey || event.ctrlKey || event.altKey) return;

			if (event.key === '?') {
				event.preventDefault();
				helpOpen = true;
				return;
			}

			if (gPending) {
				gPending = false;
				if (gTimer) clearTimeout(gTimer);
				if (event.key === 'd') {
					event.preventDefault();
					void goto(resolve('/'));
				} else if (event.key === 't') {
					event.preventDefault();
					void goto(resolve('/transactions'));
				} else if (event.key === 'a') {
					event.preventDefault();
					void goto(resolve('/accounts'));
				} else if (event.key === 's') {
					event.preventDefault();
					void goto(resolve('/settings'));
				}
				return;
			}

			if (event.key === 'g') {
				gPending = true;
				if (gTimer) clearTimeout(gTimer);
				gTimer = setTimeout(() => {
					gPending = false;
				}, 800);
			}
		};
		window.addEventListener('keydown', onKeydown);
		return () => {
			window.removeEventListener('keydown', onKeydown);
			if (gTimer) clearTimeout(gTimer);
		};
	});

	$effect(() => {
		if (!browser || typeof EventSource === 'undefined') return;
		const source = new EventSource('/api/v1/events');

		const onStatus = (event: MessageEvent<string>) => {
			try {
				const parsed = JournalStatusEvent.safeParse(JSON.parse(event.data));
				if (parsed.success) liveJournal = parsed.data.status;
			} catch {
				// Ignore malformed events; the API contract is validated elsewhere.
			}
		};

		const onUpdated = (event: MessageEvent<string>) => {
			try {
				const parsed = JournalUpdatedEvent.safeParse(JSON.parse(event.data));
				if (!parsed.success) return;
				if (parsed.data.generation === latestGeneration) return;
				if (refreshing) return;
				refreshing = true;
				refreshNotice = 'Journal updated — refreshing without changing your filters…';
				void invalidateAll()
					.then(() => {
						refreshNotice = 'Journal refreshed.';
					})
					.catch(() => {
						refreshNotice = 'The journal changed, but refreshing failed. Try loading again.';
					})
					.finally(() => {
						refreshing = false;
						if (noticeTimer) clearTimeout(noticeTimer);
						noticeTimer = setTimeout(() => {
							refreshNotice = null;
						}, 3000);
					});
			} catch {
				// Ignore malformed events.
			}
		};

		source.addEventListener('journal:status', (event) => onStatus(event as MessageEvent<string>));
		source.addEventListener('journal:updated', (event) => onUpdated(event as MessageEvent<string>));
		return () => {
			source.close();
			if (noticeTimer) clearTimeout(noticeTimer);
		};
	});

	function applyDateRange(range: { from?: string; to?: string }) {
		const next: Filters = { ...currentFilters, ...range, cursor: undefined };
		void goto(resolve(`/transactions?${transactionsQuery(next)}`));
	}

	function focusSearch() {
		const focus = () => {
			const input = document.getElementById('txn-search');
			if (input instanceof HTMLInputElement) {
				input.focus();
				input.select();
			}
		};
		if (page.url.pathname.startsWith('/transactions')) {
			focus();
			return;
		}
		void goto(resolve('/transactions')).then(() => {
			window.setTimeout(focus, 0);
		});
	}
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>{title} · hledger-web</title>
	<meta
		name="description"
		content="A self-hosted ledger workbench for hledger with a fast register, chart of accounts, and saved views."
	/>
</svelte:head>

<a href="#main-content" class="skip-link">Skip to main content</a>

<div class="flex h-dvh flex-col overflow-hidden bg-[var(--color-bg)]" data-hydrated={hydrated}>
	{#if mobileOpen}
		<button
			type="button"
			class="fixed inset-0 z-40 bg-black/45 lg:hidden"
			aria-label="Close navigation"
			onclick={() => (mobileOpen = false)}
		></button>
	{/if}

	<TopBar
		filters={currentFilters}
		{journal}
		onmenu={() => (mobileOpen = true)}
		onopenpalette={() => (paletteOpen = true)}
		onopenhelp={() => (helpOpen = true)}
		ondaterange={applyDateRange}
	/>

	{#if data.apiError}
		<div
			class="flex h-7 shrink-0 items-center gap-2 border-b border-[var(--color-danger)]/30 bg-[var(--color-danger-soft)] px-3 text-[11px] text-[var(--color-danger)]"
			role="alert"
		>
			<span class="size-1.5 rounded-full bg-current"></span>
			<span class="truncate">
				API problem: {data.apiError}. The shell is still usable; cached page data may be stale.
			</span>
		</div>
	{/if}

	{#if refreshNotice}
		<div
			class="flex h-7 shrink-0 items-center gap-2 border-b border-[var(--color-line)] bg-[var(--color-panel-raised)] px-3 text-[11px] text-[var(--color-muted)]"
			role="status"
			aria-live="polite"
		>
			<span class="size-1.5 rounded-full bg-[var(--color-accent)]"></span>
			{refreshNotice}
		</div>
	{/if}

	<div class="flex min-h-0 flex-1">
		<AppSidebar
			{journal}
			apiError={data.apiError}
			{mobileOpen}
			onclose={() => (mobileOpen = false)}
			onopenhelp={() => (helpOpen = true)}
		/>

		<main id="main-content" class="min-h-0 min-w-0 flex-1 overflow-hidden">
			{@render children()}
		</main>
	</div>

	<StatusBar
		{journal}
		onopenhelp={() => (helpOpen = true)}
		onopenpalette={() => (paletteOpen = true)}
	/>
</div>

<CommandPalette
	open={paletteOpen}
	savedViews={data.savedViews}
	onclose={() => (paletteOpen = false)}
	onfocussearch={focusSearch}
	onopenhelp={() => (helpOpen = true)}
/>

<ShortcutHelp open={helpOpen} onclose={() => (helpOpen = false)} />
