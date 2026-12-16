import 'package:maplibre_gl/maplibre_gl.dart';

/// Shared Jawg Dark MapLibre vector tile configuration for Feedo Delivery Partner.
/// Supply JAWG_ACCESS_TOKEN via `--dart-define=JAWG_ACCESS_TOKEN=...` (never hardcode keys).
class FeedoMapConfig {
  static const String _jawgAccessToken = String.fromEnvironment('JAWG_ACCESS_TOKEN', defaultValue: '');

  /// Free CARTO Dark Matter GL vector fallback so navigation stays crisp & legible even before a Jawg token is set.
  static const String fallbackDarkStyleUrl = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

  static String get jawgDarkStyleUrl {
    if (_jawgAccessToken.trim().isNotEmpty) {
      return 'https://api.jawg.io/styles/jawg-dark.json?access-token=${Uri.encodeComponent(_jawgAccessToken.trim())}';
    }
    return fallbackDarkStyleUrl;
  }

  static const LatLng defaultCenter = LatLng(12.9716, 77.5946);
  static const double defaultZoom = 15.0;
  static const double minZoom = 5.0;
  static const double maxZoom = 20.0;

  static const String pickupColor = '#FACC15';
  static const String dropoffColor = '#34D399';
  static const String routeLineColor = '#D4AF37';
}
