<script lang="ts">
	import { resolve } from '$app/paths';
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>hledger-web</title>
	<meta
		name="description"
		content="A polished, self-hosted web interface for hledger with a learning CSV importer."
	/>
</svelte:head>

<div class="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
	<aside
		class="border-b border-[var(--color-line)] bg-[var(--color-panel)]/80 px-5 py-5 backdrop-blur lg:min-h-screen lg:border-b-0 lg:border-r"
	>
		<a href={resolve('/')} class="flex items-center gap-3" aria-label="hledger-web home">
			<span
				class="grid size-9 place-items-center rounded-xl bg-[var(--color-accent)] text-sm font-black text-[#1a1205]"
			>
				h
			</span>
			<span>
				<span class="block text-sm font-semibold tracking-tight">hledger-web</span>
				<span class="block text-[11px] uppercase tracking-[0.18em] text-[var(--color-muted)]">
					Foundation
				</span>
			</span>
		</a>

		<nav class="mt-8 space-y-1 text-sm" aria-label="Primary">
			<a
				href={resolve('/')}
				class="flex items-center justify-between rounded-lg bg-[var(--color-panel-raised)] px-3 py-2 font-medium text-[var(--color-text)]"
				aria-current="page"
			>
				<span>Overview</span>
				<span class="text-[10px] uppercase tracking-widest text-[var(--color-accent)]">now</span>
			</a>
		</nav>

		<div class="mt-8 rounded-xl border border-[var(--color-line)] p-3 text-xs leading-5">
			<p class="font-medium text-[var(--color-text)]">Plain text is the source of truth.</p>
			<p class="mt-1 text-[var(--color-muted)]">
				The ledger stays in your journal. The database is a rebuildable index.
			</p>
		</div>

		<p class="mt-8 text-[11px] leading-5 text-[var(--color-muted)] lg:absolute lg:bottom-5">
			WI-0 · foundation and health checks
		</p>
	</aside>

	<main class="px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
		<div class="mx-auto max-w-5xl">
			{@render children()}
		</div>
	</main>
</div>
