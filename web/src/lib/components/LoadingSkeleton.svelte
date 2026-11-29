<script lang="ts">
	interface Props {
		rows?: number;
	}

	let { rows = 8 }: Props = $props();
</script>

<div class="space-y-2 p-4" aria-hidden="true" data-testid="loading-skeleton">
	{#each Array(rows).keys() as index (index)}
		<div class="flex items-center gap-4">
			<div class="h-3 w-20 animate-pulse rounded bg-[var(--color-panel-raised)]"></div>
			<div class="h-3 w-6 animate-pulse rounded bg-[var(--color-panel-raised)]"></div>
			<div class="h-3 flex-1 animate-pulse rounded bg-[var(--color-panel-raised)]"></div>
			<div class="h-3 w-28 animate-pulse rounded bg-[var(--color-panel-raised)]"></div>
			<div class="h-3 w-20 animate-pulse rounded bg-[var(--color-panel-raised)]"></div>
		</div>
	{/each}
</div>
