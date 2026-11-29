/**
 * Lock page scrolling without letting the disappearing scrollbar reflow the
 * page. Without the padding compensation, opening the transaction drawer makes
 * the table grow by the scrollbar width and visibly jump.
 */
let lockCount = 0;
let savedOverflow = '';
let savedPaddingRight = '';

export function lockBodyScroll(): () => void {
	if (typeof document === 'undefined' || typeof window === 'undefined') {
		return () => {};
	}

	const body = document.body;
	if (lockCount === 0) {
		savedOverflow = body.style.overflow;
		savedPaddingRight = body.style.paddingRight;
		const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
		const currentPadding = Number.parseFloat(getComputedStyle(body).paddingRight) || 0;
		body.style.overflow = 'hidden';
		if (scrollbarWidth > 0) body.style.paddingRight = `${currentPadding + scrollbarWidth}px`;
	}
	lockCount += 1;

	let released = false;
	return () => {
		if (released) return;
		released = true;
		lockCount = Math.max(0, lockCount - 1);
		if (lockCount === 0) {
			body.style.overflow = savedOverflow;
			body.style.paddingRight = savedPaddingRight;
		}
	};
}
