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
	const dot: Record<TransactionStatus, string> = {
		cleared: 'bg-[var(--color-ok)]',
		pending: 'bg-[var(--color-warning)]',
		unmarked: 'border border-[var(--color-line-strong)] bg-transparent'
	};
	const text: Record<TransactionStatus, string> = {
		cleared: 'text-[var(--color-ok)]',
		pending: 'text-[var(--color-warning)]',
		unmarked: 'text-[var(--color-subtle)]'
	};
</script>

<span
	class="inline-flex items-center gap-1.5 text-[10.5px] font-semibold {text[status]}"
	title={labels[status]}
>
	<span class="size-[7px] shrink-0 rounded-full {dot[status]}" aria-hidden="true"></span>
	{#if !compact}
		<span>{labels[status]}</span>
	{:else}
		<span class="sr-only">{labels[status]}</span>
	{/if}
</span>
