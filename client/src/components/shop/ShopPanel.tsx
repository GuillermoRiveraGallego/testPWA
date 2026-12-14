import { useCallback, useEffect, useState } from 'react';
import { sfx } from '../../audio/sfx';
import type { ItemCategory } from '../../game/catalog/CatalogStore';
import { shopPreview } from '../../game/shopPreview';
import { ShopSheet } from './ShopSheet';
import { SHOP_TABS } from './shopTabs';

/** Tienda (habitación): cuatro secciones que abren el catálogo. */
export function ShopPanel() {
  const [tab, setTab] = useState<ItemCategory | null>(null);
  const close = useCallback(() => setTab(null), []);

  // Al salir de la tienda se termina cualquier vista previa.
  useEffect(() => () => shopPreview.set(null), []);

  return (
    <>
      <div className="absolute inset-x-2 bottom-1 z-20 grid grid-cols-4 gap-2 rounded-[26px] bg-white/80 p-2 shadow-[0_4px_0_rgba(120,96,140,0.12)] backdrop-blur-sm">
        {SHOP_TABS.map((option) => (
          <button
            key={option.id}
            type="button"
            data-shop-section={option.id}
            onClick={() => {
              sfx.play('tap');
              setTab(option.id);
            }}
            className="font-rounded flex h-[74px] flex-col items-center justify-center gap-1 rounded-[20px] bg-white text-[11px] font-black text-[#1C9D69] shadow-[0_4px_0_#1C9D69] transition active:translate-y-[3px] active:shadow-[0_1px_0_#1C9D69]"
          >
            <span className="grid size-9 place-items-center rounded-full bg-[#DBF7EA]">
              {option.icon}
            </span>
            {option.label}
          </button>
        ))}
      </div>
      {tab && <ShopSheet tab={tab} onTab={setTab} onClose={close} />}
    </>
  );
}
