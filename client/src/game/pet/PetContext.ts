import { createContext } from 'react';
import type { PetStore } from './PetStore';

export const PetContext = createContext<PetStore | null>(null);
