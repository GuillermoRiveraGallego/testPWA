import type { ReactNode } from 'react';

/**
 * Contenedor a pantalla completa. El fondo ocupa toda la pantalla (también bajo la barra de estado
 * y el indicador de inicio de iOS) y el contenido se limita a la zona segura.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <main className="fixed inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_45%,var(--color-scene)_35%,var(--color-scene-edge)_100%)]">
      <div className="absolute inset-0 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
        <div className="relative h-full w-full">{children}</div>
      </div>
    </main>
  );
}
