<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { JournalStatus } from '@hledger-web/contracts';
	import { ArrowLeftRight, BookOpen, LayoutDashboard, Settings, Wallet } from 'lucide-svelte';

	interface Props {
		journal: JournalStatus | null;
		apiError: string | null;
		mobileOpen: boolean;
		onclose: () => void;
	}

	let { journal, apiError, mobileOpen, onclose }: Props = $props();

	const links = [
		{ href: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
		{ href: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
		{ href: '/accounts', label: 'Accounts', icon: Wallet },
		{ href: '/settings', label: 'Settings', icon: Settings }
	] as const;

	function isActive(href: string, exact = false): boolean {
		if (exact) return page.url.pathname === href;
		return page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
	}
</script>

<aside
	class="fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[var(--color-line)] bg-[var(--color-panel)] transition-transform duration-200 lg:static lg:z-auto lg:w-64 lg:translate-x-0 {mobileOpen
		? ''
		: '-translate-x-full'}"
	aria-label="Application"
>
	<div class="flex items-center justify-between px-5 py-5">
		<a href={resolve('/')} class="flex items-center gap-3" aria-label="hledger-web dashboard">
			<span
				class="grid size-9 place-items-center rounded-xl bg-[var(--color-accent)] text-sm font-black text-[var(--color-accent-contrast)]"
			>
				h
			</span>
			<span>
				<span class="block text-sm font-semibold tracking-tight">hledger-web</span>
				<span class="block text-[10px] uppercase tracking-[0.18em] text-[var(--color-muted)]">
					Ledger console
				</span>
			</span>
		</a>
		<button
			type="button"
			class="rounded-lg p-2 text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] lg:hidden"
			aria-label="Close navigation"
			onclick={onclose}
		>
			<svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M18 6 6 18M6 6l12 12" />
			</svg>
		</button>
	</div>

	<nav class="mt-2 space-y-1 px-3 text-sm" aria-label="Primary">
		{#each links as link (link.href)}
			{@const active = isActive(link.href, 'exact' in link ? link.exact : false)}
			<a
				href={resolve(link.href)}
				class="flex items-center gap-3 rounded-lg px-3 py-2 font-medium transition {active
					? 'bg-[var(--color-panel-raised)] text-[var(--color-accent)]'
					: 'text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]'}"
				aria-current={active ? 'page' : undefined}
				onclick={onclose}
			>
				<link.icon class="size-4" aria-hidden="true" />
				<span>{link.label}</span>
			</a>
		{/each}
	</nav>

	<div class="mx-3 mt-4 rounded-xl border border-[var(--color-line)] p-3 text-xs leading-5">
		<div class="flex items-center gap-2">
			<BookOpen class="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
			<p class="font-medium text-[var(--color-text)]">Read-only slice</p>
		</div>
		<p class="mt-1 text-[var(--color-muted)]">
			Your journal remains the source of truth. Browsing and saved views only.
		</p>
	</div>

	<div class="mt-auto space-y-3 px-5 py-5 text-[11px] leading-5 text-[var(--color-muted)]">
		{#if apiError}
			<p class="rounded-lg bg-[var(--color-danger-soft)] px-2 py-1.5 text-[var(--color-danger)]">
				API problem
			</p>
		{:else if journal}
			<dl class="grid grid-cols-2 gap-x-2 gap-y-1">
				<dt>Transactions</dt>
				<dd class="tabular text-right text-[var(--color-text)]">
					{journal.counts.transactions.toLocaleString('en-US')}
				</dd>
				<dt>Postings</dt>
				<dd class="tabular text-right text-[var(--color-text)]">
					{journal.counts.postings.toLocaleString('en-US')}
				</dd>
				<dt>Accounts</dt>
				<dd class="tabular text-right text-[var(--color-text)]">
					{journal.counts.accounts.toLocaleString('en-US')}
				</dd>
			</dl>
		{/if}
		<p class="border-t border-[var(--color-line)] pt-3">WI-3 · transaction browsing</p>
	</div>
</aside>
