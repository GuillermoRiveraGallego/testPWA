import { useCallback, useState } from 'react';
import { sfx } from '../../audio/sfx';
import type { CatalogItem, ItemCategory } from '../../game/catalog/CatalogStore';
import { ItemArt } from '../../game/items/ItemArt';
import { useCatalog, usePetState } from '../../game/pet/usePet';
import { shopPreview } from '../../game/shopPreview';
import { useGameAction } from '../../game/useGameAction';
import { burst, star } from '../../ui/particles';
import { toastStore } from '../../ui/toasts';
import { CoinIcon } from '../icons/GameIcons';
import { BottomSheet } from '../ui/BottomSheet';
import { GameButton } from '../ui/GameButton';
import { FoodEffectsList, ItemCard, Price } from './ItemCards';
import { SHOP_TABS } from './shopTabs';

const GROUPS: Record<string, string> = {
  head: 'Cabeza',
  face: 'Cara',
  neck: 'Cuello',
  kitchen: 'Cocina',
  bathroom: 'Baño',
  games: 'Juegos',
  bedroom: 'Dormitorio',
  shop: 'Tienda',
};
const groupOf = (item: CatalogItem) => item.slot?.split(':').at(-1) ?? '';

interface ShopSheetProps {
  tab: ItemCategory;
  onTab: (tab: ItemCategory) => void;
  onClose: () => void;
}

/**
 * Tienda por categorías. Los accesorios, la decoración y los estilos se pueden probar antes de
 * comprarlos (vista previa) y, una vez comprados, poner y quitar. El servidor cobra y comprueba
 * nivel, monedas y propiedad.
 */
export function ShopSheet({ tab, onTab, onClose }: ShopSheetProps) {
  const { snapshot, pending } = usePetState();
  const { items, byId, loaded } = useCatalog();
  const act = useGameAction();
  const [preview, setPreview] = useState<CatalogItem | null>(null);
  const coins = snapshot?.pet.coins ?? 0;
  const level = snapshot?.pet.level ?? 1;
  const inventory = snapshot?.inventory ?? {};
  const equipment = snapshot?.equipment ?? {};
  const busy = pending.some((type) => type === 'buy' || type === 'equip' || type === 'unequip');

  const celebrate = (element?: HTMLElement | null) => {
    sfx.play('buy');
    if (!element) return;
    const rect = element.getBoundingClientRect();
    burst(rect.left + rect.width / 2, rect.top, {
      html: star('#FFC94D'),
      count: 8,
      size: 14,
      distance: [20, 60],
    });
  };

  const buy = async (item: CatalogItem, quantity: number, element?: HTMLElement | null) => {
    const outcome = await act({ type: 'buy', itemId: item.id, quantity });
    if (!outcome.ok) return false;
    celebrate(element);
    if (item.category !== 'food') {
      // Lo comprado se pone (o se coloca) enseguida.
      await act({ type: 'equip', itemId: item.id });
      toastStore.show(`¡Comprado: ${item.name}!`, 'success');
    }
    return true;
  };

  const equip = async (item: CatalogItem) => {
    const outcome = await act({ type: 'equip', itemId: item.id });
    if (outcome.ok) sfx.play('sparkle');
  };

  const unequip = async (item: CatalogItem) => {
    if (!item.slot) return;
    const outcome = await act({ type: 'unequip', slot: item.slot });
    if (outcome.ok) sfx.play('tap');
  };

  const startPreview = (item: CatalogItem) => {
    sfx.play('tap');
    shopPreview.set(item.id);
    setPreview(item);
  };

  const endPreview = useCallback(() => {
    shopPreview.set(null);
    setPreview(null);
  }, []);

  if (preview) {
    const owned = (inventory[preview.id] ?? 0) > 0;
    const affordable = coins >= preview.price && level >= preview.minLevel;
    return (
      <div
        role="dialog"
        aria-label={`Vista previa: ${preview.name}`}
        data-preview={preview.id}
        className="sheet-in fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+98px)] z-[62] mx-auto flex max-w-xl items-center gap-3 rounded-[28px] bg-white p-3 shadow-[0_6px_0_rgba(120,96,140,0.16),0_20px_40px_-16px_rgba(70,50,90,0.5)]"
      >
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-stone-50">
          <ItemArt item={preview} className="size-11" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-rounded text-[11px] font-black tracking-wide text-stone-400 uppercase">
            Vista previa
          </p>
          <p className="font-rounded truncate text-base font-black text-stone-800">
            {preview.name}
          </p>
          {!owned && <Price price={preview.price} affordable={affordable} />}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          {owned ? (
            <GameButton
              size="sm"
              disabled={busy}
              onClick={() => void equip(preview).then(endPreview)}
            >
              Poner
            </GameButton>
          ) : (
            <GameButton
              size="sm"
              tone="green"
              disabled={busy || !affordable}
              onClick={(event) => {
                const target = event.currentTarget;
                void buy(preview, 1, target).then((ok) => ok && endPreview());
              }}
            >
              {level < preview.minLevel ? `Nivel ${preview.minLevel}` : 'Comprar'}
            </GameButton>
          )}
          <GameButton size="sm" tone="white" onClick={endPreview}>
            Volver
          </GameButton>
        </div>
      </div>
    );
  }

  const list = items.filter((item) => item.category === tab);
  const groups = [...new Set(list.map(groupOf))];

  return (
    <BottomSheet
      title="Tienda"
      color="#1C9D69"
      icon={<CoinIcon className="size-8 text-amber-400" />}
      onClose={onClose}
      footer={
        <p className="font-rounded flex items-center justify-between text-sm font-extrabold text-stone-500">
          <span>
            {tab === 'food' ? 'La comida va a la cocina' : 'Toca un dibujo para probarlo'}
          </span>
          <span className="flex items-center gap-1 text-base text-stone-800 tabular-nums">
            <CoinIcon className="size-6 text-amber-400" />
            {coins.toLocaleString('es-ES')}
          </span>
        </p>
      }
    >
      <div
        role="tablist"
        aria-label="Categorías"
        className="sticky top-0 z-10 -mx-4 mb-3 grid grid-cols-4 gap-1.5 bg-[#FFFDFB] px-4 pb-2"
      >
        {SHOP_TABS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={tab === option.id}
            data-tab={option.id}
            onClick={() => onTab(option.id)}
            className={`font-rounded flex flex-col items-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] font-black transition ${
              tab === option.id
                ? 'bg-[#36C48C] text-white shadow-[0_3px_0_#1C9D69]'
                : 'bg-stone-100 text-stone-500'
            }`}
          >
            {option.icon}
            {option.label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="py-10 text-center text-sm font-semibold text-stone-500">
          {loaded ? 'No hay artículos aquí.' : 'Conéctate a internet para ver la tienda.'}
        </p>
      ) : (
        groups.map((group) => (
          <section key={group || 'all'} className="mb-4">
            {group && tab !== 'food' && (
              <h3 className="font-rounded mb-2 text-xs font-black tracking-wide text-stone-400 uppercase">
                {GROUPS[group] ?? group}
              </h3>
            )}
            <ul className="grid grid-cols-2 gap-3 min-[420px]:grid-cols-3">
              {list
                .filter((item) => groupOf(item) === group)
                .map((item) => {
                  const owned = (inventory[item.id] ?? 0) > 0;
                  if (item.category === 'food') {
                    return (
                      <ItemCard
                        key={item.id}
                        item={item}
                        level={level}
                        badge={owned ? `Tienes ${inventory[item.id]}` : undefined}
                        details={item.food && <FoodEffectsList food={item.food} />}
                        actions={
                          <>
                            <Price price={item.price} affordable={coins >= item.price} />
                            <div className="flex gap-1.5">
                              <GameButton
                                size="sm"
                                tone="orange"
                                className="flex-1"
                                disabled={busy || coins < item.price || level < item.minLevel}
                                aria-label={`Comprar 1 ${item.name}`}
                                onClick={(event) => void buy(item, 1, event.currentTarget)}
                              >
                                Comprar
                              </GameButton>
                              <GameButton
                                size="sm"
                                tone="white"
                                disabled={busy || coins < item.price * 5 || level < item.minLevel}
                                aria-label={`Comprar 5 ${item.name}`}
                                onClick={(event) => void buy(item, 5, event.currentTarget)}
                              >
                                ×5
                              </GameButton>
                            </div>
                          </>
                        }
                      />
                    );
                  }
                  const equipped = item.slot ? equipment[item.slot] === item.id : false;
                  return (
                    <ItemCard
                      key={item.id}
                      item={item}
                      level={level}
                      badge={
                        equipped
                          ? item.category === 'accessory'
                            ? 'Puesto'
                            : 'En uso'
                          : owned
                            ? 'Tuyo'
                            : undefined
                      }
                      highlighted={equipped}
                      onPreview={() => startPreview(byId.get(item.id) ?? item)}
                      actions={
                        !owned ? (
                          <>
                            <Price price={item.price} affordable={coins >= item.price} />
                            <GameButton
                              size="sm"
                              tone="green"
                              disabled={busy || coins < item.price || level < item.minLevel}
                              aria-label={`Comprar ${item.name}`}
                              onClick={(event) => void buy(item, 1, event.currentTarget)}
                            >
                              Comprar
                            </GameButton>
                          </>
                        ) : equipped ? (
                          <GameButton
                            size="sm"
                            tone="white"
                            disabled={busy}
                            onClick={() => void unequip(item)}
                          >
                            Quitar
                          </GameButton>
                        ) : (
                          <GameButton
                            size="sm"
                            tone="purple"
                            disabled={busy}
                            onClick={() => void equip(item)}
                          >
                            {item.category === 'accessory' ? 'Poner' : 'Usar'}
                          </GameButton>
                        )
                      }
                    />
                  );
                })}
            </ul>
          </section>
        ))
      )}
    </BottomSheet>
  );
}
