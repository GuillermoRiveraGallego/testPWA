import { AppShell } from '../components/AppShell';
import { LoadingIndicator } from '../components/LoadingIndicator';

/**
 * Pantalla de arranque mientras se comprueba si hay sesión. Es idéntica al indicador de carga de
 * la escena, así el paso «arranque → juego» no tiene saltos ni parpadeos.
 */
export function BootScreen() {
  return (
    <AppShell>
      <LoadingIndicator />
    </AppShell>
  );
}
