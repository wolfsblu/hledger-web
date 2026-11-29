<script lang="ts">
	import type { Transaction } from '@hledger-web/contracts';
	import { Check, Copy, FileText, Hash, Paperclip, X } from 'lucide-svelte';
	import { formatDate } from '$lib/dates';
	import { postingAmountLabel, primaryAmount } from '$lib/money';
	import AmountText from './AmountText.svelte';
	import LoadingSkeleton from './LoadingSkeleton.svelte';
	import StatusBadge from './StatusBadge.svelte';

	interface Props {
		open: boolean;
		transaction: Transaction | null;
		error?: string | null;
		copied?: boolean;
		onclose: () => void;
		oncopy?: () => void;
		onopenaccount?: (account: string) => void;
	}

	let {
		open,
		transaction,
		error = null,
		copied = false,
		onclose,
		oncopy,
		onopenaccount
	}: Props = $props();

	let panel = $state<HTMLElement | null>(null);

	$effect(() => {
		if (!open || typeof document === 'undefined') return;
		const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const bodyOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		const focusableSelector =
			'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
		const onKey = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				onclose();
				return;
			}
			if (event.key !== 'Tab' || !panel) return;
			const focusable = Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector));
			if (focusable.length === 0) return;
			const first = focusable[0]!;
			const last = focusable[focusable.length - 1]!;
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		};
		document.addEventListener('keydown', onKey);
		const timer = window.setTimeout(() => {
			panel?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
		}, 0);
		return () => {
			window.clearTimeout(timer);
			document.removeEventListener('keydown', onKey);
			document.body.style.overflow = bodyOverflow;
			if (previous?.isConnected) previous.focus();
		};
	});

	const total = $derived(transaction ? primaryAmount(transaction) : null);
</script>

{#if open}
	<div class="fixed inset-0 z-50">
		<button
			type="button"
			class="absolute inset-0 cursor-default bg-black/45 backdrop-blur-[1px]"
			aria-label="Close transaction details"
			onclick={onclose}
		></button>
		<div
			bind:this={panel}
			role="dialog"
			aria-modal="true"
			aria-label={transaction ? `Transaction: ${transaction.description}` : 'Transaction details'}
			class="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-[var(--color-line)] bg-[var(--color-panel)] shadow-[var(--shadow-panel)]"
			data-testid="transaction-drawer"
		>
			<div
				class="flex items-center justify-between gap-3 border-b border-[var(--color-line)] px-5 py-4"
			>
				<div>
					<p
						class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--color-subtle)]"
					>
						Transaction
					</p>
					{#if transaction}
						<h2 class="mt-0.5 text-base font-semibold tracking-tight">
							{transaction.description}
						</h2>
					{:else}
						<h2 class="mt-0.5 text-base font-semibold tracking-tight">Details</h2>
					{/if}
				</div>
				<div class="flex items-center gap-1">
					{#if transaction && oncopy}
						<button
							type="button"
							class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-line)] px-2.5 text-[11px] font-medium text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
							onclick={oncopy}
							data-testid="copy-transaction-link"
						>
							{#if copied}
								<Check class="size-3.5 text-[var(--color-positive)]" aria-hidden="true" />
								Copied
							{:else}
								<Copy class="size-3.5" aria-hidden="true" />
								Copy link
							{/if}
						</button>
					{/if}
					<button
						type="button"
						data-autofocus
						class="grid size-9 place-items-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
						aria-label="Close transaction details"
						onclick={onclose}
					>
						<X class="size-4" aria-hidden="true" />
					</button>
				</div>
			</div>

			<div class="scrollbar-thin flex-1 overflow-y-auto px-5 py-5">
				{#if error}
					<p
						class="rounded-lg bg-[var(--color-danger-soft)] p-3 text-sm text-[var(--color-danger)]"
					>
						{error}
					</p>
				{:else if !transaction}
					<LoadingSkeleton rows={6} />
				{:else}
					<div class="space-y-6">
						<div class="flex flex-wrap items-center gap-2">
							<StatusBadge status={transaction.status} />
							<span class="text-xs text-[var(--color-muted)]">{formatDate(transaction.date)}</span>
							{#if transaction.date2}
								<span class="text-xs text-[var(--color-subtle)]">
									secondary {formatDate(transaction.date2)}
								</span>
							{/if}
							{#if transaction.code}
								<span
									class="rounded bg-[var(--color-panel-raised)] px-1.5 py-0.5 font-mono text-[10px]"
								>
									{transaction.code}
								</span>
							{/if}
							{#if transaction.importBatchId}
								<span
									class="inline-flex items-center gap-1 rounded-full bg-[var(--color-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-accent)]"
								>
									<Paperclip class="size-2.5" aria-hidden="true" />
									imported
								</span>
							{/if}
						</div>

						{#if total}
							<div class="rounded-xl border border-[var(--color-line)] bg-[var(--color-bg)] p-4">
								<p
									class="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-subtle)]"
								>
									Largest posting
								</p>
								<p class="mt-1 text-2xl font-semibold">
									<AmountText amount={total.amount} commodity={total.commodity} signed={false} />
								</p>
								<p class="mt-1 text-[11px] text-[var(--color-muted)]">
									Postings sum to zero in the journal; each posting is shown exactly below.
								</p>
							</div>
						{/if}

						{#if transaction.payee && transaction.payee !== transaction.description}
							<dl class="grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1.5 text-xs">
								<dt class="text-[var(--color-muted)]">Payee</dt>
								<dd>{transaction.payee}</dd>
							</dl>
						{/if}

						<section aria-labelledby="postings-heading">
							<h3
								id="postings-heading"
								class="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-subtle)]"
							>
								Postings
							</h3>
							<ul
								class="mt-2 divide-y divide-[var(--color-line)] rounded-xl border border-[var(--color-line)]"
							>
								{#each transaction.postings as posting (posting.index)}
									<li class="flex items-start justify-between gap-3 px-3 py-2.5">
										<div class="min-w-0">
											{#if onopenaccount}
												<button
													type="button"
													class="block max-w-full truncate text-left text-xs font-medium hover:text-[var(--color-accent)] hover:underline"
													onclick={() => onopenaccount(posting.account)}
												>
													{posting.account}
												</button>
											{:else}
												<p class="truncate text-xs font-medium">{posting.account}</p>
											{/if}
											<div
												class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--color-muted)]"
											>
												<span class="font-mono">{posting.status}</span>
												{#each posting.tags as tag (tag.name + tag.value)}
													<span class="rounded bg-[var(--color-panel-raised)] px-1 py-0.5">
														{tag.name}{tag.value ? `: ${tag.value}` : ''}
													</span>
												{/each}
											</div>
											{#if posting.comment}
												<p class="mt-1 text-[11px] text-[var(--color-muted)]">{posting.comment}</p>
											{/if}
										</div>
										<span class="shrink-0 text-right">
											<AmountText
												amount={posting.amount}
												commodity={posting.commodity}
												signed={false}
											/>
											<span class="block text-[9px] text-[var(--color-subtle)]">
												{postingAmountLabel(posting.amount)}
											</span>
										</span>
									</li>
								{/each}
							</ul>
						</section>

						{#if transaction.comment}
							<section>
								<h3
									class="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-subtle)]"
								>
									Comment
								</h3>
								<p
									class="mt-2 whitespace-pre-wrap rounded-xl border border-[var(--color-line)] bg-[var(--color-bg)] p-3 text-xs leading-6 text-[var(--color-muted)]"
								>
									{transaction.comment}
								</p>
							</section>
						{/if}

						{#if transaction.tags.length > 0}
							<section>
								<h3
									class="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-subtle)]"
								>
									Tags
								</h3>
								<div class="mt-2 flex flex-wrap gap-1.5">
									{#each transaction.tags as tag (tag.name + tag.value)}
										<span
											class="rounded-full border border-[var(--color-line)] px-2 py-0.5 text-[11px] text-[var(--color-muted)]"
										>
											{tag.name}{tag.value ? `: ${tag.value}` : ''}
										</span>
									{/each}
								</div>
							</section>
						{/if}

						<section
							class="rounded-xl border border-[var(--color-line)] bg-[var(--color-bg)] p-3 text-[11px] text-[var(--color-muted)]"
						>
							<h3
								class="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-subtle)]"
							>
								Source & identity
							</h3>
							<dl class="mt-2 space-y-1.5">
								<div class="flex gap-2">
									<dt class="flex w-24 shrink-0 items-center gap-1">
										<FileText class="size-3" aria-hidden="true" />File
									</dt>
									<dd class="min-w-0 break-all">
										{#if transaction.source}
											{transaction.source.file}:{transaction.source.start}
										{:else}
											Not enriched yet
										{/if}
									</dd>
								</div>
								<div class="flex gap-2">
									<dt class="flex w-24 shrink-0 items-center gap-1">
										<Hash class="size-3" aria-hidden="true" />Transaction
									</dt>
									<dd class="min-w-0 break-all font-mono text-[10px]">{transaction.id}</dd>
								</div>
								{#if transaction.importBatchId}
									<div class="flex gap-2">
										<dt class="w-24 shrink-0">Import</dt>
										<dd class="min-w-0 break-all font-mono text-[10px]">
											{transaction.importBatchId}
										</dd>
									</div>
								{/if}
								{#if transaction.previousId}
									<div class="flex gap-2">
										<dt class="w-24 shrink-0">Previous ID</dt>
										<dd class="min-w-0 break-all font-mono text-[10px]">
											{transaction.previousId}
										</dd>
									</div>
								{/if}
							</dl>
							<p class="mt-2 text-[10px] text-[var(--color-subtle)]">
								Amounts are exact decimal strings from hledger. No float arithmetic is used.
							</p>
						</section>
					</div>
				{/if}
			</div>
		</div>
	</div>
{/if}
