// Supabase has been removed — Feedo now runs on AWS RDS (PostgreSQL), AWS S3, and Direct Google OAuth via apps/api.
// This minimal compatibility module preserves imports for legacy service files while routing all live data through apps/api.

export const isSupabaseConfigured = (): boolean => false;

export const getSupabaseClient = (): null => null;

export const saveSupabaseCredentials = (_url: string, _key: string): void => {
  // No-op: Supabase removed in favor of AWS RDS & S3
};

export const clearSupabaseCredentials = (): void => {
  try {
    localStorage.removeItem('feedo_supabase_url');
    localStorage.removeItem('feedo_supabase_key');
  } catch {}
};

export async function invokeEdgeFunction<T = any>(
  _functionName: string,
  _payload: Record<string, any>,
  _restaurantId?: string,
): Promise<{ success: boolean; data?: T; error?: string }> {
  return {
    success: false,
    error: 'Supabase has been removed. Use the Feedo AWS backend API (/api/v1/*).',
  };
}

export const SQL_SCHEMA_DDL = '-- Feedo database schema is managed by Prisma on AWS RDS PostgreSQL (prisma/schema.prisma).';
