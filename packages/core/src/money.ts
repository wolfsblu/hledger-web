import Decimal from 'decimal.js';

/**
 * Convert hledger's exact amount representation (`decimalMantissa` + `decimalPlaces`)
 * into a canonical decimal string without going through a float.
 *
 * hledger's JSON output uses JSON numbers for the mantissa. If a value exceeds
 * Number.MAX_SAFE_INTEGER the representation is already lossy; reject it rather
 * than silently round money.
 */
export function quantityFromHledger(mantissa: number, decimalPlaces: number): string {
	if (!Number.isSafeInteger(mantissa)) {
		throw new RangeError('hledger amount mantissa is outside the safe integer range');
	}
	if (!Number.isInteger(decimalPlaces) || decimalPlaces < 0) {
		throw new RangeError('hledger amount decimalPlaces must be a non-negative integer');
	}

	const negative = mantissa < 0;
	const digits = Math.abs(mantissa).toString().padStart(decimalPlaces + 1, '0');
	const splitAt = digits.length - decimalPlaces;
	const integerPart = digits.slice(0, splitAt);
	const fractionPart = digits.slice(splitAt);
	const value = decimalPlaces === 0 ? integerPart : `${integerPart}.${fractionPart}`;

	return negative ? `-${value}` : value;
}

/** Exact decimal addition for display totals. Do not use this for hledger's official reports. */
export function addQuantities(a: string, b: string, scale?: number): string {
	const result = new Decimal(a).plus(new Decimal(b));
	return scale === undefined ? result.toFixed() : result.toFixed(scale);
}

/** Exact decimal subtraction for display totals. */
export function subtractQuantities(a: string, b: string, scale?: number): string {
	const result = new Decimal(a).minus(new Decimal(b));
	return scale === undefined ? result.toFixed() : result.toFixed(scale);
}
