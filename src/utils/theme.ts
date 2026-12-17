export type AdminThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'honeybee_admin_theme';

export function getStoredAdminTheme(): AdminThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyAdminTheme(mode: AdminThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'light') {
    root.classList.add('light-mode');
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  } else {
    root.classList.remove('light-mode');
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota or restricted context
  }
}
