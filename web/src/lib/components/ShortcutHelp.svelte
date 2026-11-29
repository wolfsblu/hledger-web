<script lang="ts">
	import Modal from './Modal.svelte';

	interface Props {
		open: boolean;
		onclose: () => void;
	}

	let { open, onclose }: Props = $props();

	const groups = [
		{
			title: 'Navigation',
			items: [
				{ keys: ['g', 'd'], label: 'Go to dashboard' },
				{ keys: ['g', 't'], label: 'Go to transactions' },
				{ keys: ['g', 'a'], label: 'Go to accounts' },
				{ keys: ['g', 's'], label: 'Go to settings' }
			]
		},
		{
			title: 'Transactions',
			items: [
				{ keys: ['j'], label: 'Next transaction' },
				{ keys: ['k'], label: 'Previous transaction' },
				{ keys: ['Enter'], label: 'Open selected transaction' },
				{ keys: ['Esc'], label: 'Close drawer / clear selection' },
				{ keys: ['/'], label: 'Focus search' }
			]
		},
		{
			title: 'Global',
			items: [
				{ keys: ['⌘', 'K'], label: 'Open command palette' },
				{ keys: ['?'], label: 'Show this help' }
			]
		}
	];
</script>

<Modal
	{open}
	title="Keyboard shortcuts"
	description="Every core flow works without a mouse."
	{onclose}
>
	<div class="space-y-5" data-testid="shortcut-help">
		{#each groups as group (group.title)}
			<section>
				<h3
					class="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--color-subtle)]"
				>
					{group.title}
				</h3>
				<dl class="mt-2 space-y-1.5">
					{#each group.items as item (item.label)}
						<div class="flex items-center justify-between gap-4 text-sm">
							<dt class="text-[var(--color-muted)]">{item.label}</dt>
							<dd class="flex items-center gap-1">
								{#each item.keys as key (key)}
									<kbd
										class="min-w-6 rounded border border-[var(--color-line)] bg-[var(--color-bg)] px-1.5 py-0.5 text-center font-mono text-[11px]"
									>
										{key}
									</kbd>
								{/each}
							</dd>
						</div>
					{/each}
				</dl>
			</section>
		{/each}
	</div>
</Modal>
