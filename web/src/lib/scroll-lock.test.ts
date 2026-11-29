import { afterEach, describe, expect, it } from 'vitest';
import { lockBodyScroll } from './scroll-lock.js';

describe('lockBodyScroll', () => {
	afterEach(() => {
		document.body.style.overflow = '';
		document.body.style.paddingRight = '';
	});

	it('compensates for the disappearing scrollbar and restores it', () => {
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1015 });
		Object.defineProperty(document.documentElement, 'clientWidth', {
			configurable: true,
			value: 1000
		});

		const unlock = lockBodyScroll();
		expect(document.body.style.overflow).toBe('hidden');
		expect(document.body.style.paddingRight).toBe('15px');

		unlock();
		expect(document.body.style.overflow).toBe('');
		expect(document.body.style.paddingRight).toBe('');
	});

	it('keeps the lock until the last caller releases it', () => {
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1015 });
		Object.defineProperty(document.documentElement, 'clientWidth', {
			configurable: true,
			value: 1000
		});

		const unlockFirst = lockBodyScroll();
		const unlockSecond = lockBodyScroll();
		unlockFirst();
		expect(document.body.style.overflow).toBe('hidden');
		unlockFirst();
		expect(document.body.style.overflow).toBe('hidden');
		unlockSecond();
		expect(document.body.style.overflow).toBe('');
	});
});
