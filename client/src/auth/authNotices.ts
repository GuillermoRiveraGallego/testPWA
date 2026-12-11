/** Avisos que puede mostrar la pantalla de acceso al llegar a ella. */
export type AuthNotice = 'session-expired' | 'not-configured';

export const AUTH_NOTICE_MESSAGES: Record<AuthNotice, string> = {
  'session-expired': 'Tu sesión ha caducado. Vuelve a entrar para seguir jugando.',
  'not-configured': 'El acceso no está disponible en esta versión.',
};
