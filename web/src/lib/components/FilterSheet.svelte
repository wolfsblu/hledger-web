<script lang="ts">
	import { DATE_PRESETS, datePresetRange, type DatePreset } from '$lib/dates';
	import { STATUS_OPTIONS, type Filters } from '$lib/filters';
	import type { AccountTreeNode } from '@hledger-web/contracts';
	import AccountTreePicker from './AccountTreePicker.svelte';
	import Modal from './Modal.svelte';

	interface Props {
		open: boolean;
		filters: Filters;
		accounts: AccountTreeNode[];
		commodities: string[];
		onapply: (patch: Filters) => void;
		onclear: () => void;
		onclose: () => void;
	}

	let { open, filters, accounts, commodities, onapply, onclear, onclose }: Props = $props();

	let account = $state('');
	let from = $state('');
	let to = $state('');
	let status = $state('');
	let minAmount = $state('');
	let maxAmount = $state('');
	let commodity = $state('');

	$effect(() => {
		if (!open) return;
		account = filters.account ?? '';
		from = filters.from ?? '';
		to = filters.to ?? '';
		status = filters.status ?? '';
		minAmount = filters.minAmount ?? '';
		maxAmount = filters.maxAmount ?? '';
		commodity = filters.commodity ?? '';
	});

	const amountPattern = /^-?\d+(?:\.\d+)?$/;
	const amountError = $derived.by(() => {
		if (minAmount && !amountPattern.test(minAmount)) return 'Minimum amount must be a decimal.';
		if (maxAmount && !amountPattern.test(maxAmount)) return 'Maximum amount must be a decimal.';
		return '';
	});
	const rangeError = $derived(
		from && to && from > to ? 'The start date is after the end date.' : ''
	);
	const invalid = $derived(Boolean(amountError || rangeError));

	function applyPreset(preset: DatePreset) {
		const range = datePresetRange(preset, new Date());
		from = range.from ?? '';
		to = range.to ?? '';
	}

	function apply() {
		if (invalid) return;
		onapply({
			from: from || undefined,
			to: to || undefined,
			account: account || undefined,
			status: status ? (status as Filters['status']) : undefined,
			minAmount: minAmount || undefined,
			maxAmount: maxAmount || undefined,
			commodity: commodity || undefined
		});
		onclose();
	}

	function clear() {
		onclear();
		onclose();
	}
</script>

<Modal
	{open}
	title="Filters"
	description="Filters are stored in the URL and survive refresh."
	{onclose}
>
	<div class="space-y-5">
		<section>
			<h3 class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--color-subtle)]">
				Date
			</h3>
			<div class="mt-2 flex flex-wrap gap-1">
				{#each DATE_PRESETS as preset (preset.value)}
					<button
						type="button"
						class="rounded-full border border-[var(--color-line)] px-2.5 py-1 text-[11px] text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
						onclick={() => applyPreset(preset.value)}
					>
						{preset.label}
					</button>
				{/each}
			</div>
			<div class="mt-2 grid grid-cols-2 gap-2">
				<label class="block text-[11px] font-medium text-[var(--color-muted)]">
					From
					<input
						type="date"
						bind:value={from}
						class="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-2 py-1.5 text-xs text-[var(--color-text)]"
					/>
				</label>
				<label class="block text-[11px] font-medium text-[var(--color-muted)]">
					To
					<input
						type="date"
						bind:value={to}
						class="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-2 py-1.5 text-xs text-[var(--color-text)]"
					/>
				</label>
			</div>
		</section>

		<div class="grid gap-3 sm:grid-cols-2">
			<label class="block text-[11px] font-medium text-[var(--color-muted)]">
				Status
				<select
					bind:value={status}
					class="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-2 py-1.5 text-xs text-[var(--color-text)]"
				>
					<option value="">Any status</option>
					{#each STATUS_OPTIONS as option (option.value)}
						<option value={option.value}>{option.label}</option>
					{/each}
				</select>
			</label>

			<label class="block text-[11px] font-medium text-[var(--color-muted)]">
				Commodity
				<select
					bind:value={commodity}
					class="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-2 py-1.5 text-xs text-[var(--color-text)]"
				>
					<option value="">Any commodity</option>
					{#each commodities as option (option)}
						<option value={option}>{option}</option>
					{/each}
				</select>
			</label>
		</div>

		<section>
			<h3 class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--color-subtle)]">
				Amount
			</h3>
			<div class="mt-2 grid grid-cols-2 gap-2">
				<label class="block text-[11px] font-medium text-[var(--color-muted)]">
					Minimum
					<input
						type="text"
						inputmode="decimal"
						bind:value={minAmount}
						placeholder="-100.00"
						class="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-2 py-1.5 text-xs text-[var(--color-text)]"
					/>
				</label>
				<label class="block text-[11px] font-medium text-[var(--color-muted)]">
					Maximum
					<input
						type="text"
						inputmode="decimal"
						bind:value={maxAmount}
						placeholder="100.00"
						class="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-2 py-1.5 text-xs text-[var(--color-text)]"
					/>
				</label>
			</div>
		</section>

		<section>
			<h3 class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--color-subtle)]">
				Account
			</h3>
			<div class="mt-2">
				<AccountTreePicker nodes={accounts} value={account} onselect={(name) => (account = name)} />
			</div>
		</section>

		{#if amountError || rangeError}
			<p class="text-xs text-[var(--color-danger)]" role="alert">{amountError || rangeError}</p>
		{/if}

		<div
			class="sticky bottom-0 z-10 -mx-5 -mb-4 mt-4 flex items-center justify-between gap-2 border-t border-[var(--color-line)] bg-[var(--color-panel)] px-5 py-3"
		>
			<button
				type="button"
				class="rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-text)]"
				onclick={clear}
			>
				Clear all filters
			</button>
			<button
				type="button"
				class="rounded-lg bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent-contrast)] disabled:cursor-not-allowed disabled:opacity-50"
				disabled={invalid}
				onclick={apply}
			>
				Apply filters
			</button>
		</div>
	</div>
</Modal>
