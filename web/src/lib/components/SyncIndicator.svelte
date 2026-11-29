<script lang="ts">
	import { resolve } from '$app/paths';
	import type { JournalStatus } from '@hledger-web/contracts';
	import { formatTimestamp } from '$lib/dates';

	interface Props {
		journal: JournalStatus | null;
		compact?: boolean;
	}

	let { journal, compact = false }: Props = $props();

	const state = $derived.by(() => {
		if (!journal) {
			return { tone: 'danger', label: 'API offline', detail: 'Journal status unavailable' };
		}
		if (journal.sync.running || journal.state === 'syncing') {
			return { tone: 'warn', label: 'Syncing', detail: 'Reading the journal' };
		}
		if (journal.lastError) {
			return {
				tone: journal.lastSuccessAt ? 'warn' : 'danger',
				label: journal.lastSuccessAt ? 'Stale' : 'Sync error',
				detail: journal.lastError.message
			};
		}
		return {
			tone: 'ok',
			label: 'Synced',
			detail: `Generation ${journal.generation} · ${formatTimestamp(journal.lastSuccessAt)}`
		};
	});

	const dotClass = $derived(
		state.tone === 'ok'
			? 'bg-[var(--color-ok)]'
			: state.tone === 'warn'
				? 'bg-[var(--color-warning)]'
				: 'bg-[var(--color-danger)]'
	);
</script>

<a
	href={resolve('/settings')}
	class="inline-flex h-[30px] items-center gap-1.5 rounded-[var(--radius-control)] border border-transparent px-2 text-[11px] text-[var(--color-muted)] hover:border-[var(--color-line)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
	title={state.detail}
	data-testid="sync-status"
>
	<span class="relative flex size-1.5 shrink-0">
		{#if journal?.sync.running || journal?.state === 'syncing'}
			<span class="absolute inline-flex size-1.5 animate-ping rounded-full {dotClass} opacity-60"
			></span>
		{/if}
		<span class="relative inline-flex size-1.5 rounded-full {dotClass}"></span>
	</span>
	{#if !compact}
		<span class="truncate">{state.label}</span>
	{:else}
		<span class="hidden truncate lg:inline">{state.label}</span>
	{/if}
	<span class="sr-only">, {state.detail}</span>
</a>
