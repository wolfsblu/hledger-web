<script lang="ts">
	import { CalendarDays, Check, X } from 'lucide-svelte';
	import { DATE_PRESETS, datePresetRange, formatDateRange, type DatePreset } from '$lib/dates';
	import type { Filters } from '$lib/filters';

	interface Props {
		filters: Filters;
		onapply: (range: { from?: string; to?: string }) => void;
	}

	let { filters, onapply }: Props = $props();

	let open = $state(false);
	let root = $state<HTMLDivElement | null>(null);
	let draftFrom = $state('');
	let draftTo = $state('');

	$effect(() => {
		if (!open) return;
		draftFrom = filters.from ?? '';
		draftTo = filters.to ?? '';
		if (typeof document === 'undefined') return;
		const onPointer = (event: PointerEvent) => {
			if (root && event.target instanceof Node && !root.contains(event.target)) open = false;
		};
		const onKey = (event: KeyboardEvent) => {
			if (event.key === 'Escape') open = false;
		};
		document.addEventListener('pointerdown', onPointer);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('pointerdown', onPointer);
			document.removeEventListener('keydown', onKey);
		};
	});

	function applyPreset(preset: DatePreset) {
		onapply(datePresetRange(preset, new Date()));
		open = false;
	}

	function applyCustom() {
		onapply({
			from: draftFrom || undefined,
			to: draftTo || undefined
		});
		open = false;
	}

	function clear() {
		onapply({ from: undefined, to: undefined });
		open = false;
	}

	const label = $derived(formatDateRange(filters.from, filters.to));
	const active = $derived(Boolean(filters.from || filters.to));
</script>

<div class="relative" bind:this={root}>
	<button
		type="button"
		class="inline-flex h-[30px] max-w-[15rem] items-center gap-1.5 rounded-[var(--radius-control)] border px-2 text-[11px] font-medium transition {active
			? 'border-[var(--color-accent-line)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
			: 'border-transparent text-[var(--color-muted)] hover:border-[var(--color-line)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]'}"
		aria-expanded={open}
		aria-haspopup="dialog"
		onclick={() => (open = !open)}
		data-testid="date-range-button"
	>
		<CalendarDays class="size-3.5 shrink-0" aria-hidden="true" />
		<span class="truncate">{label}</span>
	</button>

	{#if open}
		<div
			class="absolute right-0 z-40 mt-1.5 w-[19rem] max-w-[calc(100vw-1.5rem)] border border-[var(--color-line-strong)] bg-[var(--color-panel)] p-2 shadow-[var(--shadow-overlay)]"
			role="dialog"
			aria-label="Date range"
		>
			<p class="section-label px-1.5 pb-1">Presets</p>
			<div class="grid grid-cols-2 gap-0.5">
				{#each DATE_PRESETS as preset (preset.value)}
					<button
						type="button"
						class="h-7 rounded-[2px] px-1.5 text-left text-[11px] font-medium text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
						onclick={() => applyPreset(preset.value)}
					>
						{preset.label}
					</button>
				{/each}
			</div>

			<div class="mt-2 grid grid-cols-2 gap-2 border-t border-[var(--color-line)] pt-2">
				<label class="field-label">
					From
					<input type="date" bind:value={draftFrom} class="input mt-1" />
				</label>
				<label class="field-label">
					To
					<input type="date" bind:value={draftTo} class="input mt-1" />
				</label>
			</div>

			<div
				class="mt-2 flex items-center justify-between gap-2 border-t border-[var(--color-line)] pt-2"
			>
				<button type="button" class="btn-ghost" onclick={clear}>
					<X class="size-3" aria-hidden="true" />
					Clear
				</button>
				<button type="button" class="btn-primary" onclick={applyCustom}>
					<Check class="size-3" aria-hidden="true" />
					Apply range
				</button>
			</div>
		</div>
	{/if}
</div>
