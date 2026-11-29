<script lang="ts">
	interface Props {
		rows?: number;
	}

	let { rows = 8 }: Props = $props();
</script>

<div class="divide-y divide-[var(--color-line)]" aria-hidden="true" data-testid="loading-skeleton">
	{#each Array(rows).keys() as index (index)}
		<div class="flex h-[38px] items-center gap-4 px-4">
			<div class="h-2 w-16 animate-pulse bg-[var(--color-panel-raised)]"></div>
			<div class="h-2 w-2 animate-pulse bg-[var(--color-panel-raised)]"></div>
			<div class="h-2 flex-1 animate-pulse bg-[var(--color-panel-raised)]"></div>
			<div class="h-2 w-24 animate-pulse bg-[var(--color-panel-raised)]"></div>
			<div class="h-2 w-16 animate-pulse bg-[var(--color-panel-raised)]"></div>
		</div>
	{/each}
</div>
