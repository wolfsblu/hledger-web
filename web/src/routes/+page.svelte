<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	type Tone = 'ok' | 'warn' | 'error' | 'idle';

	const components = $derived.by(() => {
		if (!data.health) {
			return [
				{ label: 'API', value: 'offline', detail: data.error, tone: 'error' as Tone },
				{ label: 'Database', value: 'unknown', detail: 'waiting for API', tone: 'idle' as Tone },
				{ label: 'hledger', value: 'unknown', detail: 'waiting for API', tone: 'idle' as Tone },
				{ label: 'Journal', value: 'unknown', detail: 'waiting for API', tone: 'idle' as Tone }
			];
		}

		const map = [
			['Database', data.health.components.database],
			['hledger', data.health.components.hledger],
			['Journal', data.health.components.journal]
		] as const;

		return [
			{
				label: 'API',
				value: data.health.status,
				detail: `v${data.health.version}`,
				tone: data.health.status === 'ok' ? ('ok' as Tone) : ('warn' as Tone)
			},
			...map.map(([label, component]) => ({
				label,
				value: component.status,
				detail: component.detail ?? 'connected',
				tone:
					component.status === 'ok'
						? ('ok' as Tone)
						: component.status === 'degraded'
							? ('warn' as Tone)
							: ('error' as Tone)
			}))
		];
	});

	const toneClass: Record<Tone, string> = {
		ok: 'text-[var(--color-positive)]',
		warn: 'text-[var(--color-warning)]',
		error: 'text-[var(--color-negative)]',
		idle: 'text-[var(--color-muted)]'
	};
</script>

<svelte:head>
	<title>Foundation · hledger-web</title>
</svelte:head>

<header class="max-w-2xl">
	<p class="text-xs font-medium uppercase tracking-[0.2em] text-[var(--color-accent)]">
		Foundation is live
	</p>
	<h1 class="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
		A calmer way to work with hledger.
	</h1>
	<p class="mt-4 text-base leading-7 text-[var(--color-muted)]">
		This is the first vertical slice: the SvelteKit shell, the Fastify API, the Postgres index, and
		the hledger CLI are wired together. Next comes the journal sync and the transaction view.
	</p>
</header>

<section class="mt-10" aria-labelledby="health-heading">
	<div class="flex items-end justify-between gap-4">
		<div>
			<h2 id="health-heading" class="text-sm font-semibold tracking-tight">Service health</h2>
			<p class="mt-1 text-xs text-[var(--color-muted)]">
				Live checks from <code class="font-mono text-[11px]">{data.apiUrl}</code>
			</p>
		</div>
		{#if data.health}
			<span class="text-xs text-[var(--color-muted)]">
				{new Date(data.health.timestamp).toLocaleTimeString()}
			</span>
		{/if}
	</div>

	<div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
		{#each components as component (component.label)}
			<article class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-4">
				<div class="flex items-center justify-between gap-2">
					<h3 class="text-xs font-medium uppercase tracking-[0.12em] text-[var(--color-muted)]">
						{component.label}
					</h3>
					<span class="size-1.5 rounded-full bg-current {toneClass[component.tone]}"></span>
				</div>
				<p class="mt-4 text-xl font-semibold capitalize {toneClass[component.tone]}">
					{component.value}
				</p>
				<p class="mt-1 truncate text-xs text-[var(--color-muted)]" title={component.detail}>
					{component.detail}
				</p>
			</article>
		{/each}
	</div>

	{#if data.error}
		<div
			class="mt-4 rounded-xl border border-[var(--color-negative)]/30 bg-[var(--color-negative)]/5 p-4 text-sm"
		>
			<p class="font-medium text-[var(--color-negative)]">The API is not reachable yet.</p>
			<p class="mt-1 text-[var(--color-muted)]">
				Start the Fastify server with <code class="font-mono text-xs">
					pnpm --filter @hledger-web/server dev
				</code>, then refresh.
			</p>
			<p class="mt-2 font-mono text-[11px] text-[var(--color-muted)]">{data.error}</p>
		</div>
	{/if}
</section>

<section class="mt-10 grid gap-4 lg:grid-cols-[1.4fr_1fr]" aria-labelledby="next-heading">
	<div class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-5">
		<h2 id="next-heading" class="text-sm font-semibold tracking-tight">What is wired</h2>
		<ul class="mt-4 space-y-3 text-sm text-[var(--color-muted)]">
			<li class="flex gap-3">
				<span class="mt-1 size-1.5 shrink-0 rounded-full bg-[var(--color-positive)]"></span>
				<span>
					<strong class="text-[var(--color-text)]">SvelteKit 3 + Svelte 5</strong> with runes, server
					loads, and adapter-node.
				</span>
			</li>
			<li class="flex gap-3">
				<span class="mt-1 size-1.5 shrink-0 rounded-full bg-[var(--color-positive)]"></span>
				<span>
					<strong class="text-[var(--color-text)]">Fastify API</strong> with a typed health endpoint and
					structured logging.
				</span>
			</li>
			<li class="flex gap-3">
				<span class="mt-1 size-1.5 shrink-0 rounded-full bg-[var(--color-positive)]"></span>
				<span>
					<strong class="text-[var(--color-text)]">Postgres + Drizzle</strong> migrations, exact decimal
					helpers, and a dedicated app role.
				</span>
			</li>
			<li class="flex gap-3">
				<span class="mt-1 size-1.5 shrink-0 rounded-full bg-[var(--color-positive)]"></span>
				<span>
					<strong class="text-[var(--color-text)]">hledger CLI adapter</strong> with version detection
					and typed errors.
				</span>
			</li>
		</ul>
	</div>

	<div class="rounded-2xl border border-[var(--color-line)] bg-[var(--color-panel)] p-5">
		<h2 class="text-sm font-semibold tracking-tight">Next</h2>
		<ol class="mt-4 space-y-3 text-sm text-[var(--color-muted)]">
			<li>
				<span class="font-mono text-[11px] text-[var(--color-accent)]">WI-1</span> Journal sync and read
				model
			</li>
			<li>
				<span class="font-mono text-[11px] text-[var(--color-accent)]">WI-2</span> Search and filters
			</li>
			<li>
				<span class="font-mono text-[11px] text-[var(--color-accent)]">WI-3</span> Transactions that feel
				instant
			</li>
		</ol>
		<p
			class="mt-6 border-t border-[var(--color-line)] pt-4 text-xs leading-5 text-[var(--color-muted)]"
		>
			No fake data, no placeholder numbers. Every status on this page comes from a real check.
		</p>
	</div>
</section>
