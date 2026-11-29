// The current theme: observable, and saved on the device.
import { useSyncExternalStore } from 'react';
import { getTheme, loadTheme, saveTheme, type Theme, type ThemeId } from './themes.ts';

export function createThemeStore(storage: Parameters<typeof loadTheme>[0]) {
  // Kept in memory, so the choice holds for the session even if storage is blocked.
  let current = loadTheme(storage);
  const listeners = new Set<() => void>();
  /** Applies a theme without saving it (the benchmark must not change the user's choice). */
  const apply = (id: ThemeId) => {
    current = id;
    listeners.forEach((fn) => fn());
  };
  return {
    get: (): ThemeId => current,
    apply,
    set(id: ThemeId) {
      saveTheme(storage, id);
      apply(id);
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

// localStorage itself can throw (blocked site data); under node there is no window.
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
})();

export const themeStore = createThemeStore(storage);

export function useTheme(): Theme {
  return getTheme(useSyncExternalStore(themeStore.subscribe, themeStore.get));
}
