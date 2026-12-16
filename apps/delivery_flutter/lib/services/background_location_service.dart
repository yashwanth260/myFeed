import 'dart:async';
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter_background_service/flutter_background_service.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

const String _kNotificationChannelId = 'feedo_delivery_location_channel';
const String _kNotificationChannelName = 'Feedo Live Delivery Tracking';
const int _kNotificationId = 8801;

const String _kPrefSocketUrl = 'bg_tracking_socket_url';
const String _kPrefJwtToken = 'bg_tracking_jwt_token';
const String _kPrefOrderId = 'bg_tracking_order_id';
const String _kPrefRiderId = 'bg_tracking_rider_id';

/// Background GPS foreground service for Feedo Delivery Partner.
/// Keeps sending live coordinates every 4 seconds even when the app is
/// minimized, closed, or the device screen is locked.
class BackgroundLocationService {
  BackgroundLocationService._();

  static final FlutterBackgroundService _service = FlutterBackgroundService();
  static bool _initialized = false;

  /// Call once during app startup (in `main()`).
  static Future<void> initialize() async {
    if (_initialized) return;

    final flutterLocalNotificationsPlugin = FlutterLocalNotificationsPlugin();
    const androidChannel = AndroidNotificationChannel(
      _kNotificationChannelId,
      _kNotificationChannelName,
      description: 'Persistent notification while live delivery GPS tracking is active.',
      importance: Importance.low,
    );

    await flutterLocalNotificationsPlugin
        .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>()
        ?.createNotificationChannel(androidChannel);

    await _service.configure(
      androidConfiguration: AndroidConfiguration(
        onStart: backgroundLocationOnStart,
        autoStart: false,
        isForegroundMode: true,
        notificationChannelId: _kNotificationChannelId,
        initialNotificationTitle: 'Feedo Delivery Active',
        initialNotificationContent: 'Sharing live GPS location for your delivery...',
        foregroundServiceNotificationId: _kNotificationId,
        foregroundServiceTypes: [AndroidForegroundType.location],
      ),
      iosConfiguration: IosConfiguration(
        autoStart: false,
        onForeground: backgroundLocationOnStart,
        onBackground: _onIosBackground,
      ),
    );

    _initialized = true;
  }

  /// Requests location permissions following Android 10+ two-step rules:
  /// 1. Foreground location (`whileInUse`).
  /// 2. Background location (`always`) — required for screen-locked / closed tracking.
  static Future<bool> ensureBackgroundLocationPermission({
    BuildContext? context,
  }) async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      return false;
    }

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }

    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      return false;
    }

    // Android 10+ (API 29+) requires requesting "Allow all the time" separately
    // after foreground permission is already granted.
    if (permission == LocationPermission.whileInUse) {
      if (context != null && context.mounted) {
        final shouldOpenSettings = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Allow Background Location'),
            content: const Text(
              'To keep customers updated while your screen is locked or while using navigation apps, '
              'please select "Allow all the time" for location access in the next screen.',
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(ctx).pop(false),
                child: const Text('Not now'),
              ),
              ElevatedButton(
                onPressed: () => Navigator.of(ctx).pop(true),
                child: const Text('Continue'),
              ),
            ],
          ),
        );
        if (shouldOpenSettings == true) {
          await Geolocator.openAppSettings();
        }
      } else {
        // Trigger system upgrade prompt where supported by OS version.
        permission = await Geolocator.requestPermission();
      }
    }

    return permission == LocationPermission.always ||
        permission == LocationPermission.whileInUse;
  }

  /// Starts the foreground background-location service for an active delivery order.
  static Future<bool> start({
    required String socketBaseUrl,
    required String jwtToken,
    required String orderId,
    required String riderId,
    BuildContext? context,
  }) async {
    await initialize();

    final hasPermission = await ensureBackgroundLocationPermission(context: context);
    if (!hasPermission) return false;

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kPrefSocketUrl, socketBaseUrl);
    await prefs.setString(_kPrefJwtToken, jwtToken);
    await prefs.setString(_kPrefOrderId, orderId);
    await prefs.setString(_kPrefRiderId, riderId);

    final isRunning = await _service.isRunning();
    if (!isRunning) {
      await _service.startService();
    }

    _service.invoke('update_tracking_config', {
      'socketBaseUrl': socketBaseUrl,
      'jwtToken': jwtToken,
      'orderId': orderId,
      'riderId': riderId,
    });

    return true;
  }

  /// Stops the foreground service and clears persisted tracking config.
  static Future<void> stop() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kPrefOrderId);
    await prefs.remove(_kPrefJwtToken);
    await prefs.remove(_kPrefSocketUrl);
    await prefs.remove(_kPrefRiderId);

    final isRunning = await _service.isRunning();
    if (isRunning) {
      _service.invoke('stop_service');
    }
  }
}

@pragma('vm:entry-point')
Future<bool> _onIosBackground(ServiceInstance service) async {
  WidgetsFlutterBinding.ensureInitialized();
  DartPluginRegistrant.ensureInitialized();
  return true;
}

@pragma('vm:entry-point')
void backgroundLocationOnStart(ServiceInstance service) async {
  DartPluginRegistrant.ensureInitialized();

  final prefs = await SharedPreferences.getInstance();
  String? socketBaseUrl = prefs.getString(_kPrefSocketUrl);
  String? jwtToken = prefs.getString(_kPrefJwtToken);
  String? orderId = prefs.getString(_kPrefOrderId);
  String? riderId = prefs.getString(_kPrefRiderId);

  io.Socket? socket;
  Timer? pollingTimer;

  void connectSocket() {
    socket?.dispose();
    socket = null;

    if (socketBaseUrl == null ||
        socketBaseUrl!.isEmpty ||
        jwtToken == null ||
        jwtToken!.isEmpty ||
        orderId == null ||
        orderId!.isEmpty) {
      return;
    }

    final cleanBase = socketBaseUrl!.replaceAll(RegExp(r'/$'), '');
    socket = io.io(
      '$cleanBase/tracking',
      io.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .setAuth({'token': jwtToken})
          .enableAutoConnect()
          .enableReconnection()
          .build(),
    );

    socket?.onConnect((_) {
      if (orderId != null && orderId!.isNotEmpty) {
        socket?.emit('join_order_tracking', {'orderId': orderId});
      }
    });
  }

  service.on('update_tracking_config').listen((event) async {
    if (event == null) return;
    socketBaseUrl = event['socketBaseUrl']?.toString();
    jwtToken = event['jwtToken']?.toString();
    orderId = event['orderId']?.toString();
    riderId = event['riderId']?.toString();

    connectSocket();
  });

  service.on('stop_service').listen((_) async {
    pollingTimer?.cancel();
    pollingTimer = null;
    socket?.dispose();
    socket = null;
    await service.stopSelf();
  });

  if (service is AndroidServiceInstance) {
    service.on('setAsForeground').listen((_) {
      service.setAsForegroundService();
    });
    service.on('setAsBackground').listen((_) {
      service.setAsBackgroundService();
    });
  }

  // Initial connection if service was restarted with saved order details.
  connectSocket();

  // Poll GPS every 4 seconds (within the 3-5 second requirement) and emit via Socket.IO.
  pollingTimer = Timer.periodic(const Duration(seconds: 4), (_) async {
    if (orderId == null || orderId!.isEmpty) return;

    try {
      final position = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.high,
        timeLimit: const Duration(seconds: 3),
      );

      final bearing = position.heading.isNaN ? 0.0 : position.heading;
      final timestamp = position.timestamp.toUtc().toIso8601String();

      // Update persistent foreground notification on Android.
      if (service is AndroidServiceInstance) {
        if (await service.isForegroundService()) {
          await service.setForegroundNotificationInfo(
            title: 'Feedo Delivery Active',
            content: 'Live GPS active • Order #${orderId!.length > 6 ? orderId!.substring(0, 6) : orderId}',
          );
        }
      }

      if (socket?.connected == true) {
        socket?.emit('rider_location_ping', {
          'orderId': orderId,
          'riderId': riderId,
          // Fields expected by Feedo NestJS TrackingGateway:
          'lat': position.latitude,
          'lng': position.longitude,
          'heading': bearing,
          // Explicit standardized coordinates payload:
          'latitude': position.latitude,
          'longitude': position.longitude,
          'bearing': bearing,
          'timestamp': timestamp,
        });
      }
    } catch (_) {
      // Transient GPS or timeout failure — retry on next 4s tick.
    }
  });
}
