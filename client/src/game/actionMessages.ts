/**
 * Textos para el jugador cuando una acción no se puede hacer. Los motivos vienen del servidor
 * (`result.reason`) o del cliente (`offline`, `busy`…).
 */
const MESSAGES: Record<string, string> = {
  offline: 'Necesitas conexión a internet para hacer esto.',
  unauthorized: 'Tu sesión ha caducado. Vuelve a entrar.',
  'no-pet': 'No se ha encontrado tu mascota. Inténtalo de nuevo.',
  not_enough_coins: 'No tienes monedas suficientes.',
  level_locked: 'Necesitas más nivel para esto.',
  already_owned: 'Ya lo tienes.',
  stack_full: 'No caben más en la despensa.',
  not_owned: 'No te queda de eso.',
  full: '¡Está llena! Ahora no quiere comer.',
  sleeping: 'Está durmiendo. Despiértala primero.',
  unknown_item: 'Ese artículo ya no está disponible.',
  not_food: 'Eso no se come.',
  already_clean: 'Ya está limpísima.',
  not_tired: 'No tiene sueño todavía.',
  not_sleeping: 'Ya está despierta.',
  too_tired: 'Está demasiado cansada para jugar. Déjala dormir un poco.',
  daily_limit: 'Por hoy ya ha ganado muchas monedas jugando. ¡Vuelve mañana!',
  invalid_session: 'Esa partida ya no es válida.',
  not_owned_item: 'Primero tienes que comprarlo.',
  not_equippable: 'Eso no se puede poner.',
  not_equipped: 'No hay nada que quitar.',
  already_equipped: 'Ya lo lleva puesto.',
  already_sleeping: 'Ya está durmiendo.',
  unknown_game: 'Ese juego no está disponible.',
  expired: 'La partida ha caducado.',
  implausible_score: 'No se ha podido validar la puntuación de la partida.',
  no_poop: 'Ahí ya no hay nada que recoger.',
  already_collected: 'Esa ya la habías recogido.',
};

/** Mensaje para un motivo, o null si no hay que avisar (p. ej. una acción repetida en curso). */
export function actionMessage(reason: string): string | null {
  if (reason === 'busy') return null;
  return MESSAGES[reason] ?? 'No se ha podido completar. Inténtalo de nuevo.';
}
