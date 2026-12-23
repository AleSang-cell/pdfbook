import type { ReactNode } from 'react';

/** Ícono de trazos en una grilla de 20 × 20. Es decorativo: el nombre va en el botón. */
export function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
