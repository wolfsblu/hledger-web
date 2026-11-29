<script lang="ts">
	import type { TransactionStatus } from '@hledger-web/contracts';

	interface Props {
		status: TransactionStatus;
		compact?: boolean;
	}

	let { status, compact = false }: Props = $props();

	const labels: Record<TransactionStatus, string> = {
		cleared: 'Cleared',
		pending: 'Pending',
		unmarked: 'Unmarked'
	};
	const marks: Record<TransactionStatus, string> = {
		cleared: '✓',
		pending: '!',
		unmarked: '·'
	};
	const classes: Record<TransactionStatus, string> = {
		cleared: 'bg-[var(--color-positive-soft)] text-[var(--color-positive)]',
		pending: 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]',
		unmarked: 'bg-[var(--color-panel-raised)] text-[var(--color-muted)]'
	};
</script>

<span
	class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold {classes[
		status
	]}"
	class:px-1.5={compact}
	title={labels[status]}
>
	<span aria-hidden="true" class="font-mono">{marks[status]}</span>
	{#if !compact}<span>{labels[status]}</span>{:else}<span class="sr-only">
			{labels[status]}
		</span>{/if}
</span>
