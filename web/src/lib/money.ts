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
 * sign is never lost and copy/paste still reads as a number. Pass
 * `{ group: true }` for display-only thousands separators.
 */
export function formatMoney(
	amount: string,
	commodity: string,
	options: { group?: boolean } = {}
): string {
	const parsed = splitAmount(amount);
	if (!parsed) return commodity ? `${amount} ${commodity}` : amount;

	const sign = parsed.sign === '-' ? '-' : '';
	const digits = options.group ? groupInteger(parsed.digits) : parsed.digits;
	if (!commodity) return `${sign}${digits}`;
	if (isPrefixCommodity(commodity)) return `${sign}${commodity}${digits}`;
	return `${sign}${digits} ${commodity}`;
}

function groupInteger(digits: string): string {
	const [integer = '', fraction] = digits.split('.');
	const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
	return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

export function formatSignedMoney(
	amount: string,
	commodity: string,
	options: { group?: boolean } = {}
): string {
	const formatted = formatMoney(amount, commodity, options);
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

/**
 * Add exact decimal strings with BigInt. Money never touches a float. The
 * result keeps the widest fractional scale seen in the inputs, so two-decimal
 * journals stay two-decimal.
 */
export function sumAmounts(values: readonly string[]): string | null {
	const parsed = values.map(splitAmount);
	if (parsed.some((entry) => entry === null)) return null;

	let scale = 0;
	for (const entry of parsed) {
		const fraction = entry!.digits.split('.')[1] ?? '';
		scale = Math.max(scale, fraction.length);
	}

	let total = 0n;
	for (const entry of parsed) {
		const [integer = '0', fraction = ''] = entry!.digits.split('.');
		const units = BigInt(integer + fraction.padEnd(scale, '0'));
		total += entry!.sign === '-' ? -units : units;
	}

	const negative = total < 0n;
	const digits = (negative ? -total : total).toString().padStart(scale + 1, '0');
	const whole = scale > 0 ? digits.slice(0, -scale) : digits;
	const fraction = scale > 0 ? digits.slice(-scale) : '';
	return `${negative ? '-' : ''}${whole}${scale > 0 ? `.${fraction}` : ''}`;
}

/** Sum debits and credits per commodity without conflating currencies. */
export function sumByCommodity(
	postings: ReadonlyArray<{ amount: string; commodity: string }>
): Array<{ commodity: string; debit: string; credit: string }> {
	const groups = new Map<string, { debit: string[]; credit: string[] }>();
	for (const posting of postings) {
		const group = groups.get(posting.commodity) ?? { debit: [], credit: [] };
		if (posting.amount.startsWith('-')) group.credit.push(posting.amount.slice(1));
		else group.debit.push(posting.amount);
		groups.set(posting.commodity, group);
	}
	return Array.from(groups, ([commodity, group]) => ({
		commodity,
		debit: sumAmounts(group.debit) ?? '0',
		credit: sumAmounts(group.credit) ?? '0'
	}));
}

/**
 * Ratio between two non-negative decimal strings, used only for a visual bar
 * width. The division is done in BigInt; the final Number is a layout ratio, not
 * a monetary value.
 */
export function decimalShare(value: string, max: string): number {
	const left = splitAmount(value);
	const right = splitAmount(max);
	if (!left || !right) return 0;
	const scale = Math.max(
		(left.digits.split('.')[1] ?? '').length,
		(right.digits.split('.')[1] ?? '').length
	);
	const toUnits = (digits: string) => {
		const [integer = '0', fraction = ''] = digits.split('.');
		return BigInt(integer + fraction.padEnd(scale, '0'));
	};
	const denominator = toUnits(right.digits);
	if (denominator === 0n) return 0;
	const permille = (toUnits(left.digits) * 1000n) / denominator;
	return Number(permille) / 10;
}
