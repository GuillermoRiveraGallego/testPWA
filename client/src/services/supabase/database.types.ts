/**
 * Tipos de la base de datos de Supabase (esquema `public`), escritos a mano con el mismo formato
 * que genera la CLI. Si se prefiere regenerarlos:
 *
 *   pnpm dlx supabase gen types typescript --project-id wloyjhrurbidsxfvkxjp > client/src/services/supabase/database.types.ts
 *
 * Origen: `supabase/migrations/` (las tablas se leen siempre a través de las RPC, que devuelven JSON).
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
      get_catalog: { Args: Record<PropertyKey, never>; Returns: Json };
      buy_item: {
        Args: { p_item_id: string; p_quantity: number; p_request_id: string };
        Returns: Json;
      };
      feed_pet: { Args: { p_item_id: string; p_request_id: string }; Returns: Json };
      wash_pet: { Args: { p_request_id: string }; Returns: Json };
      sleep_pet: { Args: { p_request_id: string }; Returns: Json };
      wake_pet: { Args: { p_request_id: string }; Returns: Json };
      start_minigame: { Args: { p_game: string; p_request_id: string }; Returns: Json };
      finish_minigame: {
        Args: { p_session_id: string; p_score: number; p_request_id: string };
        Returns: Json;
      };
      equip_item: { Args: { p_item_id: string; p_request_id: string }; Returns: Json };
      unequip_slot: { Args: { p_slot: string; p_request_id: string }; Returns: Json };
      collect_poop: { Args: { p_poop: number; p_request_id: string }; Returns: Json };
    };
    Enums: EmptyRecord;
    CompositeTypes: EmptyRecord;
  };
}
