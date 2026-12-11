/**
 * Tipos de la base de datos de Supabase.
 *
 * Todavía no hay tablas: el esquema `public` está vacío. Cuando se creen, este fichero se
 * regenerará con la CLI de Supabase (ver README):
 *
 *   pnpm dlx supabase gen types typescript --project-id wloyjhrurbidsxfvkxjp > client/src/services/supabase/database.types.ts
 */
type EmptyRecord = Record<never, never>;

export interface Database {
  public: {
    Tables: EmptyRecord;
    Views: EmptyRecord;
    Functions: EmptyRecord;
    Enums: EmptyRecord;
    CompositeTypes: EmptyRecord;
  };
}
