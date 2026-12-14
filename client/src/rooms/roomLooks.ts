import type { CSSProperties } from 'react';
import type { RoomId } from '../game/rooms';

/** Pared, papel pintado, suelo y zócalo de una habitación. */
export interface RoomLook {
  wall: string;
  wallPattern?: CSSProperties;
  floor: { color: string; pattern: string; patternSize: string };
  baseboard: string;
}

/** Aspecto de cada escena: estilo (o el de siempre) y decoración comprada. */
export interface SceneProps {
  look: RoomLook;
  decor?: string;
}

const checker = (a: string, b: string) =>
  `conic-gradient(${a} 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0)`;
const dots = (color: string, size = 30) => ({
  backgroundImage: `radial-gradient(circle, ${color} 3px, transparent 3.5px)`,
  backgroundSize: `${size}px ${size}px`,
});
const stripes = (color: string, width = 22) => ({
  backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 ${width}px, transparent ${width}px ${width * 2}px)`,
});
const tiles = (color: string, size = 36) => ({
  backgroundImage: `linear-gradient(${color} 2px, transparent 2px), linear-gradient(90deg, ${color} 2px, transparent 2px)`,
  backgroundSize: `${size}px ${size}px`,
});
const planks = (a: string, b: string) =>
  `repeating-linear-gradient(90deg, ${a} 0 58px, ${b} 58px 61px)`;

/** Aspecto original de cada habitación. */
export const DEFAULT_LOOKS: Record<RoomId, RoomLook> = {
  kitchen: {
    wall: 'linear-gradient(180deg, #FFF4EC 0%, #FFE3D3 100%)',
    wallPattern: dots('rgba(255,143,102,0.16)'),
    floor: { color: '#FCE0CC', pattern: checker('#F9CBAD', '#FFF1E7'), patternSize: '90px 90px' },
    baseboard: '#F6B394',
  },
  bathroom: {
    wall: 'linear-gradient(180deg, #F0FBFF 0%, #D4F0FB 100%)',
    wallPattern: tiles('rgba(69,187,232,0.16)'),
    floor: { color: '#CDEFFA', pattern: checker('#BCE6F5', '#E8F8FE'), patternSize: '60px 60px' },
    baseboard: '#9ADAF1',
  },
  games: {
    wall: 'linear-gradient(180deg, #F8F3FF 0%, #E6DAFF 100%)',
    wallPattern: {
      backgroundImage:
        'radial-gradient(circle at 20% 30%, rgba(255,143,184,0.35) 3px, transparent 3.5px), radial-gradient(circle at 70% 70%, rgba(127,216,245,0.4) 3px, transparent 3.5px), radial-gradient(circle at 80% 20%, rgba(255,212,92,0.45) 2.5px, transparent 3px)',
      backgroundSize: '80px 80px',
    },
    floor: {
      color: '#DCCEFB',
      pattern: 'repeating-linear-gradient(90deg, #D3C2FA 0 50px, #E6DCFD 50px 100px)',
      patternSize: 'auto',
    },
    baseboard: '#C1A9F7',
  },
  bedroom: {
    wall: 'linear-gradient(180deg, #DEE2FC 0%, #C5CCF2 100%)',
    wallPattern: stripes('rgba(255,255,255,0.22)'),
    floor: { color: '#C3BCEB', pattern: planks('#C8C0EE', '#B3AAE2'), patternSize: 'auto' },
    baseboard: '#A7B0EA',
  },
  shop: {
    wall: 'linear-gradient(180deg, #F1FDF7 0%, #D6F5E6 100%)',
    wallPattern: stripes('rgba(54,196,140,0.10)', 28),
    floor: { color: '#CDEFDF', pattern: checker('#BDEAD4', '#EAFBF2'), patternSize: '80px 80px' },
    baseboard: '#8EDDB9',
  },
};

/** Estilos que se compran en la tienda (id del catálogo → habitación y aspecto). */
export const STYLE_LOOKS: Record<string, { room: RoomId; look: RoomLook }> = {
  style_kitchen_mint: {
    room: 'kitchen',
    look: {
      wall: 'linear-gradient(180deg, #F0FFF8 0%, #CFF3E3 100%)',
      wallPattern: dots('rgba(54,196,140,0.18)'),
      floor: { color: '#CDEFDF', pattern: checker('#B5E6CF', '#F0FFF8'), patternSize: '90px 90px' },
      baseboard: '#7FD8B0',
    },
  },
  style_kitchen_lemon: {
    room: 'kitchen',
    look: {
      wall: 'linear-gradient(180deg, #FFFCE8 0%, #FFF0B5 100%)',
      wallPattern: stripes('rgba(255,201,77,0.2)', 18),
      floor: { color: '#FFF0BF', pattern: checker('#FFE08A', '#FFF9E3'), patternSize: '90px 90px' },
      baseboard: '#F5C842',
    },
  },
  style_bath_pink: {
    room: 'bathroom',
    look: {
      wall: 'linear-gradient(180deg, #FFF4F9 0%, #FFDCEB 100%)',
      wallPattern: tiles('rgba(255,111,168,0.16)'),
      floor: { color: '#FFDDEA', pattern: checker('#FFC6DC', '#FFF1F7'), patternSize: '60px 60px' },
      baseboard: '#FFAACB',
    },
  },
  style_bath_ocean: {
    room: 'bathroom',
    look: {
      wall: 'linear-gradient(180deg, #E6F3FF 0%, #B9D9FA 100%)',
      wallPattern: {
        backgroundImage:
          'radial-gradient(circle at 50% 100%, transparent 14px, rgba(74,140,230,0.18) 15px 17px, transparent 18px)',
        backgroundSize: '40px 22px',
      },
      floor: { color: '#B6D7F7', pattern: checker('#9CC7F2', '#DCEDFF'), patternSize: '60px 60px' },
      baseboard: '#6FA3E6',
    },
  },
  style_games_candy: {
    room: 'games',
    look: {
      wall: 'linear-gradient(180deg, #FFF2F8 0%, #FFD8EA 100%)',
      wallPattern: {
        backgroundImage:
          'repeating-linear-gradient(45deg, rgba(255,111,168,0.14) 0 14px, transparent 14px 28px)',
      },
      floor: {
        color: '#FFE0EE',
        pattern: 'repeating-linear-gradient(90deg, #C9F2E0 0 50px, #FFE0EE 50px 100px)',
        patternSize: 'auto',
      },
      baseboard: '#FF9EC4',
    },
  },
  style_games_space: {
    room: 'games',
    look: {
      wall: 'linear-gradient(180deg, #3A3478 0%, #5A4BA6 100%)',
      wallPattern: {
        backgroundImage:
          'radial-gradient(circle at 15% 25%, #fff 1.6px, transparent 2px), radial-gradient(circle at 65% 60%, #FFE58A 2px, transparent 2.5px), radial-gradient(circle at 85% 15%, #fff 1.2px, transparent 1.6px)',
        backgroundSize: '90px 90px',
      },
      floor: {
        color: '#4A3F8F',
        pattern: 'repeating-linear-gradient(90deg, #463B88 0 50px, #5547A0 50px 100px)',
        patternSize: 'auto',
      },
      baseboard: '#7B6BE0',
    },
  },
  style_bedroom_sunset: {
    room: 'bedroom',
    look: {
      wall: 'linear-gradient(180deg, #FFE9D9 0%, #FFC8B4 100%)',
      wallPattern: stripes('rgba(255,255,255,0.25)'),
      floor: { color: '#EBC0AE', pattern: planks('#EFC6B4', '#DDA894'), patternSize: 'auto' },
      baseboard: '#F29E86',
    },
  },
  style_bedroom_forest: {
    room: 'bedroom',
    look: {
      wall: 'linear-gradient(180deg, #EEF8E6 0%, #CBE8B8 100%)',
      wallPattern: dots('rgba(95,194,90,0.2)', 34),
      floor: { color: '#D5C2A4', pattern: planks('#DAC8AA', '#C5AE8A'), patternSize: 'auto' },
      baseboard: '#9BC48A',
    },
  },
};

/** Aspecto de una habitación con el estilo equipado (o el original). */
export function lookFor(room: RoomId, styleId: string | undefined): RoomLook {
  const style = styleId ? STYLE_LOOKS[styleId] : undefined;
  return style && style.room === room ? style.look : DEFAULT_LOOKS[room];
}

/** Ranuras de una habitación en el equipamiento. */
export const styleSlot = (room: RoomId) => `style:${room}`;
export const decorSlot = (room: RoomId) => `decor:${room}`;
