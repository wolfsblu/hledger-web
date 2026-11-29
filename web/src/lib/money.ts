import type { Transaction } from '@hledger-web/contracts';

/**
 * Money is carried as the exact decimal string produced by hledger. Nothing in
 * this module converts an amount to a JavaScript number: formatting and
 * comparison work on the string itself.
 */

export interface Money {
	amount: string;
	commodity: string;
}

export type AmountTone = 'positive' | 'negative' | 'zero';

export function splitAmount(amount: string): { sign: '' | '-'; digits: string } | null {
	const match = /^(-?)(\d+(?:\.\d+)?)$/.exec(amount);
	if (!match) return null;
	return { sign: match[1] === '-' ? '-' : '', digits: match[2]! };
}

/** Compare two non-negative decimal strings without converting to a float. */
export function compareDecimalMagnitude(a: string, b: string): number {
	const left = splitAmount(a.startsWith('-') ? a.slice(1) : a);
	const right = splitAmount(b.startsWith('-') ? b.slice(1) : b);
	if (!left || !right) return 0;

	const [leftInteger = '', leftFraction = ''] = left.digits.split('.');
	const [rightInteger = '', rightFraction = ''] = right.digits.split('.');
	const leftTrimmed = leftInteger.replace(/^0+(?=\d)/, '');
	const rightTrimmed = rightInteger.replace(/^0+(?=\d)/, '');

	if (leftTrimmed.length !== rightTrimmed.length) {
		return leftTrimmed.length - rightTrimmed.length;
	}
	if (leftTrimmed !== rightTrimmed) {
		return leftTrimmed < rightTrimmed ? -1 : 1;
	}

	const width = Math.max(leftFraction.length, rightFraction.length);
	const leftPadded = leftFraction.padEnd(width, '0');
	const rightPadded = rightFraction.padEnd(width, '0');
	if (leftPadded === rightPadded) return 0;
	return leftPadded < rightPadded ? -1 : 1;
}

export function amountTone(amount: string): AmountTone {
	const parsed = splitAmount(amount);
	if (!parsed) return 'zero';
	if (/^0+(?:\.0+)?$/.test(parsed.digits)) return 'zero';
	return parsed.sign === '-' ? 'negative' : 'positive';
}

function isPrefixCommodity(commodity: string): boolean {
	return commodity.length > 0 && !/[A-Za-z0-9]/.test(commodity);
}

/**
 * Render an exact journal amount. `-` stays in front of the whole value so the
 * sign is never lost and copy/paste still reads as a number.
 */
export function formatMoney(amount: string, commodity: string): string {
	const parsed = splitAmount(amount);
	if (!parsed) return commodity ? `${amount} ${commodity}` : amount;

	const sign = parsed.sign === '-' ? '-' : '';
	if (!commodity) return `${sign}${parsed.digits}`;
	if (isPrefixCommodity(commodity)) return `${sign}${commodity}${parsed.digits}`;
	return `${sign}${parsed.digits} ${commodity}`;
}

export function formatSignedMoney(amount: string, commodity: string): string {
	const formatted = formatMoney(amount, commodity);
	if (amount.startsWith('-') || formatted.startsWith('-')) return formatted;
	if (amountTone(amount) === 'zero') return formatted;
	return `+${formatted}`;
}

/**
 * The list row shows the largest posting by absolute value. A transaction's
 * postings sum to zero, so this is the amount that describes the movement
 * without inventing a cross-commodity total.
 */
export function primaryAmount(transaction: Transaction): Money | null {
	let best: Money | null = null;
	for (const posting of transaction.postings) {
		if (!splitAmount(posting.amount)) continue;
		if (!best || compareDecimalMagnitude(posting.amount, best.amount) > 0) {
			best = { amount: posting.amount, commodity: posting.commodity };
		}
	}
	return best;
}

export function postingAmountLabel(amount: string): string {
	if (amountTone(amount) === 'zero') return 'Zero';
	return amount.startsWith('-') ? 'Credit (negative)' : 'Debit (positive)';
}
