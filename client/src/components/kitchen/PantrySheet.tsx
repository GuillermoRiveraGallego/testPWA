import { useState } from 'react';
import { sfx } from '../../audio/sfx';
import { usePetState, useCatalog } from '../../game/pet/usePet';
import { useGameAction } from '../../game/useGameAction';
import { burst, star } from '../../ui/particles';
import { BasketIcon, CoinIcon } from '../icons/GameIcons';
import { FoodEffectsList, ItemCard, Price } from '../shop/ItemCards';
import { BottomSheet } from '../ui/BottomSheet';
import { GameButton } from '../ui/GameButton';

/** Comprar comida con monedas desde la cocina. */
export function PantrySheet({ onClose }: { onClose: () => void }) {
  const { snapshot, pending } = usePetState();
  const { items, loaded } = useCatalog();
  const act = useGameAction();
  const [lastBought, setLastBought] = useState<string | null>(null);
  const foods = items.filter((item) => item.category === 'food');
  const coins = snapshot?.pet.coins ?? 0;
  const level = snapshot?.pet.level ?? 1;
  const buying = pending.includes('buy');

  const buy = async (itemId: string, quantity: number, button: HTMLElement) => {
    const outcome = await act({ type: 'buy', itemId, quantity });
    if (!outcome.ok) return;
    sfx.play('buy');
    setLastBought(itemId);
    const rect = button.getBoundingClientRect();
    burst(rect.left + rect.width / 2, rect.top, {
      html: star('#FFC94D'),
      count: 6,
      size: 14,
      distance: [20, 50],
    });
  };

  return (
    <BottomSheet
      title="Despensa"
      color="#FF8F66"
      icon={<BasketIcon className="size-7 text-[#FF8F66]" />}
      onClose={onClose}
      footer={
        <p className="font-rounded flex items-center justify-between text-sm font-extrabold text-stone-500">
          <span>Arrastra la comida hasta su boca</span>
          <span className="flex items-center gap-1 text-base text-stone-800 tabular-nums">
            <CoinIcon className="size-6 text-amber-400" />
            {coins.toLocaleString('es-ES')}
          </span>
        </p>
      }
    >
      {foods.length === 0 ? (
        <p className="py-10 text-center text-sm font-semibold text-stone-500">
          {loaded ? 'No hay alimentos a la venta.' : 'Conéctate a internet para ver la despensa.'}
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 pt-1 min-[420px]:grid-cols-3">
          {foods.map((item) => {
            const owned = snapshot?.inventory[item.id] ?? 0;
            return (
              <ItemCard
                key={item.id}
                item={item}
                level={level}
                badge={owned > 0 ? `Tienes ${owned}` : undefined}
                highlighted={lastBought === item.id}
                details={item.food && <FoodEffectsList food={item.food} />}
                actions={
                  <>
                    <Price price={item.price} affordable={coins >= item.price} />
                    <div className="flex gap-1.5">
                      <GameButton
                        size="sm"
                        tone="orange"
                        className="flex-1"
                        disabled={buying || coins < item.price || level < item.minLevel}
                        aria-label={`Comprar 1 ${item.name}`}
                        onClick={(event) => void buy(item.id, 1, event.currentTarget)}
                      >
                        Comprar
                      </GameButton>
                      <GameButton
                        size="sm"
                        tone="white"
                        disabled={buying || coins < item.price * 5 || level < item.minLevel}
                        aria-label={`Comprar 5 ${item.name}`}
                        onClick={(event) => void buy(item.id, 5, event.currentTarget)}
                      >
                        ×5
                      </GameButton>
                    </div>
                  </>
                }
              />
            );
          })}
        </ul>
      )}
    </BottomSheet>
  );
}
