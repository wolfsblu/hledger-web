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
		class="flex min-h-[22px] flex-nowrap items-center gap-1 overflow-x-auto"
		aria-label="Active filters"
		data-testid="filter-chips"
	>
		{#each chips as chip (chip.id)}
			<span
				class="inline-flex h-[21px] max-w-full shrink-0 items-center gap-1.5 border border-[var(--color-line)] bg-[var(--color-panel)] pl-1.5 pr-0.5 text-[10.5px]"
			>
				<span class="font-semibold text-[var(--color-subtle)]">{chip.label}</span>
				{#if chip.value}
					<span class="max-w-[16rem] truncate text-[var(--color-text)]" title={chip.value}>
						{chip.value}
					</span>
				{/if}
				<button
					type="button"
					class="grid size-4 place-items-center rounded-[1px] text-[var(--color-subtle)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
					aria-label={`Remove ${chip.label} filter`}
					onclick={() => onremove(chip)}
				>
					<X class="size-2.5" aria-hidden="true" />
				</button>
			</span>
		{/each}
		<button
			type="button"
			class="shrink-0 px-1.5 text-[10.5px] font-semibold text-[var(--color-accent)] hover:underline"
			onclick={onclear}
		>
			Clear all
		</button>
	</div>
{/if}
