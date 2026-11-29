<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { JournalStatus } from '@hledger-web/contracts';
	import { ArrowLeftRight, BookOpen, Gauge, HelpCircle, Settings, Wallet, X } from 'lucide-svelte';
	import { formatTimestamp } from '$lib/dates';

	interface Props {
		journal: JournalStatus | null;
		apiError: string | null;
		mobileOpen: boolean;
		onclose: () => void;
		onopenhelp?: () => void;
	}

	let { journal, apiError, mobileOpen, onclose, onopenhelp }: Props = $props();

	const links = [
		{ href: '/', label: 'Overview', icon: Gauge, exact: true },
		{ href: '/transactions', label: 'Register', icon: ArrowLeftRight, exact: false },
		{ href: '/accounts', label: 'Accounts', icon: Wallet, exact: false },
		{ href: '/settings', label: 'Settings', icon: Settings, exact: false }
	] as const;

	function isActive(href: string, exact = false): boolean {
		if (exact) return page.url.pathname === href;
		return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
	}
</script>

<aside
	class="fixed inset-y-0 left-0 z-50 flex w-[16.5rem] flex-col border-r border-[var(--color-line)] bg-[var(--color-panel)] transition-transform duration-200 lg:hidden {mobileOpen
		? 'translate-x-0'
		: '-translate-x-full'}"
	aria-label="Application"
>
	<div
		class="flex h-[var(--titlebar-h)] items-center justify-between border-b border-[var(--color-line)] px-3"
	>
		<a href={resolve('/')} class="flex items-center gap-2" aria-label="hledger-web overview">
			<span
				class="grid size-[26px] place-items-center bg-[var(--color-accent)] text-[15px] leading-none text-[var(--color-accent-contrast)]"
			>
				<span class="display -mt-px font-bold">h</span>
			</span>
			<span>
				<span class="display block text-[15px] leading-tight">hledger</span>
				<span class="block text-[9px] font-semibold tracking-[0.1em] text-[var(--color-subtle)]">
					WORKBENCH
				</span>
			</span>
		</a>
		<button type="button" class="icon-btn" aria-label="Close navigation" onclick={onclose}>
			<X class="size-4" aria-hidden="true" />
		</button>
	</div>

	<nav class="space-y-0.5 p-2" aria-label="Primary">
		{#each links as link (link.href)}
			{@const active = isActive(link.href, 'exact' in link ? link.exact : false)}
			<a
				href={resolve(link.href)}
				class="nav-row h-9"
				aria-current={active ? 'page' : undefined}
				onclick={onclose}
			>
				<link.icon class="size-4 shrink-0" aria-hidden="true" />
				<span class="font-medium">{link.label}</span>
			</a>
		{/each}
	</nav>

	<div class="mx-3 mt-2 border-t border-[var(--color-line)] pt-3">
		<p class="section-label">This device</p>
		<div class="mt-2 flex items-center gap-2 text-[11px]">
			<span
				class="size-1.5 rounded-full {apiError
					? 'bg-[var(--color-danger)]'
					: 'bg-[var(--color-ok)]'}"
			></span>
			<span class="text-[var(--color-muted)]">
				{apiError ? 'API unavailable' : 'Journal connected'}
			</span>
		</div>
		{#if journal}
			<dl class="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[11px]">
				<dt class="text-[var(--color-muted)]">Transactions</dt>
				<dd class="amount text-right">{journal.counts.transactions.toLocaleString('en-US')}</dd>
				<dt class="text-[var(--color-muted)]">Postings</dt>
				<dd class="amount text-right">{journal.counts.postings.toLocaleString('en-US')}</dd>
				<dt class="text-[var(--color-muted)]">Accounts</dt>
				<dd class="amount text-right">{journal.counts.accounts.toLocaleString('en-US')}</dd>
			</dl>
		{/if}
	</div>

	<div
		class="mt-auto border-t border-[var(--color-line)] p-3 text-[10.5px] leading-5 text-[var(--color-muted)]"
	>
		<p class="flex items-center gap-1.5 font-semibold text-[var(--color-text)]">
			<BookOpen class="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
			Read-only slice
		</p>
		<p class="mt-1">Your journal stays the source of truth. Browsing and saved views only.</p>
		{#if journal}
			<p class="mt-2 text-[var(--color-subtle)]">
				Synced {formatTimestamp(journal.lastSuccessAt)}
			</p>
		{/if}
		<button
			type="button"
			class="btn-ghost mt-2 w-full justify-start border border-[var(--color-line)]"
			onclick={() => {
				onclose();
				onopenhelp?.();
			}}
		>
			<HelpCircle class="size-3.5" aria-hidden="true" />
			Keyboard shortcuts
		</button>
	</div>
</aside>

<nav
	class="chrome hidden w-[var(--rail-w)] shrink-0 flex-col border-r border-[var(--color-line)] lg:flex"
	aria-label="Activity"
>
	<div class="flex flex-col py-1">
		{#each links as link (link.href)}
			{@const active = isActive(link.href, 'exact' in link ? link.exact : false)}
			<a
				href={resolve(link.href)}
				class="rail-button"
				aria-current={active ? 'page' : undefined}
				title={link.label}
			>
				<link.icon class="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
				<span class="rail-label">{link.label}</span>
			</a>
		{/each}
	</div>

	<div class="mt-auto flex flex-col items-center gap-2 pb-2">
		<button
			type="button"
			class="rail-button h-9"
			aria-label="Keyboard shortcuts"
			title="Keyboard shortcuts (?)"
			onclick={() => onopenhelp?.()}
			data-testid="rail-shortcuts"
		>
			<HelpCircle class="size-[17px]" strokeWidth={1.7} aria-hidden="true" />
		</button>
		<div class="h-px w-6 bg-[var(--color-line)]" aria-hidden="true"></div>
		<span class="pb-1 text-[8.5px] font-semibold tracking-[0.08em] text-[var(--color-subtle)]">
			{journal ? `GEN ${journal.generation}` : 'OFF'}
		</span>
	</div>
</nav>
