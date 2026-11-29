<script lang="ts">
	import { resolve } from '$app/paths';
	import type { JournalStatus } from '@hledger-web/contracts';
	import { formatTimestamp } from '$lib/dates';

	interface Props {
		journal: JournalStatus | null;
	}

	let { journal }: Props = $props();

	const state = $derived.by(() => {
		if (!journal) {
			return { tone: 'danger', label: 'API offline', detail: 'Journal status unavailable' };
		}
		if (journal.sync.running || journal.state === 'syncing') {
			return { tone: 'warn', label: 'Syncing…', detail: 'Reading the journal' };
		}
		if (journal.lastError) {
			return {
				tone: journal.lastSuccessAt ? 'warn' : 'danger',
				label: journal.lastSuccessAt ? 'Stale index' : 'Sync error',
				detail: journal.lastError.message
			};
		}
		return {
			tone: 'ok',
			label: 'Journal synced',
			detail: `Generation ${journal.generation} · ${formatTimestamp(journal.lastSuccessAt)}`
		};
	});

	const dotClass = $derived(
		state.tone === 'ok'
			? 'bg-[var(--color-positive)]'
			: state.tone === 'warn'
				? 'bg-[var(--color-warning)]'
				: 'bg-[var(--color-danger)]'
	);
</script>

<a
	href={resolve('/settings')}
	class="inline-flex max-w-[15rem] items-center gap-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-panel)] px-2.5 py-1.5 text-xs text-[var(--color-muted)] transition hover:bg-[var(--color-panel-raised)]"
	title={state.detail}
	data-testid="sync-status"
>
	<span class="relative flex size-2 shrink-0">
		{#if journal?.sync.running || journal?.state === 'syncing'}
			<span class="absolute inline-flex size-2 animate-ping rounded-full {dotClass} opacity-60"
			></span>
		{/if}
		<span class="relative inline-flex size-2 rounded-full {dotClass}"></span>
	</span>
	<span class="truncate">{state.label}</span>
	<span class="sr-only">, {state.detail}</span>
</a>
