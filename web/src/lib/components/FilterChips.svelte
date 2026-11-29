<script lang="ts">
	import { X } from 'lucide-svelte';
	import type { FilterChip } from '$lib/filters';

	interface Props {
		chips: FilterChip[];
		onremove: (chip: FilterChip) => void;
		onclear: () => void;
	}

	let { chips, onremove, onclear }: Props = $props();
</script>

{#if chips.length > 0}
	<div
		class="flex min-h-6 flex-nowrap items-center gap-1.5 overflow-x-auto"
		aria-label="Active filters"
		data-testid="filter-chips"
	>
		{#each chips as chip (chip.id)}
			<span
				class="inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border border-[var(--color-line-strong)] bg-[var(--color-panel)] py-0.5 pl-2.5 pr-1 text-[11px]"
			>
				<span class="font-semibold text-[var(--color-muted)]">{chip.label}</span>
				{#if chip.value}
					<span class="max-w-[16rem] truncate text-[var(--color-text)]" title={chip.value}>
						{chip.value}
					</span>
				{/if}
				<button
					type="button"
					class="rounded-full p-0.5 text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
					aria-label={`Remove ${chip.label} filter`}
					onclick={() => onremove(chip)}
				>
					<X class="size-3" aria-hidden="true" />
				</button>
			</span>
		{/each}
		<button
			type="button"
			class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold text-[var(--color-accent)] hover:underline"
			onclick={onclear}
		>
			Clear all
		</button>
	</div>
{/if}
