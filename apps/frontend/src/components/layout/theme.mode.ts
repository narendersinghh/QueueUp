export type ThemeMode = 'mix' | 'light' | 'dark';
export const THEME_MODES: ThemeMode[] = ['mix', 'light', 'dark'];
export const DEFAULT_THEME: ThemeMode = 'mix';

export const normalizeMode = (mode?: string | null): ThemeMode =>
  THEME_MODES.includes(mode as ThemeMode) ? (mode as ThemeMode) : DEFAULT_THEME;

// Classes for <body>: Mix is a light page with .mix-dark surfaces
export const bodyThemeClass = (mode?: string | null) => {
  const m = normalizeMode(mode);
  return m === 'mix' ? 'light mix' : m;
};

// Colour scheme of the main content (charts, pickers, illustrations)
export const contentScheme = (mode?: string | null): 'light' | 'dark' =>
  normalizeMode(mode) === 'dark' ? 'dark' : 'light';
