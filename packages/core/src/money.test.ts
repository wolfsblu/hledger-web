import { describe, expect, it } from 'vitest';
import { addQuantities, quantityFromHledger, subtractQuantities } from './money.js';

describe('quantityFromHledger', () => {
	it('preserves two decimal places', () => {
		expect(quantityFromHledger(12525, 2)).toBe('125.25');
	});

	it('handles negative amounts', () => {
		expect(quantityFromHledger(-400000, 2)).toBe('-4000.00');
	});

	it('handles zero decimal places', () => {
		expect(quantityFromHledger(42, 0)).toBe('42');
	});

	it('pads fractional values', () => {
		expect(quantityFromHledger(5, 2)).toBe('0.05');
	});

	it('rejects unsafe mantissas', () => {
		expect(() => quantityFromHledger(Number.MAX_SAFE_INTEGER + 1, 2)).toThrow(RangeError);
	});
});

describe('decimal arithmetic', () => {
	it('adds without float drift', () => {
		expect(addQuantities('0.1', '0.2')).toBe('0.3');
	});

	it('keeps the requested scale', () => {
		expect(addQuantities('1.10', '2.20', 2)).toBe('3.30');
	});

	it('subtracts exact values', () => {
		expect(subtractQuantities('100.00', '33.33', 2)).toBe('66.67');
	});
});
