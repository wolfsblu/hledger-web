<script lang="ts">
	import type { Transaction } from '@hledger-web/contracts';
	import { Check, Copy, ExternalLink, FileText, Hash, Paperclip, X } from 'lucide-svelte';
	import { formatDate, weekdayShort } from '$lib/dates';
	import { formatMoney, primaryAmount, sumByCommodity } from '$lib/money';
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

	// The inspector is non-modal: it never traps focus or locks the page. The app
	// shell owns scrolling, so the only job here is Escape and focus restoration.
	$effect(() => {
		if (!open || typeof document === 'undefined') return;
		const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const onKey = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				onclose();
			}
		};
		document.addEventListener('keydown', onKey);
		const timer = window.setTimeout(() => {
			panel?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
		}, 0);
		return () => {
			window.clearTimeout(timer);
			document.removeEventListener('keydown', onKey);
			if (previous?.isConnected) previous.focus();
		};
	});

	const total = $derived(transaction ? primaryAmount(transaction) : null);
	const totalMagnitude = $derived(
		total && total.amount.startsWith('-') ? total.amount.slice(1) : total?.amount
	);
	const totals = $derived(transaction ? sumByCommodity(transaction.postings) : []);
	const balanced = $derived(totals.every((entry) => entry.debit === entry.credit));
</script>

{#if open}
	<button
		type="button"
		class="fixed inset-0 z-40 cursor-default bg-black/35 2xl:hidden"
		aria-label="Close transaction details"
		tabindex="-1"
		onclick={onclose}
	></button>
	<div
		bind:this={panel}
		role="dialog"
		aria-label={transaction ? `Transaction: ${transaction.description}` : 'Transaction details'}
		class="fixed inset-y-0 right-0 z-50 flex w-full max-w-[27rem] animate-[inspector-in_150ms_ease-out] flex-col border-l border-[var(--color-line-strong)] bg-[var(--color-panel)] shadow-[var(--shadow-overlay)] 2xl:static 2xl:z-auto 2xl:h-full 2xl:w-[var(--inspector-w)] 2xl:max-w-none 2xl:shrink-0 2xl:animate-none 2xl:shadow-none"
		data-testid="transaction-drawer"
	>
		<div
			class="flex h-[44px] shrink-0 items-center justify-between gap-2 border-b border-[var(--color-line)] px-3"
		>
			<div class="flex min-w-0 items-center gap-2">
				<span class="section-label">Transaction</span>
				{#if transaction}
					<span class="text-[10px] text-[var(--color-subtle)]">·</span>
					<span class="truncate text-[10px] text-[var(--color-subtle)]">
						{formatDate(transaction.date)}
					</span>
				{/if}
			</div>
			<div class="flex items-center gap-0.5">
				{#if transaction && oncopy}
					<button
						type="button"
						class="btn h-7 border-transparent px-1.5"
						onclick={oncopy}
						data-testid="copy-transaction-link"
						title="Copy a deep link to this transaction"
					>
						{#if copied}
							<Check class="size-3 text-[var(--color-ok)]" aria-hidden="true" />
							Copied
						{:else}
							<Copy class="size-3" aria-hidden="true" />
							Copy link
						{/if}
					</button>
				{/if}
				<button
					type="button"
					data-autofocus
					class="icon-btn size-7"
					aria-label="Close transaction details"
					onclick={onclose}
				>
					<X class="size-3.5" aria-hidden="true" />
				</button>
			</div>
		</div>

		<div class="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
			{#if error}
				<div
					class="m-3 border border-[var(--color-danger)]/40 bg-[var(--color-danger-soft)] p-3 text-[11.5px] text-[var(--color-danger)]"
				>
					{error}
				</div>
			{:else if !transaction}
				<LoadingSkeleton rows={7} />
			{:else}
				<div class="border-b border-[var(--color-line)] px-4 py-3">
					<div class="flex items-center justify-between gap-3">
						<div class="flex items-center gap-2 text-[10.5px] text-[var(--color-muted)]">
							<StatusBadge status={transaction.status} />
							<span class="h-3 w-px bg-[var(--color-line)]"></span>
							<span>{formatDate(transaction.date)}</span>
							<span class="text-[var(--color-subtle)]">{weekdayShort(transaction.date)}</span>
						</div>
						{#if transaction.code}
							<span
								class="mono border border-[var(--color-line)] px-1.5 py-0.5 text-[9.5px] text-[var(--color-muted)]"
							>
								{transaction.code}
							</span>
						{/if}
					</div>

					<h2 class="mt-2 text-[17px] font-semibold leading-6 tracking-tight">
						{transaction.description}
					</h2>
					{#if transaction.payee && transaction.payee !== transaction.description}
						<p class="mt-0.5 text-[11px] text-[var(--color-muted)]">{transaction.payee}</p>
					{/if}

					{#if total}
						<div
							class="mt-3 flex items-end justify-between gap-3 border-t border-[var(--color-line)] pt-2.5"
						>
							<div>
								<p class="section-label">
									{total.amount.startsWith('-') ? 'Largest credit' : 'Largest debit'}
								</p>
								<p
									class="amount mt-0.5 text-[24px] leading-none {total.amount.startsWith('-')
										? 'text-[var(--color-credit)]'
										: 'text-[var(--color-debit)]'}"
								>
									{formatMoney(totalMagnitude ?? total.amount, total.commodity, { group: true })}
								</p>
							</div>
							<span class="chip {balanced ? 'chip-accent' : ''}">
								{balanced ? 'Balanced' : 'Unbalanced'}
							</span>
						</div>
					{/if}

					<div class="mt-2 flex flex-wrap items-center gap-1.5">
						{#if transaction.date2}
							<span class="chip">Secondary {formatDate(transaction.date2)}</span>
						{/if}
						{#if transaction.importBatchId}
							<span class="chip chip-brass">
								<Paperclip class="size-2.5" aria-hidden="true" />
								Imported
							</span>
						{/if}
						{#each transaction.tags as tag (tag.name + tag.value)}
							<span class="chip">
								{tag.name}{tag.value ? `: ${tag.value}` : ''}
							</span>
						{/each}
					</div>
				</div>

				<section class="px-4 py-3" aria-labelledby="postings-heading">
					<div class="flex items-center justify-between">
						<h3 id="postings-heading" class="text-[11px] font-semibold text-[var(--color-text)]">
							Postings
						</h3>
						<span class="text-[10px] text-[var(--color-subtle)]">
							{transaction.postings.length} lines
						</span>
					</div>

					<div class="mt-1.5 border border-[var(--color-line)]">
						<div
							class="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2 border-b border-[var(--color-line)] bg-[var(--color-panel-raised)] px-2 py-1 text-[9.5px] font-semibold text-[var(--color-subtle)]"
						>
							<span>Account</span>
							<span class="text-right">Amount</span>
						</div>
						<ul class="divide-y divide-[var(--color-line)]">
							{#each transaction.postings as posting (posting.index)}
								<li class="px-2 py-2">
									<div class="grid grid-cols-[minmax(0,1fr)_5.5rem] items-start gap-2">
										<div class="min-w-0">
											{#if onopenaccount}
												<button
													type="button"
													class="block max-w-full truncate text-left font-mono text-[10.5px] font-medium hover:text-[var(--color-accent)] hover:underline"
													onclick={() => onopenaccount(posting.account)}
													title="Filter the register by this account"
												>
													{posting.account}
												</button>
											{:else}
												<p class="truncate font-mono text-[10.5px]">{posting.account}</p>
											{/if}
											<div
												class="mt-0.5 flex flex-wrap items-center gap-1 text-[9.5px] text-[var(--color-subtle)]"
											>
												<span
													class="font-semibold {posting.direction === 'debit'
														? 'text-[var(--color-debit)]'
														: 'text-[var(--color-credit)]'}"
												>
													{posting.direction === 'debit' ? 'Dr' : 'Cr'}
												</span>
												{#each posting.tags as tag (tag.name + tag.value)}
													<span class="border border-[var(--color-line)] px-1">
														{tag.name}{tag.value ? `: ${tag.value}` : ''}
													</span>
												{/each}
											</div>
										</div>
										<div class="text-right">
											<AmountText
												amount={posting.amount}
												commodity={posting.commodity}
												class="text-[11px] font-medium"
											/>
											<span class="block text-[9px] text-[var(--color-subtle)]">
												{posting.direction}
											</span>
										</div>
									</div>
									{#if posting.comment}
										<p
											class="mt-1 border-l border-[var(--color-line)] pl-2 text-[10.5px] text-[var(--color-muted)]"
										>
											{posting.comment}
										</p>
									{/if}
								</li>
							{/each}
						</ul>
						{#if totals.length > 0}
							<div
								class="border-t border-[var(--color-line)] bg-[var(--color-panel-raised)] px-2 py-1.5"
							>
								{#each totals as entry (entry.commodity)}
									<div class="flex items-center justify-between gap-2 text-[10px]">
										<span class="text-[var(--color-muted)]">
											Dr {formatMoney(entry.debit, entry.commodity, { group: true })}
											<span class="px-1 text-[var(--color-line-strong)]">=</span>
											Cr {formatMoney(entry.credit, entry.commodity, { group: true })}
										</span>
										<span
											class="font-semibold {entry.debit === entry.credit
												? 'text-[var(--color-ok)]'
												: 'text-[var(--color-danger)]'}"
										>
											{entry.debit === entry.credit ? 'balanced' : 'check'}
										</span>
									</div>
								{/each}
							</div>
						{/if}
					</div>
				</section>

				{#if transaction.comment}
					<section class="border-t border-[var(--color-line)] px-4 py-3">
						<h3 class="text-[11px] font-semibold">Comment</h3>
						<p class="mt-1 whitespace-pre-wrap text-[11px] leading-5 text-[var(--color-muted)]">
							{transaction.comment}
						</p>
					</section>
				{/if}

				<section
					class="border-t border-[var(--color-line)] px-4 py-3 text-[10.5px] text-[var(--color-muted)]"
				>
					<h3 class="text-[11px] font-semibold text-[var(--color-text)]">Source & identity</h3>
					<dl class="mt-1.5 space-y-1">
						<div class="flex gap-2">
							<dt class="flex w-24 shrink-0 items-center gap-1 text-[var(--color-subtle)]">
								<FileText class="size-3" aria-hidden="true" />File
							</dt>
							<dd class="min-w-0 break-all font-mono text-[9.5px]">
								{#if transaction.source}
									{transaction.source.file}:{transaction.source.start}
								{:else}
									Not enriched yet
								{/if}
							</dd>
						</div>
						<div class="flex gap-2">
							<dt class="flex w-24 shrink-0 items-center gap-1 text-[var(--color-subtle)]">
								<Hash class="size-3" aria-hidden="true" />Transaction
							</dt>
							<dd class="min-w-0 break-all font-mono text-[9.5px]">{transaction.id}</dd>
						</div>
						{#if transaction.importBatchId}
							<div class="flex gap-2">
								<dt class="w-24 shrink-0 text-[var(--color-subtle)]">Import batch</dt>
								<dd class="min-w-0 break-all font-mono text-[9.5px]">
									{transaction.importBatchId}
								</dd>
							</div>
						{/if}
						{#if transaction.previousId}
							<div class="flex gap-2">
								<dt class="w-24 shrink-0 text-[var(--color-subtle)]">Previous ID</dt>
								<dd class="min-w-0 break-all font-mono text-[9.5px]">
									{transaction.previousId}
								</dd>
							</div>
						{/if}
					</dl>
					<p class="mt-2 text-[9.5px] text-[var(--color-subtle)]">
						Amounts are exact decimal strings from hledger. No float arithmetic is used.
					</p>
				</section>

				{#if onopenaccount}
					<div class="border-t border-[var(--color-line)] px-4 py-3">
						<button
							type="button"
							class="btn w-full justify-between"
							onclick={() => {
								const first = transaction.postings[0];
								if (first) onopenaccount(first.account);
							}}
						>
							Filter register by first account
							<ExternalLink class="size-3" aria-hidden="true" />
						</button>
					</div>
				{/if}
			{/if}
		</div>
	</div>
{/if}
