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
		{
			value: 'system' as const,
			label: 'System',
			detail: 'Follow the OS preference',
			icon: Monitor
		},
		{ value: 'light' as const, label: 'Light', detail: 'Warm paper palette', icon: Sun },
		{ value: 'dark' as const, label: 'Dark', detail: 'Low-glare graphite palette', icon: Moon }
	];
</script>

<fieldset class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
	<legend class="px-1 text-sm font-semibold tracking-tight">Appearance</legend>
	<p class="text-[11px] text-[var(--color-muted)]">
		The choice is stored in this browser and applied before first paint.
	</p>
	<div class="mt-3 grid gap-2 sm:grid-cols-3">
		{#each options as option (option.value)}
			<label
				class="flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-xs transition {choice ===
				option.value
					? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]'
					: 'border-[var(--color-line)] hover:bg-[var(--color-panel-raised)]'}"
			>
				<input
					type="radio"
					name="theme"
					value={option.value}
					checked={choice === option.value}
					onchange={() => choose(option.value)}
					class="mt-0.5 accent-[var(--color-accent)]"
				/>
				<span>
					<span class="flex items-center gap-1.5 font-semibold text-[var(--color-text)]">
						<option.icon class="size-3.5" aria-hidden="true" />
						{option.label}
					</span>
					<span class="mt-0.5 block text-[10px] text-[var(--color-muted)]">{option.detail}</span>
				</span>
			</label>
		{/each}
	</div>
</fieldset>
