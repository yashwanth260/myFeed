import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';
import '../config/map_config.dart';

/// Controller wrapper allowing smooth rider marker & bearing updates
/// without rebuilding or re-rendering the underlying MapLibre widget.
class JawgTrackingMapController {
  MapLibreMapController? _mapController;
  Symbol? _riderSymbol;

  void attach(MapLibreMapController controller) {
    _mapController = controller;
  }

  Future<void> setRiderSymbol(Symbol symbol) async {
    _riderSymbol = symbol;
  }

  Future<void> updateRiderPosition({
    required double lat,
    required double lng,
    double bearing = 0,
    bool followCamera = false,
  }) async {
    final controller = _mapController;
    if (controller == null) return;

    final target = LatLng(lat, lng);
    if (_riderSymbol != null) {
      await controller.updateSymbol(
        _riderSymbol!,
        SymbolOptions(geometry: target, iconRotate: bearing),
      );
    }
    if (followCamera) {
      await controller.animateCamera(
        CameraUpdate.newCameraPosition(
          CameraPosition(target: target, zoom: 15.5, bearing: bearing, tilt: 30),
        ),
      );
    }
  }
}

class JawgDarkTrackingMap extends StatefulWidget {
  final LatLng restaurantLocation;
  final LatLng customerLocation;
  final LatLng? initialRiderLocation;
  final JawgTrackingMapController? controller;

  const JawgDarkTrackingMap({
    super.key,
    required this.restaurantLocation,
    required this.customerLocation,
    this.initialRiderLocation,
    this.controller,
  });

  @override
  State<JawgDarkTrackingMap> createState() => _JawgDarkTrackingMapState();
}

class _JawgDarkTrackingMapState extends State<JawgDarkTrackingMap> {
  MapLibreMapController? _controller;

  Future<void> _onStyleLoaded() async {
    final controller = _controller;
    if (controller == null) return;

    // High-contrast pickup marker (restaurant)
    await controller.addCircle(
      CircleOptions(
        geometry: widget.restaurantLocation,
        circleRadius: 9,
        circleColor: FeedoMapConfig.restaurantMarkerColor,
        circleStrokeWidth: 2,
        circleStrokeColor: '#0A0A0D',
      ),
    );

    // High-contrast drop-off marker (customer)
    await controller.addCircle(
      CircleOptions(
        geometry: widget.customerLocation,
        circleRadius: 9,
        circleColor: FeedoMapConfig.customerMarkerColor,
        circleStrokeWidth: 2,
        circleStrokeColor: '#0A0A0D',
      ),
    );

    // Rider symbol updated smoothly via JawgTrackingMapController
    final riderPos = widget.initialRiderLocation ?? widget.restaurantLocation;
    final symbol = await controller.addSymbol(
      SymbolOptions(
        geometry: riderPos,
        iconSize: 1.2,
        textField: 'RIDER',
        textColor: FeedoMapConfig.riderMarkerColor,
        textOffset: const Offset(0, 1.4),
        textSize: 10,
      ),
    );
    await widget.controller?.setRiderSymbol(symbol);
  }

  @override
  Widget build(BuildContext context) {
    return MapLibreMap(
      styleString: FeedoMapConfig.jawgDarkStyleUrl,
      initialCameraPosition: CameraPosition(
        target: widget.initialRiderLocation ?? widget.restaurantLocation,
        zoom: FeedoMapConfig.defaultZoom,
      ),
      minMaxZoomPreference: const MinMaxZoomPreference(
        FeedoMapConfig.minZoom,
        FeedoMapConfig.maxZoom,
      ),
      tiltGesturesEnabled: true,
      rotateGesturesEnabled: true,
      compassEnabled: true,
      myLocationEnabled: false,
      onMapCreated: (controller) {
        _controller = controller;
        widget.controller?.attach(controller);
      },
      onStyleLoadedCallback: _onStyleLoaded,
    );
  }
}
