<script lang="ts">
	import { resolve } from '$app/paths';
	import { CircleAlert, Database, FileText, RefreshCw, Save } from 'lucide-svelte';
	import ThemeSettings from '$lib/components/ThemeSettings.svelte';
	import { formatTimestamp } from '$lib/dates';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const journal = $derived(data.journal);
</script>

<svelte:head>
	<title>Settings · hledger-web</title>
</svelte:head>

<div class="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,1fr)]">
	<div class="space-y-5">
		<section class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
			<h2 class="flex items-center gap-2 text-sm font-semibold tracking-tight">
				<Database class="size-4 text-[var(--color-accent)]" aria-hidden="true" />
				Journal status
			</h2>

			{#if journal}
				<dl class="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
					<div class="flex justify-between gap-3 border-b border-[var(--color-line)]/60 py-1">
						<dt class="text-[var(--color-muted)]">State</dt>
						<dd class="font-medium">{journal.state}</dd>
					</div>
					<div class="flex justify-between gap-3 border-b border-[var(--color-line)]/60 py-1">
						<dt class="text-[var(--color-muted)]">Generation</dt>
						<dd class="tabular font-medium">{journal.generation}</dd>
					</div>
					<div class="flex justify-between gap-3 border-b border-[var(--color-line)]/60 py-1">
						<dt class="text-[var(--color-muted)]">Last sync</dt>
						<dd class="text-right font-medium">{formatTimestamp(journal.lastSyncAt)}</dd>
					</div>
					<div class="flex justify-between gap-3 border-b border-[var(--color-line)]/60 py-1">
						<dt class="text-[var(--color-muted)]">Last success</dt>
						<dd class="text-right font-medium">{formatTimestamp(journal.lastSuccessAt)}</dd>
					</div>
					<div class="flex justify-between gap-3 border-b border-[var(--color-line)]/60 py-1">
						<dt class="text-[var(--color-muted)]">hledger</dt>
						<dd class="font-mono font-medium">{journal.hledgerVersion ?? 'unknown'}</dd>
					</div>
					<div class="flex justify-between gap-3 border-b border-[var(--color-line)]/60 py-1">
						<dt class="text-[var(--color-muted)]">Sync duration</dt>
						<dd class="tabular font-medium">
							{journal.sync.lastDurationMs === null ? '—' : `${journal.sync.lastDurationMs} ms`}
						</dd>
					</div>
				</dl>

				<div class="mt-3 rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] p-3">
					<p
						class="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-subtle)]"
					>
						<FileText class="size-3" aria-hidden="true" />
						Journal path
					</p>
					<p class="mt-1 break-all font-mono text-[11px] text-[var(--color-muted)]">
						{journal.journalPath ?? 'not configured'}
					</p>
				</div>

				<div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
					{#each [['Transactions', journal.counts.transactions], ['Postings', journal.counts.postings], ['Accounts', journal.counts.accounts], ['Files', journal.counts.files]] as [label, value] (label)}
						<div class="rounded-lg border border-[var(--color-line)] p-2">
							<p class="text-[10px] text-[var(--color-muted)]">{label}</p>
							<p class="tabular text-sm font-semibold">{value.toLocaleString('en-US')}</p>
						</div>
					{/each}
				</div>

				{#if journal.lastError}
					<div
						class="mt-3 rounded-lg bg-[var(--color-danger-soft)] p-3 text-xs text-[var(--color-danger)]"
					>
						<p class="flex items-center gap-1.5 font-semibold">
							<CircleAlert class="size-3.5" aria-hidden="true" />
							Last sync error
						</p>
						<p class="mt-1 break-words">{journal.lastError.message}</p>
						{#if journal.lastError.file}
							<p class="mt-1 font-mono text-[10px]">
								{journal.lastError.file}{journal.lastError.line ? `:${journal.lastError.line}` : ''}
							</p>
						{/if}
					</div>
				{/if}
			{:else}
				<div
					class="mt-3 rounded-lg bg-[var(--color-danger-soft)] p-3 text-xs text-[var(--color-danger)]"
				>
					<p class="flex items-center gap-1.5 font-semibold">
						<CircleAlert class="size-3.5" aria-hidden="true" />
						Journal status unavailable
					</p>
					{#if data.apiError}<p class="mt-1">{data.apiError}</p>{/if}
				</div>
			{/if}
		</section>

		<ThemeSettings />
	</div>

	<div class="space-y-5">
		<section class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
			<h2 class="flex items-center gap-2 text-sm font-semibold tracking-tight">
				<Save class="size-4 text-[var(--color-accent)]" aria-hidden="true" />
				Saved views
			</h2>
			{#if data.savedViews.length === 0}
				<p class="mt-2 text-xs leading-5 text-[var(--color-muted)]">
					No saved views. Set filters on the transactions page and use “Saved views → Save current
					filters”.
				</p>
			{:else}
				<ul class="mt-2 space-y-1">
					{#each data.savedViews as view (view.id)}
						<li class="flex items-center justify-between gap-2 rounded-lg px-1 py-1 text-xs">
							<span class="min-w-0 truncate">{view.name}</span>
							<span class="shrink-0 text-[10px] text-[var(--color-subtle)]">{view.sort}</span>
						</li>
					{/each}
				</ul>
			{/if}
			<a
				href={resolve('/transactions')}
				class="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:underline"
			>
				<RefreshCw class="size-3.5" aria-hidden="true" />
				Open transactions
			</a>
		</section>

		<section class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
			<h2 class="text-sm font-semibold tracking-tight">About this slice</h2>
			<p class="mt-2 text-xs leading-5 text-[var(--color-muted)]">
				WI-3 is a read-only transaction browser. The journal is never written from this UI; the
				Postgres index is rebuildable and saved views live in app state.
			</p>
			<dl class="mt-3 space-y-1.5 text-[11px]">
				<div class="flex justify-between gap-3">
					<dt class="text-[var(--color-muted)]">API</dt>
					<dd>{data.journal ? 'connected' : 'unavailable'}</dd>
				</div>
				<div class="flex justify-between gap-3">
					<dt class="text-[var(--color-muted)]">Accounts loaded</dt>
					<dd class="tabular">{data.accounts.length}</dd>
				</div>
				<div class="flex justify-between gap-3">
					<dt class="text-[var(--color-muted)]">Commodities</dt>
					<dd class="tabular">{data.meta.commodities.length}</dd>
				</div>
			</dl>
		</section>
	</div>
</div>
