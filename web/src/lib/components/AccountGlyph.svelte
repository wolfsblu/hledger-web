<script lang="ts">
	import type { AccountType } from '@hledger-web/contracts';

	interface Props {
		type: AccountType | null;
		size?: 'sm' | 'md';
	}

	let { type, size = 'md' }: Props = $props();

	const tone: Record<string, string> = {
		Asset:
			'border-[var(--color-accent-line)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]',
		Cash: 'border-[var(--color-accent-line)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]',
		Liability:
			'border-[var(--color-credit)]/35 bg-[var(--color-negative-soft)] text-[var(--color-credit)]',
		Equity: 'border-[var(--color-brass)]/40 bg-[var(--color-brass-soft)] text-[var(--color-brass)]',
		Revenue:
			'border-[var(--color-accent-line)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]',
		Expense:
			'border-[var(--color-warning)]/35 bg-[var(--color-warning-soft)] text-[var(--color-warning)]'
	};
	const classes = $derived(
		tone[type ?? ''] ??
			'border-[var(--color-line)] bg-[var(--color-panel-raised)] text-[var(--color-subtle)]'
	);
</script>

<span
	class="grid shrink-0 place-items-center border font-mono font-semibold leading-none {size === 'sm'
		? 'size-3.5 text-[7.5px]'
		: 'size-4 text-[8px]'} {classes}"
	title={type ?? 'Unclassified'}
	aria-label={type ?? 'Unclassified'}
>
	{type?.slice(0, 1) ?? '?'}
</span>
