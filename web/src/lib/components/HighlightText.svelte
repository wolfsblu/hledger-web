<script lang="ts">
	import type { SearchHighlight } from '@hledger-web/contracts';

	interface Props {
		highlight?: SearchHighlight | null;
		fallback: string;
	}

	let { highlight, fallback }: Props = $props();
</script>

{#if highlight && highlight.segments.length > 0}
	<span title={highlight.text}>
		{#each highlight.segments as segment, index (index)}
			{#if segment.match}<mark>{segment.text}</mark>{:else}{segment.text}{/if}
		{/each}
	</span>
{:else}
	{fallback}
{/if}
