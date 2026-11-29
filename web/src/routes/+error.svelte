<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<svelte:head>
	<title>{page.status} · hledger-web</title>
</svelte:head>

<div class="mx-auto max-w-xl py-16">
	<p class="font-mono text-xs uppercase tracking-[0.2em] text-[var(--color-negative)]">
		Error {page.status}
	</p>
	<h1 class="mt-4 text-3xl font-semibold tracking-tight">Something went sideways.</h1>
	<p class="mt-3 text-[var(--color-muted)]">
		{page.error?.message ?? 'The request could not be completed.'}
	</p>
	<a
		href={resolve('/')}
		class="mt-8 inline-flex rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-[#1a1205]"
	>
		Back to overview
	</a>
</div>
