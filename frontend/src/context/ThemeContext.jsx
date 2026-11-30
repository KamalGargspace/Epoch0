import { createContext, useContext, useEffect, useState } from 'react';

const THEME_KEY = 'loanflow_theme_v1';
const ThemeContext = createContext(null);

function applyThemeToDom(isDark) {
  const root = document.documentElement;
  const body = document.body;
  const meta = document.getElementById('theme-color-scheme');

  if (isDark) {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
    root.style.colorScheme = 'dark';
    if (body) body.classList.add('dark');
    if (meta) meta.setAttribute('content', 'dark');
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
    root.style.colorScheme = 'light';
    if (body) body.classList.remove('dark');
    if (meta) meta.setAttribute('content', 'light');
  }

  try {
    window.localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  } catch {
    // ignore storage errors
  }
}

export function ThemeProvider({ children }) {
  const [dark, setDark] = useState(() => {
    try {
      return window.localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    applyThemeToDom(dark);
  }, [dark]);

  function setLightMode() {
    applyThemeToDom(false);
    setDark(false);
  }

  function setDarkMode() {
    applyThemeToDom(true);
    setDark(true);
  }

  function toggleTheme() {
    setDark((prev) => {
      const next = !prev;
      applyThemeToDom(next);
      return next;
    });
  }

  return (
    <ThemeContext.Provider
      value={{
        dark,
        setLightMode,
        setDarkMode,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
