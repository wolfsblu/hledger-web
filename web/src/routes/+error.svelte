<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { CircleAlert } from 'lucide-svelte';
</script>

<svelte:head>
	<title>{page.status} · hledger-web</title>
</svelte:head>

<div class="mx-auto max-w-2xl py-12">
	<div class="rounded-2xl border border-[var(--color-danger)]/35 bg-[var(--color-danger-soft)] p-6">
		<p
			class="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[var(--color-danger)]"
		>
			<CircleAlert class="size-4" aria-hidden="true" />
			Error {page.status}
		</p>
		<h1 class="mt-4 text-2xl font-semibold tracking-tight">The page could not be loaded.</h1>
		<p class="mt-3 text-sm leading-6 text-[var(--color-muted)]">
			{page.error?.message ?? 'The request could not be completed.'}
		</p>
		<div class="mt-6 flex flex-wrap gap-2">
			<a
				href={resolve('/transactions')}
				class="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-[var(--color-accent-contrast)]"
			>
				Back to transactions
			</a>
			<a
				href={resolve('/')}
				class="rounded-lg border border-[var(--color-line-strong)] px-4 py-2 text-sm font-semibold hover:bg-[var(--color-panel-raised)]"
			>
				Dashboard
			</a>
		</div>
		<p class="mt-4 text-xs text-[var(--color-muted)]">
			If the API is down, start the Fastify server and check the journal status in settings.
		</p>
	</div>
</div>
