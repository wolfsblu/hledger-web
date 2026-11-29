<script lang="ts">
	import { Moon, Sun } from 'lucide-svelte';
	import { applyTheme, readStoredTheme, resolveTheme } from '$lib/theme';

	let choice = $state<'system' | 'light' | 'dark'>('system');
	let resolved = $state<'light' | 'dark'>('light');

	$effect(() => {
		choice = readStoredTheme();
		resolved = resolveTheme(choice);
		if (choice !== 'system') return;
		const media = window.matchMedia('(prefers-color-scheme: dark)');
		const onChange = () => {
			resolved = media.matches ? 'dark' : 'light';
		};
		media.addEventListener('change', onChange);
		return () => media.removeEventListener('change', onChange);
	});

	function toggle() {
		const next = resolved === 'dark' ? 'light' : 'dark';
		choice = next;
		resolved = applyTheme(next);
	}
</script>

<button
	type="button"
	class="icon-btn"
	aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
	title={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
	onclick={toggle}
	data-testid="theme-toggle"
>
	{#if resolved === 'dark'}
		<Sun class="size-4" aria-hidden="true" />
	{:else}
		<Moon class="size-4" aria-hidden="true" />
	{/if}
</button>
