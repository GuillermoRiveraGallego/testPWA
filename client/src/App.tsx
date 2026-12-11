import { AuthProvider, useAuth } from './auth';
import { BootScreen } from './screens/BootScreen';
import { GameScreen } from './screens/GameScreen';
import { AuthScreen } from './screens/AuthScreen';

/** Elige la pantalla según la sesión: arranque → acceso (sin sesión) o juego (con sesión). */
function AuthGate() {
  const { status } = useAuth();
  if (status === 'loading') return <BootScreen />;
  if (status === 'signed-out') return <AuthScreen />;
  return <GameScreen />;
}

export function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}
