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
</script>

<div class="relative" bind:this={root}>
	<button
		type="button"
		class="inline-flex h-9 max-w-[18rem] items-center gap-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-panel)] px-2.5 text-xs font-medium text-[var(--color-muted)] transition hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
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
			class="absolute left-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--color-line)] bg-[var(--color-panel)] p-3 shadow-[var(--shadow-panel)] sm:left-auto sm:right-0"
			role="dialog"
			aria-label="Date range"
		>
			<div class="grid grid-cols-2 gap-1">
				{#each DATE_PRESETS as preset (preset.value)}
					<button
						type="button"
						class="rounded-lg px-2 py-1.5 text-left text-xs font-medium text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
						onclick={() => applyPreset(preset.value)}
					>
						{preset.label}
					</button>
				{/each}
			</div>

			<div class="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--color-line)] pt-3">
				<label class="block text-[11px] font-medium text-[var(--color-muted)]">
					From
					<input
						type="date"
						bind:value={draftFrom}
						class="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-2 py-1.5 text-xs text-[var(--color-text)]"
					/>
				</label>
				<label class="block text-[11px] font-medium text-[var(--color-muted)]">
					To
					<input
						type="date"
						bind:value={draftTo}
						class="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-2 py-1.5 text-xs text-[var(--color-text)]"
					/>
				</label>
			</div>

			<div class="mt-3 flex items-center justify-between gap-2">
				<button
					type="button"
					class="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-[var(--color-muted)] hover:text-[var(--color-text)]"
					onclick={clear}
				>
					<X class="size-3.5" aria-hidden="true" />
					Clear
				</button>
				<button
					type="button"
					class="inline-flex items-center gap-1 rounded-lg bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent-contrast)]"
					onclick={applyCustom}
				>
					<Check class="size-3.5" aria-hidden="true" />
					Apply range
				</button>
			</div>
		</div>
	{/if}
</div>
