import type { ThemeMode } from '../types/fsm';

interface HeaderProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function Header({ theme, onToggleTheme }: HeaderProps) {
  return (
    <header className="app-header">
      <div className="header-brand">
        <h1>FSM Simulator (DFA &amp; NFA)</h1>
        <p className="subtitle">
          Simulator Visual Langkah demi Langkah — Teori Bahasa dan Otomata
        </p>
      </div>

      <button type="button" className="btn btn-theme" onClick={onToggleTheme}>
        <span className="btn-icon" aria-hidden="true">
          {theme === 'dark' ? (
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          ) : (
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </span>
        <span>{theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
      </button>
    </header>
  );
}
