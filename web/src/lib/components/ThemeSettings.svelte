<script lang="ts">
	import { onMount } from 'svelte';
	import { Monitor, Moon, Sun } from 'lucide-svelte';
	import { applyTheme, readStoredTheme, type ThemeChoice } from '$lib/theme';

	let choice = $state<ThemeChoice>('system');

	onMount(() => {
		choice = readStoredTheme();
	});

	function choose(next: ThemeChoice) {
		choice = next;
		applyTheme(next);
	}

	const options = [
		{ value: 'system' as const, label: 'System', detail: 'Follow OS', icon: Monitor },
		{ value: 'light' as const, label: 'Light', detail: 'Paper', icon: Sun },
		{ value: 'dark' as const, label: 'Dark', detail: 'Night ledger', icon: Moon }
	];
</script>

<fieldset class="panel p-3">
	<legend class="px-1 text-[12px] font-semibold">Appearance</legend>
	<p class="text-[10.5px] text-[var(--color-muted)]">
		Stored on this device and applied before first paint.
	</p>
	<div class="mt-2 grid gap-1 sm:grid-cols-3">
		{#each options as option (option.value)}
			<label
				class="flex cursor-pointer items-center gap-2 border px-2.5 py-2 text-[11px] transition {choice ===
				option.value
					? 'border-[var(--color-accent-line)] bg-[var(--color-accent-soft)] text-[var(--color-text)]'
					: 'border-[var(--color-line)] text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)]'}"
			>
				<input
					type="radio"
					name="theme"
					value={option.value}
					checked={choice === option.value}
					onchange={() => choose(option.value)}
					class="accent-[var(--color-accent)]"
				/>
				<span class="flex min-w-0 items-center gap-1.5">
					<option.icon class="size-3.5 shrink-0" aria-hidden="true" />
					<span class="font-semibold text-[var(--color-text)]">{option.label}</span>
					<span class="truncate text-[10px] text-[var(--color-subtle)]">{option.detail}</span>
				</span>
			</label>
		{/each}
	</div>
</fieldset>
