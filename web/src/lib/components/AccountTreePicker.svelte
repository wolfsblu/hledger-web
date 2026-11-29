<script lang="ts">
	import { untrack } from 'svelte';
	import type { AccountTreeNode } from '@hledger-web/contracts';
	import { ChevronRight, ChevronsDownUp, ChevronsUpDown, Search } from 'lucide-svelte';

	interface Props {
		nodes: AccountTreeNode[];
		value?: string | null;
		onselect: (name: string) => void;
	}

	let { nodes, value = null, onselect }: Props = $props();

	let query = $state('');
	let expanded = $state<string[]>(untrack(() => nodes.map((node) => node.name)));
	let initialized = $state(untrack(() => nodes.length > 0));

	$effect(() => {
		if (!initialized && nodes.length > 0) {
			expanded = nodes.map((node) => node.name);
			initialized = true;
		}
	});

	interface FlatOption {
		name: string;
		depth: number;
		type: AccountTreeNode['type'];
		hasChildren: boolean;
	}

	function flatten(items: AccountTreeNode[], depth = 0, output: FlatOption[] = []): FlatOption[] {
		for (const item of items) {
			output.push({
				name: item.name,
				depth,
				type: item.type,
				hasChildren: item.children.length > 0
			});
			flatten(item.children, depth + 1, output);
		}
		return output;
	}

	const all = $derived(flatten(nodes));
	const expandableNames = $derived(
		all.filter((entry) => entry.hasChildren).map((entry) => entry.name)
	);
	const matches = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		if (!needle) return [];
		return all.filter((option) => option.name.toLowerCase().includes(needle));
	});

	function toggle(name: string) {
		expanded = expanded.includes(name)
			? expanded.filter((entry) => entry !== name)
			: [...expanded, name];
	}

	function expandAll() {
		expanded = [...expandableNames];
	}

	function collapseAll() {
		expanded = [];
	}

	function shortName(name: string): string {
		const parts = name.split(':');
		return parts[parts.length - 1] ?? name;
	}
</script>

{#snippet tree(node: AccountTreeNode, depth: number)}
	<li>
		<div
			class="flex items-center gap-0.5 pr-1.5"
			style={`padding-left: ${Math.min(depth, 8) * 14}px`}
		>
			{#if node.children.length > 0}
				<button
					type="button"
					class="grid size-5 shrink-0 place-items-center rounded text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)]"
					aria-label={`${expanded.includes(node.name) ? 'Collapse' : 'Expand'} ${node.name}`}
					aria-expanded={expanded.includes(node.name)}
					onclick={() => toggle(node.name)}
				>
					<ChevronRight
						class="size-3.5 transition-transform {expanded.includes(node.name) ? 'rotate-90' : ''}"
						aria-hidden="true"
					/>
				</button>
			{:else}
				<span class="size-5 shrink-0"></span>
			{/if}
			<button
				type="button"
				class="min-w-0 flex-1 truncate rounded px-1.5 py-1 text-left text-xs {value === node.name
					? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-text)]'
					: 'text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]'}"
				title={node.name}
				aria-pressed={value === node.name}
				onclick={() => onselect(node.name)}
			>
				{shortName(node.name)}
			</button>
			{#if node.type}
				<span
					class="shrink-0 rounded bg-[var(--color-panel-raised)] px-1 py-0.5 font-mono text-[10px] font-semibold uppercase leading-none text-[var(--color-muted)]"
					title={node.type}
					aria-label={node.type}
				>
					{node.type.slice(0, 1)}
				</span>
			{/if}
		</div>
		{#if node.children.length > 0 && expanded.includes(node.name)}
			<ul>
				{#each node.children as child (child.name)}
					{@render tree(child, depth + 1)}
				{/each}
			</ul>
		{/if}
	</li>
{/snippet}

<div class="flex h-full min-h-0 flex-col gap-2" data-testid="account-tree-picker">
	<div class="relative shrink-0">
		<Search
			class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--color-muted)]"
			aria-hidden="true"
		/>
		<input
			type="search"
			bind:value={query}
			placeholder="Find account…"
			class="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] py-1.5 pl-8 pr-2 text-xs text-[var(--color-text)]"
			aria-label="Find account"
		/>
	</div>

	<div class="flex shrink-0 items-center gap-1">
		<button
			type="button"
			class="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left text-xs {value === null || value === ''
				? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-text)]'
				: 'text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)]'}"
			aria-pressed={value === null || value === ''}
			onclick={() => onselect('')}
		>
			Any account
		</button>
		<button
			type="button"
			class="grid size-7 shrink-0 place-items-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)] disabled:opacity-40"
			aria-label="Collapse all accounts"
			title="Collapse all accounts"
			disabled={expanded.length === 0}
			onclick={collapseAll}
			data-testid="collapse-all-accounts"
		>
			<ChevronsDownUp class="size-3.5" aria-hidden="true" />
		</button>
		<button
			type="button"
			class="grid size-7 shrink-0 place-items-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)] disabled:opacity-40"
			aria-label="Expand all accounts"
			title="Expand all accounts"
			disabled={expandableNames.every((name) => expanded.includes(name))}
			onclick={expandAll}
			data-testid="expand-all-accounts"
		>
			<ChevronsUpDown class="size-3.5" aria-hidden="true" />
		</button>
	</div>

	{#if query.trim()}
		<ul class="min-h-0 flex-1 overflow-y-auto pr-1">
			{#each matches as option (option.name)}
				<li style={`padding-left: ${Math.min(option.depth, 8) * 10}px`}>
					<button
						type="button"
						class="w-full truncate rounded px-2 py-1 text-left text-xs {value === option.name
							? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-text)]'
							: 'text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]'}"
						title={option.name}
						aria-pressed={value === option.name}
						onclick={() => onselect(option.name)}
					>
						{option.name}
					</button>
				</li>
			{/each}
			{#if matches.length === 0}
				<li class="px-2 py-3 text-xs text-[var(--color-muted)]">No account matches.</li>
			{/if}
		</ul>
	{:else}
		<ul class="min-h-0 flex-1 overflow-y-auto pr-1">
			{#each nodes as node (node.name)}
				{@render tree(node, 0)}
			{/each}
		</ul>
	{/if}
</div>
