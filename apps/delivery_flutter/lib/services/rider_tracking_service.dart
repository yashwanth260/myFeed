import 'dart:async';
import 'package:flutter/widgets.dart';
import 'package:geolocator/geolocator.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'background_location_service.dart';

/// Streams live GPS coordinates (distanceFilter: 10m) and emits `rider_location_ping`
/// every 4 seconds to the `/tracking` Socket.io namespace while an order is active.
class RiderTrackingService {
  static const Set<String> activeTrackingStatuses = {
    'ASSIGNED',
    'PICKED_UP',
    'OUT_FOR_DELIVERY',
  };

  io.Socket? _socket;
  StreamSubscription<Position>? _positionSub;
  Timer? _pingTimer;
  Position? _latestPosition;
  String? _activeOrderId;
  String? _riderId;

  bool get isTracking => _activeOrderId != null;

  Future<void> syncOrderTracking({
    required String socketBaseUrl,
    required String jwtToken,
    required String orderId,
    required String riderId,
    required String orderStatus,
  }) async {
    final normalized = orderStatus.trim().toUpperCase();
    if (!activeTrackingStatuses.contains(normalized)) {
      await stopTracking();
      return;
    }

    if (_activeOrderId == orderId && _socket?.connected == true) {
      return;
    }

    await startTracking(
      socketBaseUrl: socketBaseUrl,
      jwtToken: jwtToken,
      orderId: orderId,
      riderId: riderId,
    );
  }

  Future<void> startTracking({
    required String socketBaseUrl,
    required String jwtToken,
    required String orderId,
    required String riderId,
    BuildContext? context,
  }) async {
    await stopTracking();

    final startedBg = await BackgroundLocationService.start(
      socketBaseUrl: socketBaseUrl,
      jwtToken: jwtToken,
      orderId: orderId,
      riderId: riderId,
      context: context,
    );
    if (startedBg) {
      _activeOrderId = orderId;
      _riderId = riderId;
      return;
    }

    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) return;

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      return;
    }

    _activeOrderId = orderId;
    _riderId = riderId;

    final cleanBase = socketBaseUrl.replaceAll(RegExp(r'/$'), '');
    _socket = io.io(
      '$cleanBase/tracking',
      io.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .setAuth({'token': jwtToken})
          .enableAutoConnect()
          .enableReconnection()
          .build(),
    );

    _socket?.onConnect((_) {
      _socket?.emit('join_order_tracking', {'orderId': orderId});
    });

    const locationSettings = LocationSettings(
      accuracy: LocationAccuracy.high,
      distanceFilter: 10, // 10 meters
    );

    try {
      _latestPosition = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.high,
      );
    } catch (_) {}

    _positionSub = Geolocator.getPositionStream(
      locationSettings: locationSettings,
    ).listen((Position pos) {
      _latestPosition = pos;
    });

    // Emit rider_location_ping every 4 seconds over Socket.io
    _pingTimer = Timer.periodic(const Duration(seconds: 4), (_) {
      final pos = _latestPosition;
      final activeId = _activeOrderId;
      if (pos == null || activeId == null) return;
      if (_socket?.connected != true) return;

      _socket?.emit('rider_location_ping', {
        'orderId': activeId,
        'riderId': _riderId,
        'lat': pos.latitude,
        'lng': pos.longitude,
        'heading': pos.heading,
      });
    });
  }

  Future<void> stopTracking() async {
    await BackgroundLocationService.stop();
    _pingTimer?.cancel();
    _pingTimer = null;
    await _positionSub?.cancel();
    _positionSub = null;
    _socket?.dispose();
    _socket = null;
    _latestPosition = null;
    _activeOrderId = null;
    _riderId = null;
  }
}
