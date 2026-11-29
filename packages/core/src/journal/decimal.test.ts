import { describe, expect, it } from 'vitest';
import { canonicalizeDecimal, normalizeQuantityForFingerprint } from './decimal.js';

describe('canonicalizeDecimal', () => {
	it('preserves exact digits with a dot decimal mark', () => {
		expect(canonicalizeDecimal('1234.56')).toBe('1234.56');
		expect(canonicalizeDecimal('0.00')).toBe('0.00');
		expect(canonicalizeDecimal('-0.10')).toBe('-0.10');
	});

	it('accepts a comma decimal mark from hledger', () => {
		expect(canonicalizeDecimal('1234,56')).toBe('1234.56');
		expect(canonicalizeDecimal('-11,96')).toBe('-11.96');
	});

	it('handles digit group marks when both separators are present', () => {
		expect(canonicalizeDecimal('1,234.56')).toBe('1234.56');
		expect(canonicalizeDecimal('1.234,56')).toBe('1234.56');
		expect(canonicalizeDecimal('1 234,56')).toBe('1234.56');
	});

	it('treats repeated separators as grouping', () => {
		expect(canonicalizeDecimal('1.234.567')).toBe('1234567');
		expect(canonicalizeDecimal('1,234,567')).toBe('1234567');
	});

	it('normalises zero and leading zeros without introducing a float', () => {
		expect(canonicalizeDecimal('-0.00')).toBe('0.00');
		expect(canonicalizeDecimal('0005.5')).toBe('5.5');
		expect(canonicalizeDecimal('0.0000000000000000001')).toBe('0.0000000000000000001');
	});

	it('rejects empty and malformed values', () => {
		expect(() => canonicalizeDecimal('')).toThrow(RangeError);
		expect(() => canonicalizeDecimal('1.2.3.4.5')).not.toThrow();
		expect(() => canonicalizeDecimal('$1.00')).toThrow(RangeError);
		expect(() => canonicalizeDecimal('abc')).toThrow(RangeError);
	});
});

describe('normalizeQuantityForFingerprint', () => {
	it('ignores trailing zero formatting', () => {
		expect(normalizeQuantityForFingerprint('125.50')).toBe('125.5');
		expect(normalizeQuantityForFingerprint('125.5')).toBe('125.5');
		expect(normalizeQuantityForFingerprint('0.00')).toBe('0');
		expect(normalizeQuantityForFingerprint('-0.00')).toBe('0');
	});

	it('keeps exact significant digits', () => {
		expect(normalizeQuantityForFingerprint('0.10')).toBe('0.1');
		expect(normalizeQuantityForFingerprint('12345678901234567890.123')).toBe(
			'12345678901234567890.123'
		);
	});
});
