<script lang="ts">
	import { amountTone, formatMoney, formatSignedMoney } from '$lib/money';

	interface Props {
		amount: string;
		commodity: string;
		signed?: boolean;
		/** Render the magnitude only; the column already carries the sign. */
		bare?: boolean;
		/** `auto` uses accounting tones, `neutral` keeps the row readable. */
		tone?: 'auto' | 'neutral' | 'brass';
		class?: string;
	}

	let {
		amount,
		commodity,
		signed = true,
		bare = false,
		tone = 'auto',
		class: className = ''
	}: Props = $props();

	const sign = $derived(amountTone(amount));
	const magnitude = $derived(amount.startsWith('-') ? amount.slice(1) : amount);
	const label = $derived(
		bare
			? formatMoney(magnitude, commodity, { group: true })
			: signed
				? formatSignedMoney(amount, commodity, { group: true })
				: formatMoney(amount, commodity, { group: true })
	);
	const toneClass = $derived(
		tone === 'neutral'
			? 'text-[var(--color-text)]'
			: tone === 'brass'
				? 'text-[var(--color-brass)]'
				: sign === 'negative'
					? 'text-[var(--color-credit)]'
					: sign === 'positive'
						? 'text-[var(--color-debit)]'
						: 'text-[var(--color-subtle)]'
	);
</script>

<span
	class="amount whitespace-nowrap {toneClass} {className}"
	title={amount.startsWith('-') ? 'Credit' : 'Debit'}
>
	{label}
</span>
