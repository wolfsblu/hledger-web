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
	class="flex flex-col items-start gap-4 border-l-2 border-[var(--color-line-strong)] bg-[var(--color-panel)] px-6 py-10"
	data-testid="empty-state"
>
	<div class="flex items-center gap-3">
		<span
			class="grid size-8 place-items-center border border-[var(--color-line)] text-[var(--color-subtle)]"
		>
			{#if icon}
				{@render icon()}
			{:else}
				<Inbox class="size-4" aria-hidden="true" />
			{/if}
		</span>
		<h2 class="text-[13px] font-semibold">{title}</h2>
	</div>
	{#if description}
		<p class="max-w-lg text-[12px] leading-5 text-[var(--color-muted)]">{description}</p>
	{/if}
	{#if actions}
		<div class="flex flex-wrap items-center gap-2">
			{@render actions()}
		</div>
	{/if}
</div>
