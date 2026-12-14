import { DecorArt } from '../../rooms/RoomDecor';
import { STYLE_LOOKS } from '../../rooms/roomLooks';
import type { CatalogItem } from '../catalog/CatalogStore';
import { AccessoryArt } from './accessoryArt';
import { FoodArt } from './foodArt';

/** Muestra de un estilo de habitación: pared arriba y suelo abajo. */
function StyleSwatch({ id, className }: { id: string; className?: string }) {
  const look = STYLE_LOOKS[id]?.look;
  if (!look) return null;
  return (
    <span
      aria-hidden="true"
      className={`relative block overflow-hidden rounded-2xl shadow-[inset_0_0_0_2px_rgba(0,0,0,0.06)] ${className ?? ''}`}
      style={{ background: look.wall }}
    >
      <span className="absolute inset-0" style={look.wallPattern} />
      <span
        className="absolute inset-x-0 bottom-0 h-[38%]"
        style={{
          background: look.floor.color,
          backgroundImage: look.floor.pattern,
          backgroundSize: look.floor.patternSize === 'auto' ? '24px 24px' : '18px 18px',
        }}
      />
      <span
        className="absolute inset-x-0 bottom-[38%] h-1"
        style={{ background: look.baseboard }}
      />
    </span>
  );
}

/** Dibujo de cualquier artículo del catálogo según su categoría. */
export function ItemArt({
  item,
  className,
}: {
  item: Pick<CatalogItem, 'id' | 'category'>;
  className?: string;
}) {
  switch (item.category) {
    case 'accessory':
      return <AccessoryArt id={item.id} className={className} />;
    case 'decoration':
      return <DecorArt id={item.id} className={className} />;
    case 'room_style':
      return <StyleSwatch id={item.id} className={className} />;
    default:
      return <FoodArt id={item.id} className={className} />;
  }
}
