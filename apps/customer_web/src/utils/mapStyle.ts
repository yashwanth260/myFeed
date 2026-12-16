import { StyleSpecification, setWorkerUrl } from 'maplibre-gl';

setWorkerUrl('/maplibre-gl-worker.mjs');

/**
 * Returns the MapLibre GL JS vector style URL for Jawg Dark when
 * VITE_JAWG_ACCESS_TOKEN is configured, falling back to OpenFreeMap's
 * free dark vector tiles so the map always renders crisp vectors at any zoom.
 */
export const FALLBACK_DARK_VECTOR_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export function getJawgDarkMapStyle(): string | StyleSpecification {
  const token = String((import.meta as any)?.env?.VITE_JAWG_ACCESS_TOKEN || '').trim();
  if (token) {
    return `https://api.jawg.io/styles/jawg-dark.json?access-token=${encodeURIComponent(token)}`;
  }
  return FALLBACK_DARK_VECTOR_STYLE;
}

export function getSatelliteHybridMapStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      'esri-satellite': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
      },
      'esri-roads': {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
      },
      'esri-labels': {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
      },
    },
    layers: [
      { id: 'esri-satellite-layer', type: 'raster', source: 'esri-satellite' },
      { id: 'esri-roads-layer', type: 'raster', source: 'esri-roads' },
      { id: 'esri-labels-layer', type: 'raster', source: 'esri-labels' },
    ],
  };
}
