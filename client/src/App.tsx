import { useCallback, useState } from 'react';
import { AppShell } from './components/AppShell';
import { CharacterFallback } from './components/CharacterFallback';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingIndicator } from './components/LoadingIndicator';
import { GameCanvas } from './scene/GameCanvas';
import { isWebGLAvailable } from './utils/webgl';

export function App() {
  const [webglAvailable] = useState(isWebGLAvailable);
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(() => setReady(true), []);

  if (!webglAvailable) {
    return (
      <AppShell>
        <CharacterFallback />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <ErrorBoundary fallback={<CharacterFallback />}>
        {!ready && <LoadingIndicator />}
        <div
          className={`absolute inset-0 touch-none transition-opacity duration-300 ${ready ? 'opacity-100' : 'opacity-0'}`}
        >
          <GameCanvas onReady={handleReady} />
        </div>
      </ErrorBoundary>
    </AppShell>
  );
}
