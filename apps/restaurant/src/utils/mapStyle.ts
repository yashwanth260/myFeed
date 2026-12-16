import { StyleSpecification } from 'maplibre-gl';

/**
 * Returns the MapLibre GL JS vector style URL for Jawg Dark when
 * VITE_JAWG_ACCESS_TOKEN is configured, falling back to OpenFreeMap's
 * free dark vector tiles so the map always renders crisp vectors at any zoom.
 */
export const OPENFREEMAP_DARK_VECTOR_STYLE = 'https://tiles.openfreemap.org/styles/dark';

export function getJawgDarkMapStyle(): string | StyleSpecification {
  const token = String((import.meta as any)?.env?.VITE_JAWG_ACCESS_TOKEN || '').trim();
  if (token) {
    return `https://api.jawg.io/styles/jawg-dark.json?access-token=${encodeURIComponent(token)}`;
  }
  return OPENFREEMAP_DARK_VECTOR_STYLE;
}
