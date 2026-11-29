<script lang="ts">
	import { CircleAlert, RefreshCw } from 'lucide-svelte';
	import type { Snippet } from 'svelte';

	interface Props {
		title?: string;
		message: string;
		status?: number;
		onretry?: () => void;
		actions?: Snippet;
	}

	let { title = 'Something went wrong', message, status, onretry, actions }: Props = $props();
</script>

<div
	class="border border-[var(--color-danger)]/40 border-l-2 border-l-[var(--color-danger)] bg-[var(--color-danger-soft)] px-4 py-3"
	role="alert"
	data-testid="error-panel"
>
	<div class="flex gap-2.5">
		<CircleAlert class="mt-0.5 size-4 shrink-0 text-[var(--color-danger)]" aria-hidden="true" />
		<div class="min-w-0 flex-1">
			<div class="flex flex-wrap items-baseline gap-2">
				<h2 class="text-[12.5px] font-semibold">{title}</h2>
				{#if status}
					<span class="mono text-[10px] text-[var(--color-muted)]">HTTP {status}</span>
				{/if}
			</div>
			<p class="mt-1 text-[11.5px] leading-5 text-[var(--color-muted)]">{message}</p>
			<div class="mt-2 flex flex-wrap items-center gap-2">
				{#if onretry}
					<button type="button" class="btn" onclick={onretry}>
						<RefreshCw class="size-3" aria-hidden="true" />
						Try again
					</button>
				{/if}
				{#if actions}
					{@render actions()}
				{/if}
			</div>
		</div>
	</div>
</div>
