<script lang="ts">
	import { untrack } from 'svelte';
	import type { AccountTreeNode } from '@hledger-web/contracts';
	import { DATE_PRESETS, datePresetRange, type DatePreset } from '$lib/dates';
	import { STATUS_OPTIONS, filtersKey, type Filters } from '$lib/filters';
	import AccountTreePicker from './AccountTreePicker.svelte';
	import Modal from './Modal.svelte';

	interface Props {
		open: boolean;
		variant?: 'drawer' | 'inline';
		filters: Filters;
		accounts: AccountTreeNode[];
		commodities: string[];
		desktopHeight?: number;
		onapply: (patch: Filters) => void;
		onclear: () => void;
		onclose: () => void;
	}

	let {
		open,
		variant = 'drawer',
		filters,
		accounts,
		commodities,
		desktopHeight,
		onapply,
		onclear,
		onclose
	}: Props = $props();

	let account = $state(untrack(() => filters.account ?? ''));
	let from = $state(untrack(() => filters.from ?? ''));
	let to = $state(untrack(() => filters.to ?? ''));
	let status = $state(untrack(() => filters.status ?? ''));
	let minAmount = $state(untrack(() => filters.minAmount ?? ''));
	let maxAmount = $state(untrack(() => filters.maxAmount ?? ''));
	let commodity = $state(untrack(() => filters.commodity ?? ''));
	let lastSyncKey = '';
	let amountTimer: ReturnType<typeof setTimeout> | null = null;

	const syncKey = $derived(`${variant}|${open}|${filtersKey(filters)}`);

	$effect(() => {
		const active = variant === 'inline' || open;
		if (!active) {
			lastSyncKey = '';
			if (amountTimer) {
				clearTimeout(amountTimer);
				amountTimer = null;
			}
			return;
		}
		if (syncKey === lastSyncKey) return;
		lastSyncKey = syncKey;
		if (amountTimer) {
			clearTimeout(amountTimer);
			amountTimer = null;
		}
		account = filters.account ?? '';
		from = filters.from ?? '';
		to = filters.to ?? '';
		status = filters.status ?? '';
		minAmount = filters.minAmount ?? '';
		maxAmount = filters.maxAmount ?? '';
		commodity = filters.commodity ?? '';
	});

	$effect(() => {
		return () => {
			if (amountTimer) clearTimeout(amountTimer);
		};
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

	function applyCurrent() {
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
	}

	function applyPreset(preset: DatePreset) {
		const range = datePresetRange(preset, new Date());
		from = range.from ?? '';
		to = range.to ?? '';
		applyCurrent();
	}

	function scheduleAmountApply() {
		if (amountTimer) clearTimeout(amountTimer);
		amountTimer = setTimeout(() => {
			amountTimer = null;
			applyCurrent();
		}, 300);
	}

	function flushAmountApply() {
		if (amountTimer) {
			clearTimeout(amountTimer);
			amountTimer = null;
		}
		applyCurrent();
	}

	function clear() {
		onclear();
	}
</script>

{#snippet body()}
	<div class="flex min-h-0 flex-1 flex-col gap-4">
		<section class="shrink-0">
			<h3 class="section-label">Period</h3>
			<div class="mt-1.5 grid grid-cols-2 gap-px bg-[var(--color-line)]">
				{#each DATE_PRESETS as preset (preset.value)}
					<button
						type="button"
						class="bg-[var(--color-panel)] px-1.5 py-1 text-left text-[10.5px] text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
						onclick={() => applyPreset(preset.value)}
					>
						{preset.label}
					</button>
				{/each}
			</div>
			<div class="mt-1.5 grid grid-cols-2 gap-1.5">
				<label class="field-label">
					From
					<input
						type="date"
						value={from}
						onchange={(event) => {
							from = event.currentTarget.value;
							applyCurrent();
						}}
						class="input mt-1 h-[26px] text-[11px]"
					/>
				</label>
				<label class="field-label">
					To
					<input
						type="date"
						value={to}
						onchange={(event) => {
							to = event.currentTarget.value;
							applyCurrent();
						}}
						class="input mt-1 h-[26px] text-[11px]"
					/>
				</label>
			</div>
		</section>

		<section class="shrink-0">
			<h3 class="section-label">Classification</h3>
			<div class="mt-1.5 grid grid-cols-2 gap-1.5">
				<label class="field-label">
					Status
					<select
						value={status}
						onchange={(event) => {
							status = event.currentTarget.value;
							applyCurrent();
						}}
						class="select mt-1 h-[26px] text-[11px]"
					>
						<option value="">Any</option>
						{#each STATUS_OPTIONS as option (option.value)}
							<option value={option.value}>{option.label}</option>
						{/each}
					</select>
				</label>

				<label class="field-label">
					Commodity
					<select
						value={commodity}
						onchange={(event) => {
							commodity = event.currentTarget.value;
							applyCurrent();
						}}
						class="select mt-1 h-[26px] text-[11px]"
					>
						<option value="">Any</option>
						{#each commodities as option (option)}
							<option value={option}>{option}</option>
						{/each}
					</select>
				</label>
			</div>
		</section>

		<section class="shrink-0">
			<h3 class="section-label">Amount range</h3>
			<div class="mt-1.5 grid grid-cols-2 gap-1.5">
				<label class="field-label">
					Minimum
					<input
						type="text"
						inputmode="decimal"
						value={minAmount}
						oninput={(event) => {
							minAmount = event.currentTarget.value;
							scheduleAmountApply();
						}}
						onblur={flushAmountApply}
						onkeydown={(event) => {
							if (event.key === 'Enter') {
								event.preventDefault();
								flushAmountApply();
							}
						}}
						placeholder="-100.00"
						class="input mt-1 h-[26px] text-[11px]"
					/>
				</label>
				<label class="field-label">
					Maximum
					<input
						type="text"
						inputmode="decimal"
						value={maxAmount}
						oninput={(event) => {
							maxAmount = event.currentTarget.value;
							scheduleAmountApply();
						}}
						onblur={flushAmountApply}
						onkeydown={(event) => {
							if (event.key === 'Enter') {
								event.preventDefault();
								flushAmountApply();
							}
						}}
						placeholder="100.00"
						class="input mt-1 h-[26px] text-[11px]"
					/>
				</label>
			</div>
		</section>

		<section class="flex min-h-36 flex-1 flex-col border-t border-[var(--color-line)] pt-3">
			<h3 class="section-label shrink-0">Account</h3>
			<div class="mt-1.5 min-h-0 flex-1">
				<AccountTreePicker
					nodes={accounts}
					value={account}
					onselect={(name) => {
						account = name;
						applyCurrent();
					}}
				/>
			</div>
		</section>

		{#if amountError || rangeError}
			<p class="text-[10.5px] text-[var(--color-danger)]" role="alert">
				{amountError || rangeError}
			</p>
		{/if}
	</div>
{/snippet}

{#snippet footer()}
	<div class="flex items-center justify-between gap-3">
		<span class="text-[10px] text-[var(--color-subtle)]">Changes apply instantly</span>
		<button type="button" class="btn" onclick={clear} data-testid="filter-clear">
			Clear all
		</button>
	</div>
{/snippet}

{#if variant === 'inline'}
	<aside
		class="sticky top-0 hidden h-[calc(100vh-12rem)] min-h-[24rem] w-[15.5rem] shrink-0 flex-col overflow-hidden border border-[var(--color-line)] bg-[var(--color-panel)] 2xl:flex"
		style={desktopHeight ? `height: ${desktopHeight}px` : undefined}
		aria-label="Filters"
	>
		<div class="shrink-0 border-b border-[var(--color-line)] px-3 py-2">
			<h2 class="text-[12px] font-semibold tracking-tight">Filters</h2>
			<p class="text-[10px] text-[var(--color-subtle)]">URL-backed · applies instantly</p>
		</div>
		<div class="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-2.5">
			{@render body()}
		</div>
		<div class="shrink-0 border-t border-[var(--color-line)] px-2.5 py-1.5">
			{@render footer()}
		</div>
	</aside>
{:else}
	<Modal
		{open}
		title="Filters"
		description="Filters live in the URL and apply instantly."
		variant="left"
		bodyClass="flex flex-col"
		{onclose}
		{footer}
	>
		{@render body()}
	</Modal>
{/if}
