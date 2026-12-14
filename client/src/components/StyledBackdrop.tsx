import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { petEvents } from '../character/petEvents';
import { useCatalog, usePetState } from '../game/pet/usePet';
import { ROOMS, type RoomId } from '../game/rooms';
import { shopPreview } from '../game/shopPreview';
import { RoomBackdrop, type RoomAppearance } from '../rooms/RoomBackdrop';
import { decorSlot, styleSlot } from '../rooms/roomLooks';

const ACCESSORY_SLOTS = ['head', 'face', 'neck'] as const;

/**
 * Aplica la personalización guardada (y la vista previa de la tienda): estilo y decoración de las
 * habitaciones en el fondo y accesorios de la mascota en la escena 3D (por el canal de eventos).
 * Al probar algo de otra habitación, se muestra esa habitación mientras dura la vista previa.
 */
export function StyledBackdrop({ room }: { room: RoomId }) {
  const { snapshot } = usePetState();
  const { byId } = useCatalog();
  const preview = useSyncExternalStore(shopPreview.subscribe, shopPreview.get);
  const previewItem = preview ? byId.get(preview) : undefined;

  const equipment = useMemo(() => {
    const merged: Record<string, string> = { ...(snapshot?.equipment ?? {}) };
    if (previewItem?.slot) merged[previewItem.slot] = previewItem.id;
    return merged;
  }, [snapshot?.equipment, previewItem]);

  const accessoriesKey = ACCESSORY_SLOTS.map((slot) => equipment[slot] ?? '').join('|');
  useEffect(() => {
    const [head, face, neck] = accessoriesKey.split('|');
    const worn: Record<string, string> = {};
    if (head) worn.head = head;
    if (face) worn.face = face;
    if (neck) worn.neck = neck;
    petEvents.emit({ type: 'equipment', equipment: worn });
  }, [accessoriesKey]);

  const appearanceKey = ROOMS.map(
    ({ id }) => `${equipment[styleSlot(id)] ?? ''}:${equipment[decorSlot(id)] ?? ''}`,
  ).join('|');
  const appearance = useMemo<RoomAppearance>(() => {
    const parts = appearanceKey.split('|');
    return Object.fromEntries(
      ROOMS.map(({ id }, index) => {
        const [style, decor] = parts[index].split(':');
        return [id, { style: style || undefined, decor: decor || undefined }];
      }),
    );
  }, [appearanceKey]);

  const previewRoom =
    previewItem && previewItem.category !== 'accessory' && previewItem.slot?.includes(':')
      ? (previewItem.slot.split(':')[1] as RoomId)
      : null;

  return <RoomBackdrop room={previewRoom ?? room} appearance={appearance} />;
}
