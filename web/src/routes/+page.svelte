<script lang="ts">
	import { resolve } from '$app/paths';
	import { ArrowRight, BookOpen, CircleAlert, Clock, Wallet } from 'lucide-svelte';
	import AmountText from '$lib/components/AmountText.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import ErrorPanel from '$lib/components/ErrorPanel.svelte';
	import StatusBadge from '$lib/components/StatusBadge.svelte';
	import { formatDate, formatDateRange, formatTimestamp } from '$lib/dates';
	import { transactionsQuery } from '$lib/filters';
	import { primaryAmount } from '$lib/money';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const journal = $derived(data.journal);
	const recent = $derived(data.recent?.items ?? []);
	const roots = $derived(data.accounts.slice(0, 5));

	const stats = $derived([
		{
			label: 'Transactions',
			value: journal?.counts.transactions,
			detail: journal ? `generation ${journal.generation}` : 'API unavailable'
		},
		{
			label: 'Postings',
			value: journal?.counts.postings,
			detail: 'indexed from hledger'
		},
		{
			label: 'Accounts',
			value: journal?.counts.accounts,
			detail: 'from accounts --types'
		},
		{ label: 'Files', value: journal?.counts.files, detail: 'journal + includes' }
	]);

	const quickLinks = $derived.by(() => {
		const links = [
			{
				label: 'All transactions',
				href: resolve('/transactions'),
				detail: 'Newest first'
			},
			{
				label: 'This month',
				href: resolve(`/transactions?${transactionsQuery(data.quick.thisMonth)}`),
				detail: formatDateRange(data.quick.thisMonth.from, data.quick.thisMonth.to)
			},
			{
				label: 'Last 30 days',
				href: resolve(`/transactions?${transactionsQuery(data.quick.last30)}`),
				detail: formatDateRange(data.quick.last30.from, data.quick.last30.to)
			},
			{
				label: 'Pending only',
				href: resolve(`/transactions?${transactionsQuery({ status: 'pending' })}`),
				detail: 'Needs review'
			}
		];
		return links;
	});
</script>

<svelte:head>
	<title>Dashboard · hledger-web</title>
</svelte:head>

<div class="space-y-6">
	<section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
		{#each stats as stat (stat.label)}
			<article class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
				<p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-subtle)]">
					{stat.label}
				</p>
				<p class="tabular mt-2 text-2xl font-semibold">
					{stat.value === undefined ? '—' : stat.value.toLocaleString('en-US')}
				</p>
				<p class="mt-0.5 text-[11px] text-[var(--color-muted)]">{stat.detail}</p>
			</article>
		{/each}
	</section>

	{#if journal?.lastError}
		<ErrorPanel
			title="The journal has a sync error"
			message={`${journal.lastError.message}${journal.lastError.file ? ` (${journal.lastError.file}${journal.lastError.line ? `:${journal.lastError.line}` : ''})` : ''}`}
		>
			{#snippet actions()}
				<a
					href={resolve('/settings')}
					class="rounded-lg border border-[var(--color-line-strong)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--color-panel-raised)]"
				>
					Open settings
				</a>
			{/snippet}
		</ErrorPanel>
	{/if}

	<div class="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
		<section
			class="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)]"
		>
			<div
				class="flex items-center justify-between gap-3 border-b border-[var(--color-line)] px-4 py-3"
			>
				<div>
					<h2 class="text-sm font-semibold tracking-tight">Recent transactions</h2>
					<p class="text-[11px] text-[var(--color-muted)]">Newest eight from the read model.</p>
				</div>
				<a
					href={resolve('/transactions')}
					class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:underline"
				>
					View all
					<ArrowRight class="size-3.5" aria-hidden="true" />
				</a>
			</div>

			{#if data.error}
				<div class="p-4">
					<ErrorPanel title="Recent transactions unavailable" message={data.error} />
				</div>
			{:else if recent.length === 0}
				<div class="p-4">
					<EmptyState
						title="No transactions yet"
						description="Transactions appear here after the journal sync indexes them."
					/>
				</div>
			{:else}
				<ul class="divide-y divide-[var(--color-line)]">
					{#each recent as transaction (transaction.id)}
						{@const amount = primaryAmount(transaction)}
						<li>
							<a
								href={resolve(`/transactions?txn=${encodeURIComponent(transaction.id)}`)}
								class="flex items-center gap-3 px-4 py-2.5 transition hover:bg-[var(--color-panel-hover)]"
							>
								<span class="w-24 shrink-0 text-xs text-[var(--color-muted)]">
									{formatDate(transaction.date)}
								</span>
								<span class="hidden shrink-0 sm:block">
									<StatusBadge status={transaction.status} compact />
								</span>
								<span class="min-w-0 flex-1 truncate text-sm font-medium">
									{transaction.description}
								</span>
								{#if amount}
									<AmountText amount={amount.amount} commodity={amount.commodity} />
								{/if}
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<div class="space-y-5">
			<section class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
				<h2 class="text-sm font-semibold tracking-tight">Quick links</h2>
				<ul class="mt-2 space-y-1">
					{#each quickLinks as link (link.label)}
						<li>
							<a
								href={resolve(link.href as '/transactions')}
								class="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-xs hover:bg-[var(--color-panel-raised)]"
							>
								<span>
									<span class="block font-medium text-[var(--color-text)]">{link.label}</span>
									<span class="block text-[10px] text-[var(--color-muted)]">{link.detail}</span>
								</span>
								<ArrowRight class="size-3.5 text-[var(--color-subtle)]" aria-hidden="true" />
							</a>
						</li>
					{/each}
				</ul>
			</section>

			<section class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
				<h2 class="flex items-center gap-2 text-sm font-semibold tracking-tight">
					<BookOpen class="size-4 text-[var(--color-accent)]" aria-hidden="true" />
					Journal
				</h2>
				{#if journal}
					<dl class="mt-3 space-y-2 text-[11px]">
						<div class="flex justify-between gap-3">
							<dt class="text-[var(--color-muted)]">State</dt>
							<dd class="font-medium">{journal.state}</dd>
						</div>
						<div class="flex justify-between gap-3">
							<dt class="text-[var(--color-muted)]">Last success</dt>
							<dd class="text-right font-medium">{formatTimestamp(journal.lastSuccessAt)}</dd>
						</div>
						<div class="flex justify-between gap-3">
							<dt class="text-[var(--color-muted)]">hledger</dt>
							<dd class="font-mono font-medium">{journal.hledgerVersion ?? 'unknown'}</dd>
						</div>
						<div class="flex justify-between gap-3">
							<dt class="text-[var(--color-muted)]">Journal path</dt>
							<dd class="max-w-[14rem] break-all text-right font-mono text-[10px]">
								{journal.journalPath ?? 'not configured'}
							</dd>
						</div>
					</dl>
				{:else}
					<p class="mt-3 flex items-center gap-2 text-xs text-[var(--color-danger)]">
						<CircleAlert class="size-3.5" aria-hidden="true" />
						Journal status unavailable.
					</p>
				{/if}
			</section>

			{#if roots.length > 0}
				<section class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
					<h2 class="flex items-center gap-2 text-sm font-semibold tracking-tight">
						<Wallet class="size-4 text-[var(--color-accent)]" aria-hidden="true" />
						Top-level accounts
					</h2>
					<ul class="mt-2 space-y-1">
						{#each roots as account (account.name)}
							<li>
								<a
									href={resolve(`/transactions?${transactionsQuery({ account: account.name })}`)}
									class="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--color-panel-raised)]"
								>
									<span class="truncate">{account.name}</span>
									<span class="font-mono text-[9px] uppercase text-[var(--color-subtle)]">
										{account.type ?? '—'}
									</span>
								</a>
							</li>
						{/each}
					</ul>
					<a
						href={resolve('/accounts')}
						class="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:underline"
					>
						All accounts
						<ArrowRight class="size-3.5" aria-hidden="true" />
					</a>
				</section>
			{/if}

			<section class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
				<h2 class="flex items-center gap-2 text-sm font-semibold tracking-tight">
					<Clock class="size-4 text-[var(--color-accent)]" aria-hidden="true" />
					Sync
				</h2>
				<p class="mt-2 text-xs leading-5 text-[var(--color-muted)]">
					The API watches the journal and pushes updates over SSE. This page refreshes after a
					journal change without losing the current URL.
				</p>
				<p class="mt-2 text-[10px] text-[var(--color-subtle)]">
					Last checked {journal ? formatTimestamp(journal.lastSyncAt) : '—'}
				</p>
			</section>
		</div>
	</div>
</div>
