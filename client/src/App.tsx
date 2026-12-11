import { useEffect } from 'react';
import { AuthProvider, useAuth } from './auth';
import { lastPlayer } from './game/pet/browserDeps';
import { PetProvider } from './game/pet/PetProvider';
import { usePetState, usePetStore } from './game/pet/usePet';
import { BootScreen } from './screens/BootScreen';
import { AuthScreen } from './screens/AuthScreen';
import { GameScreen } from './screens/GameScreen';
import { PetNamingScreen } from './screens/PetNamingScreen';
import { PetUnavailableScreen } from './screens/PetUnavailableScreen';

/** Con jugador identificado: carga su mascota → elegir nombre (primera vez) → juego. */
function PetGate() {
  const store = usePetStore();
  const { status, error, syncing } = usePetState();
  if (status === 'loading') return <BootScreen />;
  if (status === 'needs-name') return <PetNamingScreen />;
  if (status === 'unavailable') {
    return (
      <PetUnavailableScreen
        message={error}
        retrying={syncing}
        onRetry={() => void store.refresh()}
      />
    );
  }
  return <GameScreen />;
}

/**
 * Cada jugador tiene su propio estado y su propia copia local. Sin conexión y con la sesión
 * pendiente de validar no hay datos del usuario: se usa el último jugador de este dispositivo.
 */
function PlayerGate() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const playerId = userId ?? lastPlayer.get();

  useEffect(() => {
    if (userId) lastPlayer.set(userId);
  }, [userId]);

  if (!playerId) return <PetUnavailableScreen />;
  return (
    <PetProvider key={playerId} userId={playerId}>
      <PetGate />
    </PetProvider>
  );
}

/** Elige la pantalla según la sesión: arranque → acceso (sin sesión) o juego (con sesión). */
function AuthGate() {
  const { status } = useAuth();
  if (status === 'loading') return <BootScreen />;
  if (status === 'signed-out') return <AuthScreen />;
  return <PlayerGate />;
}

export function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}
