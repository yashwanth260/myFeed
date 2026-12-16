import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';
import '../config/map_config.dart';

/// High-contrast Jawg Dark vector navigation map for night deliveries.
/// Draws distinct pickup & drop-off pins plus a bright gold route polyline.
class JawgDarkNavigationMap extends StatefulWidget {
  final LatLng pickupLocation;
  final LatLng dropoffLocation;
  final List<LatLng> routePoints;
  final LatLng? riderLocation;

  const JawgDarkNavigationMap({
    super.key,
    required this.pickupLocation,
    required this.dropoffLocation,
    this.routePoints = const [],
    this.riderLocation,
  });

  @override
  State<JawgDarkNavigationMap> createState() => _JawgDarkNavigationMapState();
}

class _JawgDarkNavigationMapState extends State<JawgDarkNavigationMap> {
  MapLibreMapController? _controller;
  Line? _routeLine;

  Future<void> _onStyleLoaded() async {
    final controller = _controller;
    if (controller == null) return;

    final geometry = widget.routePoints.isNotEmpty
        ? widget.routePoints
        : <LatLng>[widget.pickupLocation, widget.dropoffLocation];

    _routeLine = await controller.addLine(
      LineOptions(
        geometry: geometry,
        lineColor: FeedoMapConfig.routeLineColor,
        lineWidth: 4.5,
        lineOpacity: 0.95,
      ),
    );

    // Pickup pin (Amber)
    await controller.addCircle(
      CircleOptions(
        geometry: widget.pickupLocation,
        circleRadius: 10,
        circleColor: FeedoMapConfig.pickupColor,
        circleStrokeWidth: 2,
        circleStrokeColor: '#0A0A0D',
      ),
    );

    // Drop-off pin (Emerald)
    await controller.addCircle(
      CircleOptions(
        geometry: widget.dropoffLocation,
        circleRadius: 10,
        circleColor: FeedoMapConfig.dropoffColor,
        circleStrokeWidth: 2,
        circleStrokeColor: '#0A0A0D',
      ),
    );
  }

  @override
  void didUpdateWidget(covariant JawgDarkNavigationMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (_controller != null && _routeLine != null && widget.routePoints != oldWidget.routePoints) {
      final geometry = widget.routePoints.isNotEmpty
          ? widget.routePoints
          : <LatLng>[widget.pickupLocation, widget.dropoffLocation];
      _controller!.updateLine(_routeLine!, LineOptions(geometry: geometry));
    }
  }

  @override
  Widget build(BuildContext context) {
    return MapLibreMap(
      styleString: FeedoMapConfig.jawgDarkStyleUrl,
      initialCameraPosition: CameraPosition(
        target: widget.riderLocation ?? widget.pickupLocation,
        zoom: FeedoMapConfig.defaultZoom,
        tilt: 25,
      ),
      minMaxZoomPreference: const MinMaxZoomPreference(
        FeedoMapConfig.minZoom,
        FeedoMapConfig.maxZoom,
      ),
      tiltGesturesEnabled: true,
      rotateGesturesEnabled: true,
      compassEnabled: true,
      myLocationEnabled: true,
      myLocationTrackingMode: MyLocationTrackingMode.tracking,
      onMapCreated: (controller) => _controller = controller,
      onStyleLoadedCallback: _onStyleLoaded,
    );
  }
}
