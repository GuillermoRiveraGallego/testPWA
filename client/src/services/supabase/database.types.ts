/**
 * Tipos de la base de datos de Supabase (esquema `public`), escritos a mano con el mismo formato
 * que genera la CLI. Si se prefiere regenerarlos:
 *
 *   pnpm dlx supabase gen types typescript --project-id wloyjhrurbidsxfvkxjp > client/src/services/supabase/database.types.ts
 *
 * Origen: `supabase/migrations/20261211150000_pets.sql`.
 */
type EmptyRecord = Record<never, never>;

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      pets: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          weight: number;
          hunger: number;
          hygiene: number;
          happiness: number;
          energy: number;
          level: number;
          experience: number;
          coins: number;
          created_at: string;
          updated_at: string;
          last_interaction_at: string;
          last_stats_update_at: string;
          last_petted_at: string | null;
          revision: number;
        };
        /** Los jugadores no pueden insertar directamente (solo con `create_my_pet`). */
        Insert: never;
        /** Los jugadores no pueden modificar directamente (solo con RPC). */
        Update: never;
        Relationships: [];
      };
    };
    Views: EmptyRecord;
    Functions: {
      get_my_pet: { Args: Record<PropertyKey, never>; Returns: Json };
      create_my_pet: { Args: { p_name: string }; Returns: Json };
      pet_my_pet: { Args: Record<PropertyKey, never>; Returns: Json };
    };
    Enums: EmptyRecord;
    CompositeTypes: EmptyRecord;
  };
}
