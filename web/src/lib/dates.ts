const MONTHS = [
	'Jan',
	'Feb',
	'Mar',
	'Apr',
	'May',
	'Jun',
	'Jul',
	'Aug',
	'Sep',
	'Oct',
	'Nov',
	'Dec'
] as const;

const MONTHS_LONG = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
] as const;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WEEKDAYS_LONG = [
	'Sunday',
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday'
] as const;

export interface DateParts {
	year: number;
	month: number;
	day: number;
}

export function parseIsoDate(value: string): DateParts | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	if (month < 1 || month > 12 || day < 1 || day > 31) return null;
	const probe = new Date(Date.UTC(year, month - 1, day));
	if (
		probe.getUTCFullYear() !== year ||
		probe.getUTCMonth() !== month - 1 ||
		probe.getUTCDate() !== day
	) {
		return null;
	}
	return { year, month, day };
}

/** Format a journal date without timezone conversion. */
export function formatDate(value: string): string {
	const parts = parseIsoDate(value);
	if (!parts) return value;
	return `${MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

export function formatDateGroup(value: string): string {
	const parts = parseIsoDate(value);
	if (!parts) return value;
	const weekday =
		WEEKDAYS_LONG[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()];
	return `${weekday}, ${MONTHS_LONG[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

export function weekdayShort(value: string): string {
	const parts = parseIsoDate(value);
	if (!parts) return '';
	return WEEKDAYS[new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()] ?? '';
}

export function formatDateRange(from?: string | null, to?: string | null): string {
	if (from && to) return `${formatDate(from)} – ${formatDate(to)}`;
	if (from) return `From ${formatDate(from)}`;
	if (to) return `Until ${formatDate(to)}`;
	return 'All dates';
}

/**
 * Timestamps are rendered in UTC with a fixed English format. The server and
 * the browser therefore produce identical markup (no hydration mismatch from a
 * different locale or timezone).
 */
export function formatTimestamp(value: string | null | undefined): string {
	if (!value) return '—';
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	const month = MONTHS[date.getUTCMonth()];
	const day = date.getUTCDate();
	const year = date.getUTCFullYear();
	const hours = String(date.getUTCHours()).padStart(2, '0');
	const minutes = String(date.getUTCMinutes()).padStart(2, '0');
	return `${month} ${day}, ${year}, ${hours}:${minutes} UTC`;
}

export type DatePreset =
	'all' | 'last7' | 'last30' | 'this-month' | 'last-month' | 'this-year' | 'last-year';

export const DATE_PRESETS: ReadonlyArray<{ value: DatePreset; label: string }> = [
	{ value: 'all', label: 'All time' },
	{ value: 'last7', label: 'Last 7 days' },
	{ value: 'last30', label: 'Last 30 days' },
	{ value: 'this-month', label: 'This month' },
	{ value: 'last-month', label: 'Last month' },
	{ value: 'this-year', label: 'This year' },
	{ value: 'last-year', label: 'Last year' }
];

function iso(year: number, month: number, day: number): string {
	return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Resolve a preset against a concrete local date. Callers pass `new Date()` in
 * an event handler so SSR never depends on the server clock.
 */
export function datePresetRange(
	preset: DatePreset,
	today: Date = new Date()
): { from?: string; to?: string } {
	const year = today.getFullYear();
	const month = today.getMonth() + 1;
	const day = today.getDate();
	if (preset === 'all') return {};

	if (preset === 'this-month') return { from: iso(year, month, 1), to: iso(year, month, day) };
	if (preset === 'last-month') {
		const previous = new Date(year, month - 2, 1);
		const lastDay = new Date(year, month - 1, 0).getDate();
		return {
			from: iso(previous.getFullYear(), previous.getMonth() + 1, 1),
			to: iso(previous.getFullYear(), previous.getMonth() + 1, lastDay)
		};
	}
	if (preset === 'this-year') return { from: iso(year, 1, 1), to: iso(year, month, day) };
	if (preset === 'last-year') return { from: iso(year - 1, 1, 1), to: iso(year - 1, 12, 31) };

	const days = preset === 'last7' ? 6 : 29;
	const start = new Date(year, month - 1, day - days);
	return {
		from: iso(start.getFullYear(), start.getMonth() + 1, start.getDate()),
		to: iso(year, month, day)
	};
}
