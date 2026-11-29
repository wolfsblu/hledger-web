<script lang="ts">
	import { tick, type Snippet } from 'svelte';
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
			: 'justify-center px-4 py-6 sm:py-12'}"
	>
		<button
			type="button"
			class="absolute inset-0 cursor-default bg-black/55 backdrop-blur-[2px]"
			aria-label="Close dialog"
			onclick={onclose}
		></button>
		<div
			bind:this={panel}
			role="dialog"
			aria-modal="true"
			aria-label={title}
			tabindex="-1"
			class="relative flex flex-col overflow-hidden bg-[var(--color-panel)] shadow-[var(--shadow-panel)] {variant ===
			'left'
				? 'h-full max-h-none w-[min(23rem,calc(100vw-2rem))] max-w-none animate-[drawer-in_180ms_ease-out] border-r border-[var(--color-line)]'
				: 'max-h-[calc(100dvh-3rem)] w-full max-w-xl rounded-2xl border border-[var(--color-line)]'}"
			class:mt-[8vh]={position === 'top' && variant === 'center'}
		>
			<div
				class="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--color-line)] px-5 py-4"
			>
				<div>
					<h2 class="text-base font-semibold tracking-tight">{title}</h2>
					{#if description}
						<p class="mt-1 text-xs text-[var(--color-muted)]">{description}</p>
					{/if}
				</div>
				<button
					type="button"
					class="grid size-9 shrink-0 place-items-center rounded-lg text-[var(--color-muted)] transition hover:bg-[var(--color-panel-raised)] hover:text-[var(--color-text)]"
					aria-label="Close"
					onclick={onclose}
				>
					<svg
						viewBox="0 0 24 24"
						class="size-4"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
					>
						<path d="M18 6 6 18M6 6l12 12" />
					</svg>
				</button>
			</div>
			<div class="min-h-0 flex-1 overflow-y-auto px-5 py-4 {bodyClass}">
				{@render children()}
			</div>
			{#if footer}
				<div class="shrink-0 border-t border-[var(--color-line)] px-5 py-3">
					{@render footer()}
				</div>
			{/if}
		</div>
	</div>
{/if}
