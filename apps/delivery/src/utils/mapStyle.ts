import { StyleSpecification, setWorkerUrl } from 'maplibre-gl';

setWorkerUrl('/maplibre-gl-worker.mjs');

/**
 * Returns the MapLibre GL JS vector style URL for Jawg Dark when
 * VITE_JAWG_ACCESS_TOKEN is configured, falling back to OpenFreeMap's
 * free dark vector tiles so the map always renders crisp vectors at any zoom.
 */
export const FALLBACK_DARK_VECTOR_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

export function getJawgDarkMapStyle(): string | StyleSpecification {
  const token = String((import.meta as any)?.env?.VITE_JAWG_ACCESS_TOKEN || '').trim();
  if (token) {
    return `https://api.jawg.io/styles/jawg-dark.json?access-token=${encodeURIComponent(token)}`;
  }
  return FALLBACK_DARK_VECTOR_STYLE;
}
