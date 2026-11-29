<script lang="ts">
	import { resolve } from '$app/paths';
	import type { AccountTreeNode } from '@hledger-web/contracts';
	import { ChevronRight, ExternalLink, Search } from 'lucide-svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { formatDate } from '$lib/dates';
	import { transactionsQuery } from '$lib/filters';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let query = $state('');
	let expanded = $state<string[]>([]);
	let initialized = $state(false);

	$effect(() => {
		if (!initialized && data.accounts.length > 0) {
			expanded = data.accounts.map((account) => account.name);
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

	const all = $derived(flatten(data.accounts));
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
	<title>Accounts · hledger-web</title>
</svelte:head>

{#snippet accountRow(node: AccountTreeNode, depth: number)}
	<li>
		<div class="group flex items-center gap-1 border-b border-[var(--color-line)]/60 py-1.5 pr-2">
			<div
				style={`padding-left: ${Math.min(depth, 10) * 16}px`}
				class="flex min-w-0 flex-1 items-center gap-1"
			>
				{#if node.children.length > 0}
					<button
						type="button"
						class="grid size-6 shrink-0 place-items-center rounded text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)]"
						aria-label={`${expanded.includes(node.name) ? 'Collapse' : 'Expand'} ${node.name}`}
						aria-expanded={expanded.includes(node.name)}
						onclick={() => toggle(node.name)}
					>
						<ChevronRight
							class="size-3.5 transition-transform {expanded.includes(node.name)
								? 'rotate-90'
								: ''}"
							aria-hidden="true"
						/>
					</button>
				{:else}
					<span class="size-6 shrink-0"></span>
				{/if}

				<a
					href={resolve(`/transactions?${accountQuery(node.name)}`)}
					class="min-w-0 truncate rounded px-1 py-1 text-sm font-medium hover:text-[var(--color-accent)] hover:underline"
					title={`Show transactions for ${node.name}`}
				>
					{shortName(node.name)}
				</a>
				{#if node.declared}
					<span
						class="rounded bg-[var(--color-panel-raised)] px-1 py-0.5 text-[9px] font-semibold uppercase text-[var(--color-subtle)]"
						title="Declared in the journal"
					>
						declared
					</span>
				{/if}
			</div>

			<div
				class="hidden w-40 shrink-0 items-center justify-end gap-2 text-[10px] text-[var(--color-muted)] sm:flex"
			>
				{#if node.type}
					<span class="rounded-full border border-[var(--color-line)] px-1.5 py-0.5">
						{node.type}
					</span>
				{/if}
				{#if node.lastSeen}
					<span title="Last transaction date">{formatDate(node.lastSeen)}</span>
				{/if}
			</div>

			<a
				href={resolve(`/transactions?${accountQuery(node.name)}`)}
				class="ml-1 hidden shrink-0 items-center gap-1 rounded px-1.5 py-1 text-[10px] font-semibold text-[var(--color-accent)] hover:bg-[var(--color-panel-raised)] sm:inline-flex"
			>
				Transactions
				<ExternalLink class="size-3" aria-hidden="true" />
			</a>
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

<div class="space-y-4">
	<div class="flex flex-wrap items-center gap-2">
		<div class="relative min-w-[16rem] max-w-md flex-1">
			<label for="account-search" class="sr-only">Find an account</label>
			<Search
				class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted)]"
				aria-hidden="true"
			/>
			<input
				id="account-search"
				type="search"
				bind:value={query}
				placeholder="Find an account by name or type…"
				class="h-10 w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-panel)] pl-9 pr-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-subtle)]"
				data-testid="account-search"
			/>
		</div>
		<a
			href={resolve('/transactions')}
			class="inline-flex h-10 items-center rounded-lg border border-[var(--color-line)] bg-[var(--color-panel)] px-2.5 text-xs font-medium text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
		>
			All transactions
		</a>
	</div>

	<div class="flex flex-wrap gap-1.5 text-[11px]">
		<span
			class="rounded-full border border-[var(--color-line)] bg-[var(--color-panel)] px-2 py-0.5 text-[var(--color-muted)]"
		>
			{all.length} accounts
		</span>
		{#each typeCounts as [type, count] (type)}
			<span
				class="rounded-full border border-[var(--color-line)] bg-[var(--color-panel)] px-2 py-0.5 text-[var(--color-muted)]"
			>
				{type} <span class="tabular font-semibold text-[var(--color-text)]">{count}</span>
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
		<div
			class="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)]"
		>
			<div
				class="flex items-center justify-between border-b border-[var(--color-line)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--color-subtle)]"
			>
				<span>Account</span>
				<span class="hidden sm:block">Type · last seen</span>
			</div>
			{#if query.trim()}
				{#if matches.length === 0}
					<div class="p-8 text-center text-sm text-[var(--color-muted)]">
						No account matches “{query}”.
					</div>
				{:else}
					<ul>
						{#each matches as entry (entry.node.name)}
							<li
								class="flex items-center justify-between gap-3 border-b border-[var(--color-line)]/60 px-3 py-2"
							>
								<a
									href={resolve(`/transactions?${accountQuery(entry.node.name)}`)}
									class="min-w-0 truncate text-sm font-medium hover:text-[var(--color-accent)] hover:underline"
								>
									{entry.node.name}
								</a>
								<div class="flex shrink-0 items-center gap-2 text-[10px] text-[var(--color-muted)]">
									{#if entry.node.type}<span>{entry.node.type}</span>{/if}
									{#if entry.node.lastSeen}<span>{formatDate(entry.node.lastSeen)}</span>{/if}
								</div>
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
