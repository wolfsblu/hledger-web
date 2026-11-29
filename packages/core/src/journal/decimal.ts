/**
 * Exact decimal helpers for hledger CSV amounts.
 *
 * `hledger print -O csv` prints numbers using the journal's commodity decimal
 * mark (for example `1234,56`) but strips digit group marks. This module
 * converts those strings to a canonical form with `.` as the decimal mark. It
 * never routes money through a JavaScript number.
 */

const GROUP_MARKS = /[\s\u00a0\u202f']/g;

export function canonicalizeDecimal(raw: string): string {
	const trimmed = raw.trim().replace(GROUP_MARKS, '');
	if (trimmed === '') {
		throw new RangeError('empty decimal amount');
	}

	let sign = '';
	let body = trimmed;
	if (body.startsWith('-')) {
		sign = '-';
		body = body.slice(1);
	} else if (body.startsWith('+')) {
		body = body.slice(1);
	}

	if (!/^[0-9.,]+$/.test(body)) {
		throw new RangeError(`invalid decimal amount: ${JSON.stringify(raw)}`);
	}

	const lastDot = body.lastIndexOf('.');
	const lastComma = body.lastIndexOf(',');
	const dotCount = countChar(body, '.');
	const commaCount = countChar(body, ',');

	let decimalIndex = -1;
	if (dotCount > 0 && commaCount > 0) {
		decimalIndex = Math.max(lastDot, lastComma);
	} else if (dotCount > 0) {
		decimalIndex = dotCount === 1 ? lastDot : -1;
	} else if (commaCount > 0) {
		decimalIndex = commaCount === 1 ? lastComma : -1;
	}

	let integerPart: string;
	let fractionPart = '';
	if (decimalIndex === -1) {
		integerPart = body.replace(/[.,]/g, '');
	} else {
		integerPart = body.slice(0, decimalIndex).replace(/[.,]/g, '');
		fractionPart = body.slice(decimalIndex + 1).replace(/[.,]/g, '');
		if (!/^[0-9]*$/.test(fractionPart)) {
			throw new RangeError(`invalid decimal amount: ${JSON.stringify(raw)}`);
		}
	}

	if (integerPart === '') integerPart = '0';
	if (!/^[0-9]+$/.test(integerPart)) {
		throw new RangeError(`invalid decimal amount: ${JSON.stringify(raw)}`);
	}

	integerPart = integerPart.replace(/^0+(?=\d)/, '');
	const allZero = /^0+$/.test(integerPart) && /^0*$/.test(fractionPart);
	if (allZero) sign = '';

	return fractionPart === '' ? `${sign}${integerPart}` : `${sign}${integerPart}.${fractionPart}`;
}

/**
 * Value-normalised form used inside fingerprints. `$125.50` and `$125.5` are
 * the same amount, so formatting-only edits do not change transaction identity.
 */
export function normalizeQuantityForFingerprint(value: string): string {
	const canonical = canonicalizeDecimal(value);
	if (!canonical.includes('.')) return canonical;
	const trimTrailing = canonical.replace(/0+$/, '').replace(/\.$/, '');
	return trimTrailing === '-0' || trimTrailing === '' ? '0' : trimTrailing;
}

function countChar(value: string, char: string): number {
	let count = 0;
	for (const candidate of value) {
		if (candidate === char) count += 1;
	}
	return count;
}
