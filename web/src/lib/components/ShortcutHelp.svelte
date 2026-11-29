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
				{ keys: ['g', 'd'], label: 'Go to overview' },
				{ keys: ['g', 't'], label: 'Go to register' },
				{ keys: ['g', 'a'], label: 'Go to chart of accounts' },
				{ keys: ['g', 's'], label: 'Go to settings' }
			]
		},
		{
			title: 'Register',
			items: [
				{ keys: ['j'], label: 'Next transaction' },
				{ keys: ['k'], label: 'Previous transaction' },
				{ keys: ['Enter'], label: 'Open selected transaction' },
				{ keys: ['Esc'], label: 'Close inspector / clear selection' },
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
	<div class="space-y-3" data-testid="shortcut-help">
		{#each groups as group (group.title)}
			<section class="border-t border-[var(--color-line)] pt-2 first:border-t-0 first:pt-0">
				<h3 class="section-label">{group.title}</h3>
				<dl class="mt-1 space-y-0.5">
					{#each group.items as item (item.label)}
						<div class="flex items-center justify-between gap-4 py-0.5 text-[12px]">
							<dt class="text-[var(--color-muted)]">{item.label}</dt>
							<dd class="flex items-center gap-1">
								{#each item.keys as key (key)}
									<kbd class="kbd">{key}</kbd>
								{/each}
							</dd>
						</div>
					{/each}
				</dl>
			</section>
		{/each}
	</div>
</Modal>
