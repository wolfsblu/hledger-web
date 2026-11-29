<script lang="ts">
	import { Inbox } from 'lucide-svelte';
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		description?: string;
		icon?: Snippet;
		actions?: Snippet;
	}

	let { title, description, icon, actions }: Props = $props();
</script>

<div
	class="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-panel)]/60 px-6 py-14 text-center"
	data-testid="empty-state"
>
	<div
		class="grid size-11 place-items-center rounded-full bg-[var(--color-panel-raised)] text-[var(--color-muted)]"
	>
		{#if icon}
			{@render icon()}
		{:else}
			<Inbox class="size-5" aria-hidden="true" />
		{/if}
	</div>
	<div>
		<h2 class="text-sm font-semibold">{title}</h2>
		{#if description}
			<p class="mx-auto mt-1 max-w-md text-sm leading-6 text-[var(--color-muted)]">
				{description}
			</p>
		{/if}
	</div>
	{#if actions}
		<div class="mt-1 flex flex-wrap items-center justify-center gap-2">
			{@render actions()}
		</div>
	{/if}
</div>
