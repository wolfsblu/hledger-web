<script lang="ts">
	import { resolve } from '$app/paths';
	import { CircleAlert, Database, FileText, Info, RefreshCw, Save } from 'lucide-svelte';
	import ThemeSettings from '$lib/components/ThemeSettings.svelte';
	import { formatTimestamp } from '$lib/dates';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const journal = $derived(data.journal);
	const sections = [
		{ id: 'journal', label: 'Journal' },
		{ id: 'appearance', label: 'Appearance' },
		{ id: 'views', label: 'Saved views' },
		{ id: 'about', label: 'About' }
	];
</script>

<svelte:head>
	<title>Settings · hledger-web</title>
</svelte:head>

<div class="flex h-full min-h-0 flex-col">
	<div
		class="flex shrink-0 items-center gap-3 border-b border-[var(--color-line)] bg-[var(--color-bg)] px-3 py-2"
	>
		<div class="flex items-baseline gap-2">
			<h1 class="text-[17px] font-semibold leading-5 tracking-tight">Settings</h1>
			<span class="hidden text-[10.5px] text-[var(--color-muted)] sm:inline">
				Local workbench configuration
			</span>
		</div>
		<span class="chip ml-auto">
			<span
				class="size-1.5 rounded-full {journal
					? 'bg-[var(--color-ok)]'
					: 'bg-[var(--color-danger)]'}"
			></span>
			{journal ? 'API connected' : 'API unavailable'}
		</span>
	</div>

	<div class="min-h-0 flex-1 overflow-y-auto p-1.5">
		<div class="grid gap-1.5 xl:grid-cols-[11rem_minmax(0,1fr)]">
			<nav
				class="hidden self-start border border-[var(--color-line)] bg-[var(--color-panel)] p-1 xl:block"
				aria-label="Settings sections"
			>
				{#each sections as section (section.id)}
					<a href={`#${section.id}`} class="nav-row h-7 text-[11px]">
						{section.label}
					</a>
				{/each}
				<div
					class="mt-2 border-t border-[var(--color-line)] p-2 text-[10px] leading-4 text-[var(--color-subtle)]"
				>
					Read-only slice. The journal remains the source of truth.
				</div>
			</nav>

			<div class="min-w-0 space-y-1.5">
				<section id="journal" class="border border-[var(--color-line)] bg-[var(--color-panel)]">
					<div
						class="flex h-9 items-center gap-2 border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3"
					>
						<Database class="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
						<h2 class="text-[12px] font-semibold">Journal status</h2>
						<span class="ml-auto text-[10px] text-[var(--color-subtle)]">
							{journal?.state ?? 'offline'}
						</span>
					</div>

					{#if journal}
						<div class="grid gap-x-5 gap-y-0 px-3 py-1.5 md:grid-cols-2">
							<dl class="divide-y divide-[var(--color-line)]/60 text-[10.5px]">
								<div class="flex items-center justify-between gap-3 py-1.5">
									<dt class="text-[var(--color-muted)]">Generation</dt>
									<dd class="amount">{journal.generation}</dd>
								</div>
								<div class="flex items-center justify-between gap-3 py-1.5">
									<dt class="text-[var(--color-muted)]">Last sync</dt>
									<dd class="text-right">{formatTimestamp(journal.lastSyncAt)}</dd>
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
							</dl>
							<dl class="divide-y divide-[var(--color-line)]/60 text-[10.5px]">
								<div class="flex items-center justify-between gap-3 py-1.5">
									<dt class="text-[var(--color-muted)]">hledger</dt>
									<dd class="mono">{journal.hledgerVersion ?? 'unknown'}</dd>
								</div>
								<div class="flex items-center justify-between gap-3 py-1.5">
									<dt class="text-[var(--color-muted)]">Transaction count</dt>
									<dd class="amount">{journal.counts.transactions.toLocaleString('en-US')}</dd>
								</div>
								<div class="flex items-center justify-between gap-3 py-1.5">
									<dt class="text-[var(--color-muted)]">Posting count</dt>
									<dd class="amount">{journal.counts.postings.toLocaleString('en-US')}</dd>
								</div>
								<div class="flex items-center justify-between gap-3 py-1.5">
									<dt class="text-[var(--color-muted)]">Journal files</dt>
									<dd class="amount">{journal.counts.files.toLocaleString('en-US')}</dd>
								</div>
							</dl>
						</div>

						<div
							class="mx-3 mb-2 border border-[var(--color-line)] bg-[var(--color-bg)] px-2.5 py-2"
						>
							<p class="section-label flex items-center gap-1.5">
								<FileText class="size-3" aria-hidden="true" />
								Journal path
							</p>
							<p class="mt-1 break-all font-mono text-[10.5px] text-[var(--color-muted)]">
								{journal.journalPath ?? 'not configured'}
							</p>
						</div>

						{#if journal.lastError}
							<div
								class="mx-3 mb-2 border border-[var(--color-danger)]/40 bg-[var(--color-danger-soft)] px-2.5 py-2 text-[10.5px] text-[var(--color-danger)]"
							>
								<p class="flex items-center gap-1.5 font-semibold">
									<CircleAlert class="size-3" aria-hidden="true" />
									Last sync error
								</p>
								<p class="mt-1 break-words">{journal.lastError.message}</p>
								{#if journal.lastError.file}
									<p class="mt-1 font-mono text-[9.5px]">
										{journal.lastError.file}{journal.lastError.line
											? `:${journal.lastError.line}`
											: ''}
									</p>
								{/if}
							</div>
						{/if}
					{:else}
						<div
							class="m-3 border border-[var(--color-danger)]/40 bg-[var(--color-danger-soft)] px-2.5 py-2 text-[10.5px] text-[var(--color-danger)]"
						>
							<p class="flex items-center gap-1.5 font-semibold">
								<CircleAlert class="size-3" aria-hidden="true" />
								Journal status unavailable
							</p>
							{#if data.apiError}<p class="mt-1">{data.apiError}</p>{/if}
						</div>
					{/if}
				</section>

				<section id="appearance">
					<ThemeSettings />
				</section>

				<section id="views" class="border border-[var(--color-line)] bg-[var(--color-panel)]">
					<div
						class="flex h-9 items-center gap-2 border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3"
					>
						<Save class="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
						<h2 class="text-[12px] font-semibold">Saved views</h2>
						<span class="ml-auto text-[10px] text-[var(--color-subtle)]">
							{data.savedViews.length} stored
						</span>
					</div>
					{#if data.savedViews.length === 0}
						<p class="px-3 py-3 text-[11px] leading-5 text-[var(--color-muted)]">
							No saved views. Set filters on the register, then use “Saved views → Save current
							filters”.
						</p>
					{:else}
						<ul class="divide-y divide-[var(--color-line)]/60">
							{#each data.savedViews as view (view.id)}
								<li class="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]">
									<span class="min-w-0 truncate">{view.name}</span>
									<span class="mono shrink-0 text-[9.5px] text-[var(--color-subtle)]">
										{view.sort}
									</span>
								</li>
							{/each}
						</ul>
					{/if}
					<div class="border-t border-[var(--color-line)] px-3 py-2">
						<a
							href={resolve('/transactions')}
							class="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--color-accent)] hover:underline"
						>
							<RefreshCw class="size-3" aria-hidden="true" />
							Open register
						</a>
					</div>
				</section>

				<section id="about" class="border border-[var(--color-line)] bg-[var(--color-panel)]">
					<div
						class="flex h-9 items-center gap-2 border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3"
					>
						<Info class="size-3.5 text-[var(--color-accent)]" aria-hidden="true" />
						<h2 class="text-[12px] font-semibold">About this workbench</h2>
					</div>
					<div
						class="grid gap-3 px-3 py-2.5 text-[10.5px] leading-5 text-[var(--color-muted)] md:grid-cols-[minmax(0,1fr)_15rem]"
					>
						<p>
							WI-3 is a read-only transaction browser. The journal is never written from this UI;
							the Postgres index is rebuildable and saved views live in app state. Amounts stay as
							exact decimal strings from hledger.
						</p>
						<dl class="space-y-1 border-l border-[var(--color-line)] pl-3">
							<div class="flex justify-between gap-3">
								<dt class="text-[var(--color-muted)]">API</dt>
								<dd>{journal ? 'connected' : 'unavailable'}</dd>
							</div>
							<div class="flex justify-between gap-3">
								<dt class="text-[var(--color-muted)]">Account roots</dt>
								<dd class="amount">{data.accounts.length}</dd>
							</div>
							<div class="flex justify-between gap-3">
								<dt class="text-[var(--color-muted)]">Commodities</dt>
								<dd class="amount">{data.meta.commodities.length}</dd>
							</div>
							<div class="flex justify-between gap-3">
								<dt class="text-[var(--color-muted)]">Version</dt>
								<dd class="mono text-[9.5px]">WI-3</dd>
							</div>
						</dl>
					</div>
				</section>
			</div>
		</div>
	</div>
</div>
