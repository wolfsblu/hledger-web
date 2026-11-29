<script lang="ts">
	import type { SavedView } from '@hledger-web/contracts';
	import { Pencil, Save, Trash2 } from 'lucide-svelte';
	import Modal from './Modal.svelte';

	interface Props {
		views: SavedView[];
		suggestedName: string;
		onapply: (view: SavedView) => void;
		oncreate: (name: string) => Promise<void>;
		onrename: (view: SavedView, name: string) => Promise<void>;
		ondelete: (view: SavedView) => Promise<void>;
	}

	let { views, suggestedName, onapply, oncreate, onrename, ondelete }: Props = $props();

	let menuOpen = $state(false);
	let root = $state<HTMLDivElement | null>(null);
	let dialog = $state<{ mode: 'create' | 'rename' | 'delete'; view?: SavedView } | null>(null);
	let name = $state('');
	let error = $state('');
	let busy = $state(false);

	$effect(() => {
		if (!menuOpen || typeof document === 'undefined') return;
		const onPointer = (event: PointerEvent) => {
			if (root && event.target instanceof Node && !root.contains(event.target)) menuOpen = false;
		};
		const onKey = (event: KeyboardEvent) => {
			if (event.key === 'Escape') menuOpen = false;
		};
		document.addEventListener('pointerdown', onPointer);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('pointerdown', onPointer);
			document.removeEventListener('keydown', onKey);
		};
	});

	function openCreate() {
		menuOpen = false;
		error = '';
		name = suggestedName;
		dialog = { mode: 'create' };
	}

	function openRename(view: SavedView) {
		menuOpen = false;
		error = '';
		name = view.name;
		dialog = { mode: 'rename', view };
	}

	function openDelete(view: SavedView) {
		menuOpen = false;
		error = '';
		dialog = { mode: 'delete', view };
	}

	function closeDialog() {
		if (busy) return;
		dialog = null;
		error = '';
	}

	async function submit() {
		if (!dialog || busy) return;
		const trimmed = name.trim();
		if (dialog.mode !== 'delete' && !trimmed) {
			error = 'A view needs a name.';
			return;
		}
		busy = true;
		error = '';
		try {
			if (dialog.mode === 'create') await oncreate(trimmed);
			else if (dialog.mode === 'rename' && dialog.view) await onrename(dialog.view, trimmed);
			else if (dialog.mode === 'delete' && dialog.view) await ondelete(dialog.view);
			dialog = null;
		} catch (caught) {
			error = caught instanceof Error ? caught.message : 'The saved view could not be updated.';
		} finally {
			busy = false;
		}
	}

	const dialogTitle = $derived(
		dialog?.mode === 'create'
			? 'Save current view'
			: dialog?.mode === 'rename'
				? 'Rename saved view'
				: 'Delete saved view'
	);
</script>

<div class="relative" bind:this={root}>
	<button
		type="button"
		class="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-panel)] px-2.5 text-xs font-medium text-[var(--color-muted)] transition hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
		aria-expanded={menuOpen}
		onclick={() => (menuOpen = !menuOpen)}
		data-testid="saved-views-button"
	>
		<Save class="size-3.5" aria-hidden="true" />
		Saved views
		{#if views.length > 0}
			<span class="rounded-full bg-[var(--color-panel-raised)] px-1.5 text-[10px]">
				{views.length}
			</span>
		{/if}
	</button>

	{#if menuOpen}
		<div
			class="absolute left-1/2 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl border border-[var(--color-line)] bg-[var(--color-panel)] p-2 shadow-[var(--shadow-panel)] sm:left-auto sm:right-0 sm:translate-x-0"
			role="group"
			aria-label="Saved views"
			data-testid="saved-views-menu"
		>
			{#if views.length === 0}
				<p class="px-2 py-3 text-xs leading-5 text-[var(--color-muted)]">
					No saved views yet. Set filters, then save them here.
				</p>
			{:else}
				<ul class="max-h-64 space-y-0.5 overflow-y-auto">
					{#each views as view (view.id)}
						<li class="flex items-center gap-1 rounded-lg hover:bg-[var(--color-panel-raised)]">
							<button
								type="button"
								class="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left"
								onclick={() => {
									menuOpen = false;
									onapply(view);
								}}
								data-testid={`saved-view-apply-${view.id}`}
							>
								<span class="block truncate text-xs font-medium text-[var(--color-text)]">
									{view.name}
								</span>
								<span class="block truncate text-[10px] text-[var(--color-muted)]">
									{view.query.q ? `“${view.query.q}”` : 'No search'} · {view.sort}
								</span>
							</button>
							<button
								type="button"
								class="rounded p-1 text-[var(--color-muted)] hover:text-[var(--color-text)]"
								aria-label={`Rename ${view.name}`}
								onclick={() => openRename(view)}
							>
								<Pencil class="size-3" aria-hidden="true" />
							</button>
							<button
								type="button"
								class="rounded p-1 text-[var(--color-muted)] hover:text-[var(--color-danger)]"
								aria-label={`Delete ${view.name}`}
								onclick={() => openDelete(view)}
							>
								<Trash2 class="size-3" aria-hidden="true" />
							</button>
						</li>
					{/each}
				</ul>
			{/if}

			<div class="mt-1 border-t border-[var(--color-line)] pt-1">
				<button
					type="button"
					class="w-full rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-panel-raised)]"
					onclick={openCreate}
					data-testid="save-current-view"
				>
					Save current filters…
				</button>
			</div>
		</div>
	{/if}
</div>

<Modal
	open={dialog !== null}
	title={dialogTitle}
	description={dialog?.mode === 'delete'
		? undefined
		: 'The view stores the current filters in the API.'}
	onclose={closeDialog}
>
	{#if dialog?.mode === 'delete'}
		<div class="space-y-4">
			<p class="text-sm text-[var(--color-muted)]">
				Delete <strong class="text-[var(--color-text)]">{dialog.view?.name}</strong>? This removes
				the stored filter set. Transactions are not affected.
			</p>
			{#if error}<p class="text-xs text-[var(--color-danger)]" role="alert">{error}</p>{/if}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-text)]"
					onclick={closeDialog}
					disabled={busy}
				>
					Cancel
				</button>
				<button
					type="button"
					class="rounded-lg bg-[var(--color-danger)] px-3 py-1.5 text-xs font-semibold text-[var(--color-danger-contrast)] disabled:opacity-50"
					onclick={submit}
					disabled={busy}
					data-testid="confirm-delete-view"
				>
					{busy ? 'Deleting…' : 'Delete view'}
				</button>
			</div>
		</div>
	{:else}
		<form
			class="space-y-4"
			onsubmit={(event) => {
				event.preventDefault();
				void submit();
			}}
		>
			<label class="block text-xs font-medium text-[var(--color-muted)]">
				Name
				<input
					data-autofocus
					type="text"
					bind:value={name}
					maxlength="120"
					required
					class="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)]"
					data-testid="saved-view-name"
				/>
			</label>
			{#if error}<p class="text-xs text-[var(--color-danger)]" role="alert">{error}</p>{/if}
			<div class="flex justify-end gap-2">
				<button
					type="button"
					class="rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--color-muted)] hover:text-[var(--color-text)]"
					onclick={closeDialog}
					disabled={busy}
				>
					Cancel
				</button>
				<button
					type="submit"
					class="rounded-lg bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent-contrast)] disabled:opacity-50"
					disabled={busy}
					data-testid="save-view-submit"
				>
					{busy ? 'Saving…' : dialog?.mode === 'rename' ? 'Rename view' : 'Save view'}
				</button>
			</div>
		</form>
	{/if}
</Modal>
