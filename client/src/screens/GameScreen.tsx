import { useCallback, useState } from 'react';
import { AccountMenu } from '../components/AccountMenu';
import { AppShell } from '../components/AppShell';
import { CharacterFallback } from '../components/CharacterFallback';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { LoadingIndicator } from '../components/LoadingIndicator';
import { GameCanvas } from '../scene/GameCanvas';
import { isWebGLAvailable } from '../utils/webgl';

/** Pantalla de juego (jugador identificado): la escena 3D del personaje y los controles de la cuenta. */
export function GameScreen() {
  const [webglAvailable] = useState(isWebGLAvailable);
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => setReady(true), []);

  return (
    <AppShell>
      <div data-screen="game" className="absolute inset-0">
        {webglAvailable ? (
          <ErrorBoundary fallback={<CharacterFallback />}>
            {!ready && <LoadingIndicator />}
            <div
              className={`absolute inset-0 touch-none transition-opacity duration-300 ${ready ? 'opacity-100' : 'opacity-0'}`}
            >
              <GameCanvas onReady={handleReady} />
            </div>
          </ErrorBoundary>
        ) : (
          <CharacterFallback />
        )}
      </div>
      <ConnectionBadge />
      <AccountMenu />
    </AppShell>
  );
}
