import { StyleSpecification, setWorkerUrl, type Map as MapLibreMap } from 'maplibre-gl';

setWorkerUrl('/maplibre-gl-worker.mjs');

/**
 * Returns the MapLibre GL JS vector style URL for Jawg Dark when
 * VITE_JAWG_ACCESS_TOKEN is configured, falling back to OpenFreeMap's
 * free full-detail vector tiles so the map always renders crisp vectors at any zoom.
 */
export const FALLBACK_DARK_VECTOR_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export function getJawgDarkMapStyle(): string | StyleSpecification {
  const token = String((import.meta as any)?.env?.VITE_JAWG_ACCESS_TOKEN || '').trim();
  if (token) {
    return `https://api.jawg.io/styles/jawg-dark.json?access-token=${encodeURIComponent(token)}`;
  }
  return FALLBACK_DARK_VECTOR_STYLE;
}

/**
 * Configures Delivery Partner MapLibre layers for maximum street-level legibility:
 * 1. Priority Layers: Lower minzoom for housenumber, building, and place layers (visible up to zoom 22).
 * 2. Font Legibility: High-contrast text halos and bold weights strictly on place_label/place and housenumber layers.
 * 3. Decluttering: Collision buffers (text-padding, symbol-avoid-edges, viewport alignment) so house numbers
 *    never overlap or drop during map rotation.
 */
export function applyDeliveryLegibilityConfig(map: MapLibreMap): void {
  const style = map.getStyle();
  if (!style?.layers) return;

  const isJawg = Boolean(String((import.meta as any)?.env?.VITE_JAWG_ACCESS_TOKEN || '').trim());
  // Liberty is inverted via .feedo-map-dark CSS, so dark text + white halo becomes crisp white text + dark halo.
  const placeTextColor = isJawg ? '#F8FAFC' : '#0A0A0D';
  const placeHaloColor = isJawg ? '#0A0A0D' : '#FFFFFF';
  const houseTextColor = isJawg ? '#FACC15' : '#1E293B';
  const houseHaloColor = isJawg ? '#0A0A0D' : '#FFFFFF';

  const layers = style.layers;

  for (const layer of layers) {
    const id = layer.id;
    const sourceLayer = (layer as any)['source-layer'] as string | undefined;

    // 1. Priority zoom levels for building & building-3d
    if (id === 'building' || sourceLayer === 'building') {
      const targetMin = id.includes('3d') ? 12.5 : 11;
      try {
        map.setLayerZoomRange(id, targetMin, 22);
      } catch {}
    }

    // 2. Priority zoom + bold high-contrast halos + collision buffers on place / place_label layers
    const isPlaceLayer =
      id.startsWith('place_label') ||
      sourceLayer === 'place' ||
      id.startsWith('label_');
    if (isPlaceLayer && layer.type === 'symbol') {
      const lowerMin =
        id.includes('other') || id.includes('suburb') || id.includes('neighbourhood')
          ? 6
          : id.includes('village')
            ? 7
            : id.includes('town')
              ? 4
              : 2;
      try {
        map.setLayerZoomRange(id, lowerMin, 22);
        map.setPaintProperty(id, 'text-color', placeTextColor);
        map.setPaintProperty(id, 'text-halo-color', placeHaloColor);
        map.setPaintProperty(id, 'text-halo-width', 2.2);
        map.setPaintProperty(id, 'text-halo-blur', 0.4);
        map.setLayoutProperty(id, 'text-font', ['Noto Sans Bold']);
        map.setLayoutProperty(id, 'text-padding', 6);
        map.setLayoutProperty(id, 'text-allow-overlap', false);
        map.setLayoutProperty(id, 'text-ignore-placement', false);
        map.setLayoutProperty(id, 'symbol-avoid-edges', true);
      } catch {}
    }

    // 3. Existing housenumber layer (e.g. Jawg style)
    if (id.includes('housenumber') || sourceLayer === 'housenumber') {
      try {
        map.setLayerZoomRange(id, 14, 22);
        map.setPaintProperty(id, 'text-color', houseTextColor);
        map.setPaintProperty(id, 'text-halo-color', houseHaloColor);
        map.setPaintProperty(id, 'text-halo-width', 2.2);
        map.setPaintProperty(id, 'text-halo-blur', 0.3);
        map.setLayoutProperty(id, 'text-font', ['Noto Sans Bold']);
        map.setLayoutProperty(id, 'text-padding', 6);
        map.setLayoutProperty(id, 'text-allow-overlap', false);
        map.setLayoutProperty(id, 'text-ignore-placement', false);
        map.setLayoutProperty(id, 'text-rotation-alignment', 'viewport');
        map.setLayoutProperty(id, 'text-pitch-alignment', 'viewport');
        map.setLayoutProperty(id, 'symbol-avoid-edges', true);
      } catch {}
    }
  }

  // Add dedicated housenumber symbol layer if not already present (OpenFreeMap Liberty omits it by default)
  const hasHouseLayer = layers.some((l) => l.id === 'feedo-housenumber' || l.id.includes('housenumber'));
  const vectorSourceName = style.sources?.openmaptiles
    ? 'openmaptiles'
    : Object.keys(style.sources || {}).find((k) => style.sources?.[k]?.type === 'vector');

  if (!hasHouseLayer && vectorSourceName) {
    try {
      map.addLayer({
        id: 'feedo-housenumber',
        type: 'symbol',
        source: vectorSourceName,
        'source-layer': 'housenumber',
        minzoom: 14,
        maxzoom: 22,
        layout: {
          'text-field': ['to-string', ['get', 'housenumber']],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 17, 12.5, 20, 14],
          'text-padding': 6,
          'text-allow-overlap': false,
          'text-ignore-placement': false,
          'text-optional': true,
          'text-rotation-alignment': 'viewport',
          'text-pitch-alignment': 'viewport',
          'symbol-avoid-edges': true,
        },
        paint: {
          'text-color': houseTextColor,
          'text-halo-color': houseHaloColor,
          'text-halo-width': 2.2,
          'text-halo-blur': 0.3,
        },
      });
    } catch {}
  }
}
