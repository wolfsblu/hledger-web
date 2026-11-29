<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { X } from 'lucide-svelte';
	import { lockBodyScroll } from '$lib/scroll-lock';

	interface Props {
		open: boolean;
		title: string;
		description?: string;
		position?: 'center' | 'top';
		variant?: 'center' | 'left';
		bodyClass?: string;
		onclose: () => void;
		children: Snippet;
		footer?: Snippet;
	}

	let {
		open,
		title,
		description,
		position = 'center',
		variant = 'center',
		bodyClass = '',
		onclose,
		children,
		footer
	}: Props = $props();

	let panel = $state<HTMLDivElement | null>(null);

	const FOCUSABLE =
		'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

	$effect(() => {
		if (!open || typeof document === 'undefined') return;

		const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const unlock = lockBodyScroll();

		const handleKeydown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				onclose();
				return;
			}
			if (event.key !== 'Tab' || !panel) return;
			const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
				(element) => !element.hasAttribute('hidden') && element.offsetParent !== null
			);
			if (focusable.length === 0) {
				event.preventDefault();
				panel.focus();
				return;
			}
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

		document.addEventListener('keydown', handleKeydown);
		void tick().then(() => {
			if (!panel) return;
			const target =
				panel.querySelector<HTMLElement>('[data-autofocus]') ??
				panel.querySelector<HTMLElement>(FOCUSABLE) ??
				panel;
			target.focus();
		});

		return () => {
			document.removeEventListener('keydown', handleKeydown);
			unlock();
			if (previous?.isConnected) previous.focus();
		};
	});
</script>

{#if open}
	<div
		class="fixed inset-0 z-50 flex {variant === 'left'
			? 'justify-start'
			: 'justify-center px-3 py-6 sm:py-10'}"
	>
		<button
			type="button"
			class="absolute inset-0 cursor-default bg-black/40"
			aria-label="Close dialog"
			onclick={onclose}
		></button>
		<div
			bind:this={panel}
			role="dialog"
			aria-modal="true"
			aria-label={title}
			tabindex="-1"
			class="relative flex flex-col overflow-hidden border border-[var(--color-line-strong)] bg-[var(--color-panel)] shadow-[var(--shadow-overlay)] {variant ===
			'left'
				? 'h-full max-h-none w-[min(22rem,calc(100vw-1.5rem))] max-w-none animate-[drawer-in_160ms_ease-out] border-y-0 border-l-0'
				: 'max-h-[calc(100dvh-3rem)] w-full max-w-xl'}"
			class:mt-[7vh]={position === 'top' && variant === 'center'}
		>
			<div
				class="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--color-line)] px-3 py-2.5"
			>
				<div class="min-w-0">
					<h2 class="text-[12.5px] font-semibold tracking-tight">{title}</h2>
					{#if description}
						<p class="mt-0.5 text-[10.5px] text-[var(--color-muted)]">{description}</p>
					{/if}
				</div>
				<button
					type="button"
					class="icon-btn -mr-1 -mt-0.5 size-7"
					aria-label="Close"
					onclick={onclose}
				>
					<X class="size-3.5" aria-hidden="true" />
				</button>
			</div>
			<div class="min-h-0 flex-1 overflow-y-auto px-3 py-3 {bodyClass}">
				{@render children()}
			</div>
			{#if footer}
				<div class="shrink-0 border-t border-[var(--color-line)] px-3 py-2">
					{@render footer()}
				</div>
			{/if}
		</div>
	</div>
{/if}
