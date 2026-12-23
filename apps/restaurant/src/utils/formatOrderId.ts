/**
 * Formats any raw order ID (e.g. UUID) into a consistent FEEDO + unique numeric ID.
 * Keeps the underlying database UUID unchanged for API calls while displaying e.g. FEEDO4829104.
 */
export function formatFeedoOrderId(rawId?: string | null): string {
  const s = String(rawId || '').trim();
  if (!s) return 'FD-0000';
  if (/^FD-/i.test(s) || /^FEEDO\d+$/i.test(s)) return s.toUpperCase();

  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  const numeric = String((Math.abs(hash) % 9000000) + 1000000);
  return `FEEDO${numeric}`;
}
