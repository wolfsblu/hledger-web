<script lang="ts">
	import { resolve } from '$app/paths';
	import type { AccountTreeNode } from '@hledger-web/contracts';
	import { ArrowRight, BookOpen, CircleAlert, Clock3, Layers, RefreshCw } from 'lucide-svelte';
	import AmountText from '$lib/components/AmountText.svelte';
	import AccountGlyph from '$lib/components/AccountGlyph.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import ErrorPanel from '$lib/components/ErrorPanel.svelte';
	import StatusBadge from '$lib/components/StatusBadge.svelte';
	import { formatDate, formatDateRange, formatTimestamp, weekdayShort } from '$lib/dates';
	import { transactionsQuery } from '$lib/filters';
	import { primaryAmount } from '$lib/money';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const journal = $derived(data.journal);
	const recent = $derived(data.recent?.items.slice(0, 12) ?? []);
	const roots = $derived(data.accounts.slice(0, 6));

	const metrics = $derived([
		{
			label: 'Transactions',
			value: journal?.counts.transactions,
			detail: journal ? `generation ${journal.generation}` : 'API unavailable'
		},
		{
			label: 'Postings',
			value: journal?.counts.postings,
			detail: 'indexed lines'
		},
		{
			label: 'Accounts',
			value: journal?.counts.accounts,
			detail: 'chart of accounts'
		},
		{ label: 'Journal files', value: journal?.counts.files, detail: 'journal + includes' },
		{
			label: 'Expense outflow',
			value: null,
			detail: 'recent 100 entries',
			amount: data.outflowTotal
		}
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
				label: 'Pending review',
				href: resolve(`/transactions?${transactionsQuery({ status: 'pending' })}`),
				detail: 'Needs attention'
			}
		];
		return links;
	});

	function countLeaves(node: AccountTreeNode): number {
		if (node.children.length === 0) return 1;
		return node.children.reduce((total, child) => total + countLeaves(child), 0);
	}

	function shortName(name: string): string {
		const parts = name.split(':');
		return parts[parts.length - 1] ?? name;
	}
</script>

<svelte:head>
	<title>Overview · hledger-web</title>
</svelte:head>

<div class="flex h-full min-h-0 flex-col">
	<div
		class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--color-line)] bg-[var(--color-bg)] px-3 py-2"
	>
		<div class="flex items-baseline gap-2">
			<h1 class="text-[17px] font-semibold leading-5 tracking-tight">Overview</h1>
			<span class="hidden text-[10.5px] text-[var(--color-muted)] sm:inline">
				Ledger at a glance
			</span>
		</div>
		<div class="ml-auto flex items-center gap-1.5">
			{#if journal}
				<span class="hidden items-center gap-1 text-[10px] text-[var(--color-subtle)] md:flex">
					<Clock3 class="size-3" aria-hidden="true" />
					Last sync {formatTimestamp(journal.lastSyncAt)}
				</span>
			{/if}
			<a href={resolve('/accounts')} class="btn h-8">Chart of accounts</a>
			<a href={resolve('/transactions')} class="btn-primary h-8">
				Open register
				<ArrowRight class="size-3" aria-hidden="true" />
			</a>
		</div>
	</div>

	<div class="min-h-0 flex-1 overflow-y-auto p-1.5">
		<div class="space-y-1.5">
			{#if journal?.lastError}
				<ErrorPanel
					title="The journal has a sync error"
					message={`${journal.lastError.message}${journal.lastError.file ? ` (${journal.lastError.file}${journal.lastError.line ? `:${journal.lastError.line}` : ''})` : ''}`}
				>
					{#snippet actions()}
						<a href={resolve('/settings')} class="btn">Open settings</a>
					{/snippet}
				</ErrorPanel>
			{/if}

			<section
				class="grid grid-cols-2 divide-x divide-y divide-[var(--color-line)] border border-[var(--color-line)] bg-[var(--color-panel)] sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0"
				aria-label="Journal totals"
			>
				{#each metrics as metric, index (metric.label)}
					<div
						class="min-w-0 px-3 py-2.5 {index === metrics.length - 1
							? 'col-span-2 sm:col-span-2 lg:col-span-1'
							: ''}"
					>
						<p class="section-label">{metric.label}</p>
						{#if 'amount' in metric && metric.amount}
							<p class="amount mt-0.5 truncate text-[24px] leading-none font-medium">
								<AmountText
									amount={metric.amount.amount}
									commodity={metric.amount.commodity}
									signed={false}
									tone="brass"
									class="text-[24px]"
								/>
							</p>
						{:else}
							<p class="amount mt-0.5 text-[26px] leading-none font-medium">
								{metric.value === null || metric.value === undefined
									? '—'
									: metric.value.toLocaleString('en-US')}
							</p>
						{/if}
						<p class="mt-1 text-[10px] text-[var(--color-subtle)]">{metric.detail}</p>
					</div>
				{/each}
			</section>

			<div class="grid gap-1.5 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,1fr)]">
				<div class="flex min-w-0 flex-col gap-1.5">
					<section
						class="flex min-h-0 flex-col overflow-hidden border border-[var(--color-line)] bg-[var(--color-panel)]"
					>
						<div
							class="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3"
						>
							<div class="flex items-baseline gap-2">
								<h2 class="text-[12px] font-semibold">Recent transactions</h2>
								<span class="text-[10px] text-[var(--color-subtle)]">newest 12</span>
							</div>
							<a
								href={resolve('/transactions')}
								class="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--color-accent)] hover:underline"
							>
								View register
								<ArrowRight class="size-3" aria-hidden="true" />
							</a>
						</div>

						{#if data.error}
							<div class="p-3">
								<ErrorPanel title="Recent transactions unavailable" message={data.error} />
							</div>
						{:else if recent.length === 0}
							<div class="p-3">
								<EmptyState
									title="No transactions yet"
									description="Transactions appear here after the sync indexes the journal."
								/>
							</div>
						{:else}
							<div
								class="hidden h-[24px] shrink-0 items-center gap-2 border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3 text-[9px] font-semibold text-[var(--color-subtle)] sm:grid sm:grid-cols-[5.25rem_5rem_minmax(0,1fr)_8rem]"
							>
								<span>Date</span>
								<span>Status</span>
								<span>Description</span>
								<span class="text-right">Amount</span>
							</div>
							<ul class="divide-y divide-[var(--color-line)]/70">
								{#each recent as transaction (transaction.id)}
									{@const amount = primaryAmount(transaction)}
									<li>
										<a
											href={resolve(`/transactions?txn=${encodeURIComponent(transaction.id)}`)}
											class="grid grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-2 px-3 py-2 text-[12px] transition-colors hover:bg-[var(--color-panel-hover)] sm:grid-cols-[5.25rem_5rem_minmax(0,1fr)_8rem]"
										>
											<span class="hidden min-w-0 sm:block">
												<span class="block truncate text-[10.5px] font-medium">
													{formatDate(transaction.date)}
												</span>
												<span class="block text-[9px] text-[var(--color-subtle)]">
													{weekdayShort(transaction.date)}
												</span>
											</span>
											<span class="hidden min-w-0 sm:block">
												<StatusBadge status={transaction.status} compact />
											</span>
											<span class="min-w-0">
												<span class="block truncate font-medium">{transaction.description}</span>
												<span class="block truncate text-[10px] text-[var(--color-muted)]">
													{#if transaction.payee && transaction.payee !== transaction.description}
														{transaction.payee}
													{:else}
														{transaction.postings.length} postings
													{/if}
													<span class="text-[var(--color-subtle)]">
														· {shortName(transaction.postings[0]?.account ?? '')}
													</span>
												</span>
											</span>
											<span class="flex justify-end">
												{#if amount}
													<AmountText
														amount={amount.amount}
														commodity={amount.commodity}
														class="text-[11.5px]"
													/>
												{/if}
											</span>
										</a>
									</li>
								{/each}
							</ul>
							<div
								class="mt-auto flex items-center justify-between gap-2 border-t border-[var(--color-line)] bg-[var(--color-chrome)] px-3 py-1.5 text-[10px] text-[var(--color-subtle)]"
							>
								<span>
									{journal?.counts.transactions.toLocaleString('en-US') ?? '—'} indexed entries
								</span>
								<span class="hidden sm:inline">Exact decimal amounts from hledger</span>
							</div>
						{/if}
					</section>

					<section class="border border-[var(--color-line)] bg-[var(--color-panel)] p-2">
						<div class="flex items-center justify-between gap-2 px-1 pb-1">
							<h2 class="text-[11px] font-semibold">Jump to</h2>
							<RefreshCw class="size-3 text-[var(--color-subtle)]" aria-hidden="true" />
						</div>
						<div class="grid grid-cols-2 gap-1 sm:grid-cols-4">
							{#each quickLinks as link (link.label)}
								<a
									href={resolve(link.href as '/transactions')}
									class="border border-[var(--color-line)] px-2 py-1.5 text-[10.5px] hover:border-[var(--color-line-strong)] hover:bg-[var(--color-panel-raised)]"
								>
									<span class="block truncate font-medium text-[var(--color-text)]">
										{link.label}
									</span>
									<span class="block truncate text-[9px] text-[var(--color-subtle)]">
										{link.detail}
									</span>
								</a>
							{/each}
						</div>
					</section>
				</div>

				<div class="flex min-w-0 flex-col gap-1.5">
					<section
						class="overflow-hidden border border-[var(--color-line)] bg-[var(--color-panel)]"
					>
						<div
							class="flex h-9 items-center justify-between gap-2 border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3"
						>
							<div class="flex items-baseline gap-2">
								<h2 class="text-[12px] font-semibold">Outflow by account</h2>
								<span class="text-[10px] text-[var(--color-subtle)]">share of recent 100</span>
							</div>
							<Layers class="size-3.5 text-[var(--color-subtle)]" aria-hidden="true" />
						</div>
						{#if data.outflows.length === 0}
							<p class="px-3 py-4 text-[11px] text-[var(--color-muted)]">
								No expense postings in the loaded window.
							</p>
						{:else}
							<ul class="divide-y divide-[var(--color-line)]/60">
								{#each data.outflows as row (row.account + row.commodity)}
									<li class="px-3 py-2">
										<div class="flex items-baseline justify-between gap-2">
											<a
												href={resolve(
													`/transactions?${transactionsQuery({ account: row.account })}`
												)}
												class="min-w-0 truncate font-mono text-[10.5px] hover:text-[var(--color-accent)] hover:underline"
												title={row.account}
											>
												{shortName(row.account)}
											</a>
											<span class="amount shrink-0 text-[11px]">
												<AmountText
													amount={row.amount}
													commodity={row.commodity}
													signed={false}
													tone="brass"
												/>
											</span>
										</div>
										<div class="mt-1 flex items-center gap-2">
											<span class="h-1 flex-1 bg-[var(--color-panel-raised)]">
												<span
													class="block h-full bg-[var(--color-brass)]"
													style={`width: ${Math.max(4, row.share)}%`}
												></span>
											</span>
											<span
												class="w-14 shrink-0 text-right text-[9.5px] text-[var(--color-subtle)]"
											>
												{row.count} lines
											</span>
										</div>
									</li>
								{/each}
							</ul>
						{/if}
					</section>

					<section
						class="overflow-hidden border border-[var(--color-line)] bg-[var(--color-panel)]"
					>
						<div
							class="flex h-9 items-center justify-between gap-2 border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3"
						>
							<h2 class="text-[12px] font-semibold">Chart of accounts</h2>
							<a
								href={resolve('/accounts')}
								class="text-[10px] font-semibold text-[var(--color-accent)] hover:underline"
							>
								All accounts
							</a>
						</div>
						{#if roots.length === 0}
							<p class="px-3 py-4 text-[11px] text-[var(--color-muted)]">No accounts indexed.</p>
						{:else}
							<ul class="divide-y divide-[var(--color-line)]/60">
								{#each roots as account (account.name)}
									<li>
										<a
											href={resolve(
												`/transactions?${transactionsQuery({ account: account.name })}`
											)}
											class="flex items-center gap-2 px-3 py-1.5 text-[11.5px] hover:bg-[var(--color-panel-hover)]"
										>
											<AccountGlyph type={account.type} />
											<span class="min-w-0 flex-1 truncate">{shortName(account.name)}</span>
											<span class="shrink-0 text-[9.5px] text-[var(--color-subtle)]">
												{countLeaves(account)}
												{countLeaves(account) === 1 ? 'leaf' : 'leaves'}
											</span>
										</a>
									</li>
								{/each}
							</ul>
						{/if}
					</section>

					<section
						class="overflow-hidden border border-[var(--color-line)] bg-[var(--color-panel)]"
					>
						<div
							class="flex h-9 items-center gap-2 border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3"
						>
							<BookOpen class="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
							<h2 class="text-[12px] font-semibold">Journal</h2>
							<span class="ml-auto text-[10px] text-[var(--color-subtle)]">
								{journal?.state ?? 'offline'}
							</span>
						</div>
						{#if journal}
							<dl class="divide-y divide-[var(--color-line)]/60 px-3 text-[10.5px]">
								<div class="flex items-center justify-between gap-3 py-1.5">
									<dt class="text-[var(--color-muted)]">hledger</dt>
									<dd class="mono text-[10px]">{journal.hledgerVersion ?? 'unknown'}</dd>
								</div>
								<div class="flex items-center justify-between gap-3 py-1.5">
									<dt class="text-[var(--color-muted)]">Last success</dt>
									<dd class="text-right">{formatTimestamp(journal.lastSuccessAt)}</dd>
								</div>
								<div class="flex items-center justify-between gap-3 py-1.5">
									<dt class="text-[var(--color-muted)]">Sync duration</dt>
									<dd class="amount">
										{journal.sync.lastDurationMs === null
											? '—'
											: `${journal.sync.lastDurationMs} ms`}
									</dd>
								</div>
								<div class="flex items-start justify-between gap-3 py-1.5">
									<dt class="shrink-0 text-[var(--color-muted)]">Path</dt>
									<dd class="min-w-0 break-all text-right font-mono text-[9.5px]">
										{journal.journalPath ?? 'not configured'}
									</dd>
								</div>
							</dl>
						{:else}
							<p class="flex items-center gap-2 px-3 py-3 text-[11px] text-[var(--color-danger)]">
								<CircleAlert class="size-3.5" aria-hidden="true" />
								Journal status unavailable.
							</p>
						{/if}
					</section>
				</div>
			</div>
		</div>
	</div>
</div>
