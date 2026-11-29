export type ThemeChoice = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'hledger-web-theme';

export function isThemeChoice(value: unknown): value is ThemeChoice {
	return value === 'system' || value === 'light' || value === 'dark';
}

export function resolveTheme(choice: ThemeChoice): ResolvedTheme {
	if (choice !== 'system') return choice;
	if (typeof window === 'undefined') return 'light';
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(choice: ThemeChoice): ResolvedTheme {
	const resolved = resolveTheme(choice);
	if (typeof document === 'undefined') return resolved;
	document.documentElement.dataset.theme = resolved;
	document.documentElement.dataset.themeChoice = choice;
	try {
		localStorage.setItem(THEME_STORAGE_KEY, choice);
	} catch {
		// Private mode / storage disabled: the theme still applies for this page.
	}
	return resolved;
}

export function readStoredTheme(): ThemeChoice {
	if (typeof window === 'undefined') return 'system';
	try {
		const stored = localStorage.getItem(THEME_STORAGE_KEY);
		return isThemeChoice(stored) ? stored : 'system';
	} catch {
		return 'system';
	}
}
