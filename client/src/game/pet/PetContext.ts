import { createContext } from 'react';
import type { CatalogStore } from '../catalog/CatalogStore';
import type { PetStore } from './PetStore';

export const PetContext = createContext<PetStore | null>(null);
export const CatalogContext = createContext<CatalogStore | null>(null);
