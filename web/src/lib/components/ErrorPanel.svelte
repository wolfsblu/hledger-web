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
	class="rounded-2xl border border-[var(--color-danger)]/35 bg-[var(--color-danger-soft)] p-5"
	role="alert"
	data-testid="error-panel"
>
	<div class="flex gap-3">
		<CircleAlert class="mt-0.5 size-5 shrink-0 text-[var(--color-danger)]" aria-hidden="true" />
		<div class="min-w-0 flex-1">
			<div class="flex flex-wrap items-baseline gap-2">
				<h2 class="text-sm font-semibold">{title}</h2>
				{#if status}
					<span class="font-mono text-[11px] text-[var(--color-muted)]">HTTP {status}</span>
				{/if}
			</div>
			<p class="mt-1 text-sm leading-6 text-[var(--color-muted)]">{message}</p>
			<div class="mt-3 flex flex-wrap items-center gap-2">
				{#if onretry}
					<button
						type="button"
						class="inline-flex items-center gap-2 rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-panel)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--color-panel-raised)]"
						onclick={onretry}
					>
						<RefreshCw class="size-3.5" aria-hidden="true" />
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
