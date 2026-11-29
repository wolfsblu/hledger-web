<script lang="ts">
	import { resolve } from '$app/paths';
	import type { AccountTreeNode } from '@hledger-web/contracts';
	import {
		ChevronRight,
		ChevronsDownUp,
		ChevronsUpDown,
		ExternalLink,
		Info,
		Search
	} from 'lucide-svelte';
	import AccountGlyph from '$lib/components/AccountGlyph.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { formatDate } from '$lib/dates';
	import { transactionsQuery } from '$lib/filters';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let query = $state('');
	let expanded = $state<string[]>([]);
	let initialized = $state(false);
	let selectedName = $state<string | null>(null);

	$effect(() => {
		if (!initialized && data.accounts.length > 0) {
			expanded = allParents(data.accounts);
			selectedName = data.accounts[0]?.name ?? null;
			initialized = true;
		}
	});

	interface FlatAccount {
		node: AccountTreeNode;
		depth: number;
	}

	function flatten(nodes: AccountTreeNode[], depth = 0, output: FlatAccount[] = []): FlatAccount[] {
		for (const node of nodes) {
			output.push({ node, depth });
			flatten(node.children, depth + 1, output);
		}
		return output;
	}

	function allParents(nodes: AccountTreeNode[], output: string[] = []): string[] {
		for (const node of nodes) {
			if (node.children.length > 0) {
				output.push(node.name);
				allParents(node.children, output);
			}
		}
		return output;
	}

	const all = $derived(flatten(data.accounts));
	const allExpandable = $derived(allParents(data.accounts));
	const matches = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		if (!needle) return [];
		return all.filter(
			(entry) =>
				entry.node.name.toLowerCase().includes(needle) ||
				entry.node.type?.toLowerCase().includes(needle)
		);
	});

	const typeCounts = $derived.by(() => {
		const counts: Array<[string, number]> = [];
		for (const entry of all) {
			const key = entry.node.type ?? 'Unclassified';
			const existing = counts.find(([name]) => name === key);
			if (existing) existing[1] += 1;
			else counts.push([key, 1]);
		}
		return counts.sort((a, b) => b[1] - a[1]);
	});

	const leafCount = $derived(all.filter((entry) => entry.node.children.length === 0).length);
	const declaredCount = $derived(all.filter((entry) => entry.node.declared).length);
	const depthCounts = $derived.by(() => {
		const counts: Array<[number, number]> = [];
		for (const entry of all) {
			const existing = counts.find(([depth]) => depth === entry.node.depth);
			if (existing) existing[1] += 1;
			else counts.push([entry.node.depth, 1]);
		}
		return counts.sort((a, b) => a[0] - b[0]);
	});
	const selected = $derived(all.find((entry) => entry.node.name === selectedName)?.node ?? null);
	const selectedLeaves = $derived(selected ? countLeaves(selected) : 0);

	function countLeaves(node: AccountTreeNode): number {
		if (node.children.length === 0) return 1;
		return node.children.reduce((total, child) => total + countLeaves(child), 0);
	}

	function toggle(name: string) {
		expanded = expanded.includes(name)
			? expanded.filter((entry) => entry !== name)
			: [...expanded, name];
	}

	function shortName(name: string): string {
		const parts = name.split(':');
		return parts[parts.length - 1] ?? name;
	}

	function accountQuery(name: string): string {
		return transactionsQuery({ account: name });
	}
</script>

<svelte:head>
	<title>Chart of accounts · hledger-web</title>
</svelte:head>

<div class="flex h-full min-h-0 flex-col">
	<div
		class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--color-line)] bg-[var(--color-bg)] px-3 py-2"
	>
		<div class="flex items-baseline gap-2">
			<h1 class="text-[17px] font-semibold leading-5 tracking-tight">Chart of accounts</h1>
			<span class="hidden text-[10.5px] text-[var(--color-muted)] sm:inline">
				{all.length} accounts · {leafCount} leaves
			</span>
		</div>
		<div class="ml-auto flex items-center gap-1.5">
			<div class="relative">
				<Search
					class="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-[var(--color-subtle)]"
					aria-hidden="true"
				/>
				<input
					id="account-search"
					type="search"
					bind:value={query}
					placeholder="Find account or type…"
					class="h-8 w-[13rem] border border-[var(--color-line)] bg-[var(--color-panel)] pl-7 pr-2 text-[11px] text-[var(--color-text)] placeholder:text-[var(--color-subtle)]"
					data-testid="account-search"
					aria-label="Find an account"
				/>
			</div>
			<button
				type="button"
				class="icon-btn h-8 w-8"
				aria-label="Collapse all accounts"
				title="Collapse all"
				onclick={() => (expanded = [])}
			>
				<ChevronsDownUp class="size-3.5" aria-hidden="true" />
			</button>
			<button
				type="button"
				class="icon-btn h-8 w-8"
				aria-label="Expand all accounts"
				title="Expand all"
				onclick={() => (expanded = [...allExpandable])}
			>
				<ChevronsUpDown class="size-3.5" aria-hidden="true" />
			</button>
			<a href={resolve('/transactions')} class="btn hidden h-8 sm:inline-flex">All transactions</a>
		</div>
	</div>

	<div class="min-h-0 flex-1 overflow-y-auto p-1.5">
		<div class="grid gap-1.5 xl:grid-cols-[minmax(0,1fr)_19rem]">
			<div class="min-w-0">
				<div class="mb-1.5 flex flex-wrap items-center gap-1">
					<span class="chip">{all.length} accounts</span>
					<span class="chip">{declaredCount} declared</span>
					<span class="chip">{leafCount} posting leaves</span>
					{#each typeCounts as [type, count] (type)}
						<span class="chip">
							{type}
							<span class="amount font-semibold text-[var(--color-text)]">{count}</span>
						</span>
					{/each}
				</div>

				{#if data.apiError && data.accounts.length === 0}
					<EmptyState title="Accounts could not be loaded" description={data.apiError} />
				{:else if data.accounts.length === 0}
					<EmptyState
						title="No accounts indexed yet"
						description="Accounts appear after the journal sync reads postings. Add a transaction or wait for the next sync."
					/>
				{:else}
					<div class="border border-[var(--color-line)] bg-[var(--color-panel)]">
						<div
							class="flex h-[26px] items-center gap-2 border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3 text-[9.5px] font-semibold text-[var(--color-subtle)]"
						>
							<span class="flex-1">Account</span>
							<span class="hidden w-20 text-right sm:block">Type</span>
							<span class="hidden w-12 text-right md:block">Leaves</span>
							<span class="hidden w-24 text-right md:block">First seen</span>
							<span class="hidden w-24 text-right md:block">Last seen</span>
							<span class="hidden w-20 text-right sm:block">Register</span>
							<span class="w-6"></span>
						</div>

						{#if query.trim()}
							{#if matches.length === 0}
								<div class="p-8 text-center text-[12px] text-[var(--color-muted)]">
									No account matches “{query}”.
								</div>
							{:else}
								<ul class="divide-y divide-[var(--color-line)]/60">
									{#each matches as entry (entry.node.name)}
										<li
											class="flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--color-panel-hover)]"
										>
											<a
												href={resolve(`/transactions?${accountQuery(entry.node.name)}`)}
												class="min-w-0 flex-1 truncate font-mono text-[11px] font-medium hover:text-[var(--color-accent)] hover:underline"
											>
												{entry.node.name}
											</a>
											<span
												class="hidden w-20 text-right text-[10px] text-[var(--color-muted)] sm:block"
											>
												{entry.node.type ?? '—'}
											</span>
											<span
												class="hidden w-12 text-right text-[10px] text-[var(--color-muted)] md:block"
											>
												{countLeaves(entry.node)}
											</span>
											<span
												class="hidden w-24 text-right text-[10px] text-[var(--color-muted)] md:block"
											>
												{entry.node.firstSeen ? formatDate(entry.node.firstSeen) : '—'}
											</span>
											<span
												class="hidden w-24 text-right text-[10px] text-[var(--color-muted)] md:block"
											>
												{entry.node.lastSeen ? formatDate(entry.node.lastSeen) : '—'}
											</span>
											<button
												type="button"
												class="grid size-5 place-items-center text-[var(--color-subtle)] hover:text-[var(--color-accent)]"
												aria-label={`Inspect ${entry.node.name}`}
												onclick={() => (selectedName = entry.node.name)}
											>
												<Info class="size-3" aria-hidden="true" />
											</button>
										</li>
									{/each}
								</ul>
							{/if}
						{:else}
							<ul>
								{#each data.accounts as account (account.name)}
									{@render accountRow(account, 0)}
								{/each}
							</ul>
						{/if}
					</div>
				{/if}
			</div>

			<aside class="hidden min-w-0 flex-col gap-1.5 xl:flex" aria-label="Account details">
				{#if selected}
					<section class="border border-[var(--color-line)] bg-[var(--color-panel)]">
						<div
							class="flex h-9 items-center justify-between border-b border-[var(--color-line)] bg-[var(--color-chrome)] px-3"
						>
							<h2 class="text-[12px] font-semibold">Selected account</h2>
							<span class="chip">
								<AccountGlyph type={selected.type} size="sm" />
								{selected.type ?? 'Unclassified'}
							</span>
						</div>
						<div class="px-3 py-2.5">
							<p class="break-all font-mono text-[12px] font-semibold">{selected.name}</p>
							<p class="mt-1 text-[10px] text-[var(--color-subtle)]">
								Depth {selected.depth} · {selected.declared
									? 'declared in journal'
									: 'implicit from postings'}
							</p>
							<dl
								class="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-[var(--color-line)] pt-2 text-[10.5px]"
							>
								<dt class="text-[var(--color-muted)]">Posting leaves</dt>
								<dd class="amount text-right">{selectedLeaves}</dd>
								<dt class="text-[var(--color-muted)]">First seen</dt>
								<dd class="text-right">
									{selected.firstSeen ? formatDate(selected.firstSeen) : '—'}
								</dd>
								<dt class="text-[var(--color-muted)]">Last seen</dt>
								<dd class="text-right">
									{selected.lastSeen ? formatDate(selected.lastSeen) : '—'}
								</dd>
							</dl>
							<a
								href={resolve(`/transactions?${accountQuery(selected.name)}`)}
								class="btn mt-2 w-full justify-between"
							>
								Open in register
								<ExternalLink class="size-3" aria-hidden="true" />
							</a>
						</div>
					</section>

					<section class="border border-[var(--color-line)] bg-[var(--color-panel)] p-3">
						<h2 class="text-[11px] font-semibold">Children</h2>
						{#if selected.children.length === 0}
							<p class="mt-1 text-[10.5px] text-[var(--color-muted)]">This is a posting leaf.</p>
						{:else}
							<ul class="mt-1.5 space-y-0.5">
								{#each selected.children as child (child.name)}
									<li>
										<button
											type="button"
											class="flex w-full items-center justify-between gap-2 px-1 py-0.5 text-left text-[10.5px] text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
											onclick={() => (selectedName = child.name)}
										>
											<span class="truncate font-mono">{shortName(child.name)}</span>
											<span class="text-[var(--color-subtle)]">{countLeaves(child)}</span>
										</button>
									</li>
								{/each}
							</ul>
						{/if}
					</section>
				{/if}

				<section class="border border-[var(--color-line)] bg-[var(--color-panel)] p-3">
					<h2 class="text-[11px] font-semibold">Type index</h2>
					<ul class="mt-1.5 space-y-1">
						{#each typeCounts as [type, count] (type)}
							<li class="flex items-center justify-between gap-2 text-[10.5px]">
								<span class="text-[var(--color-muted)]">{type}</span>
								<span class="amount">{count}</span>
							</li>
						{/each}
					</ul>
				</section>

				<section class="border border-[var(--color-line)] bg-[var(--color-panel)] p-3">
					<h2 class="text-[11px] font-semibold">Hierarchy</h2>
					<ul class="mt-1.5 space-y-1">
						{#each depthCounts as [depth, count] (depth)}
							<li class="flex items-center justify-between gap-2 text-[10.5px]">
								<span class="text-[var(--color-muted)]">Depth {depth}</span>
								<span class="amount">{count}</span>
							</li>
						{/each}
					</ul>
					<div class="mt-2 flex h-1.5 overflow-hidden bg-[var(--color-panel-raised)]">
						{#each typeCounts as [type, count], index (type)}
							<span
								class="h-full bg-[var(--color-accent)]"
								style={`width: ${(count / Math.max(1, all.length)) * 100}%; opacity: ${0.35 + (index % 4) * 0.18}`}
								title={`${type}: ${count}`}
							></span>
						{/each}
					</div>
					<p class="mt-1.5 text-[10px] text-[var(--color-subtle)]">
						{declaredCount} declared · {all.length - declaredCount} implicit from postings
					</p>
				</section>

				<section
					class="border border-[var(--color-line)] bg-[var(--color-panel)] p-3 text-[10.5px] leading-5 text-[var(--color-muted)]"
				>
					<h2 class="text-[11px] font-semibold text-[var(--color-text)]">Account codes</h2>
					<p class="mt-1">
						Paths follow hledger's colon notation. Selecting an account always opens the register
						scoped to that subtree; the journal is never modified.
					</p>
				</section>
			</aside>
		</div>
	</div>
</div>

{#snippet accountRow(node: AccountTreeNode, depth: number)}
	<li>
		<div
			class="group flex min-h-[34px] items-center gap-2 border-b border-[var(--color-line)]/60 px-2 py-1 hover:bg-[var(--color-panel-hover)]"
			class:bg-[var(--color-accent-soft)]={selectedName === node.name}
		>
			<div
				style={`padding-left: ${Math.min(depth, 10) * 14}px`}
				class="flex min-w-0 flex-1 items-center gap-1"
			>
				{#if node.children.length > 0}
					<button
						type="button"
						class="grid size-5 shrink-0 place-items-center rounded-[1px] text-[var(--color-subtle)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
						aria-label={`${expanded.includes(node.name) ? 'Collapse' : 'Expand'} ${node.name}`}
						aria-expanded={expanded.includes(node.name)}
						onclick={() => toggle(node.name)}
					>
						<ChevronRight
							class="size-3 transition-transform {expanded.includes(node.name) ? 'rotate-90' : ''}"
							aria-hidden="true"
						/>
					</button>
				{:else}
					<span class="size-5 shrink-0"></span>
				{/if}

				<AccountGlyph type={node.type} />

				<a
					href={resolve(`/transactions?${accountQuery(node.name)}`)}
					class="min-w-0 truncate rounded-[1px] text-[11.5px] font-medium hover:text-[var(--color-accent)] hover:underline"
					title={`Show transactions for ${node.name}`}
				>
					{shortName(node.name)}
				</a>
				{#if node.declared}
					<span
						class="shrink-0 border border-[var(--color-line)] px-1 text-[8.5px] text-[var(--color-subtle)]"
						title="Declared in the journal"
					>
						declared
					</span>
				{/if}
			</div>

			<span class="hidden w-20 shrink-0 text-right text-[10px] text-[var(--color-muted)] sm:block">
				{node.type ?? '—'}
			</span>
			<span class="hidden w-12 shrink-0 text-right text-[10px] text-[var(--color-muted)] md:block">
				{countLeaves(node)}
			</span>
			<span class="hidden w-24 shrink-0 text-right text-[10px] text-[var(--color-muted)] md:block">
				{node.firstSeen ? formatDate(node.firstSeen) : '—'}
			</span>
			<span class="hidden w-24 shrink-0 text-right text-[10px] text-[var(--color-muted)] md:block">
				{node.lastSeen ? formatDate(node.lastSeen) : '—'}
			</span>
			<a
				href={resolve(`/transactions?${accountQuery(node.name)}`)}
				class="hidden w-20 shrink-0 items-center justify-end gap-1 text-[10px] font-semibold text-[var(--color-accent)] hover:underline sm:inline-flex"
			>
				Register
				<ExternalLink class="size-2.5" aria-hidden="true" />
			</a>
			<button
				type="button"
				class="grid size-6 shrink-0 place-items-center text-[var(--color-subtle)] hover:text-[var(--color-accent)]"
				aria-label={`Inspect ${node.name}`}
				title="Inspect account"
				onclick={() => (selectedName = node.name)}
			>
				<Info class="size-3" aria-hidden="true" />
			</button>
		</div>

		{#if node.children.length > 0 && expanded.includes(node.name)}
			<ul>
				{#each node.children as child (child.name)}
					{@render accountRow(child, depth + 1)}
				{/each}
			</ul>
		{/if}
	</li>
{/snippet}
