<script lang="ts">
	import { amountTone, formatMoney, formatSignedMoney } from '$lib/money';

	interface Props {
		amount: string;
		commodity: string;
		signed?: boolean;
		class?: string;
	}

	let { amount, commodity, signed = true, class: className = '' }: Props = $props();

	const tone = $derived(amountTone(amount));
	const label = $derived(
		signed ? formatSignedMoney(amount, commodity) : formatMoney(amount, commodity)
	);
</script>

<span
	class="tabular whitespace-nowrap font-medium {tone === 'negative'
		? 'text-[var(--color-negative)]'
		: tone === 'positive'
			? 'text-[var(--color-positive)]'
			: 'text-[var(--color-muted)]'} {className}"
	title={amount.startsWith('-') ? 'Credit / negative amount' : 'Debit / positive amount'}
>
	{label}
</span>
