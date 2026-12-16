import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:url_launcher/url_launcher.dart';
import '../widgets/jawg_dark_tracking_map.dart';

class OrderTrackingScreen extends StatefulWidget {
  final String orderId;
  final String orderNumber;
  final String socketBaseUrl;
  final String jwtToken;
  final String restaurantName;
  final LatLng restaurantLocation;
  final LatLng customerLocation;
  final String riderName;
  final String riderPhone;
  final String initialStatus;

  const OrderTrackingScreen({
    super.key,
    required this.orderId,
    required this.orderNumber,
    required this.socketBaseUrl,
    required this.jwtToken,
    required this.restaurantName,
    required this.restaurantLocation,
    required this.customerLocation,
    required this.riderName,
    required this.riderPhone,
    this.initialStatus = 'CONFIRMED',
  });

  @override
  State<OrderTrackingScreen> createState() => _OrderTrackingScreenState();
}

class _OrderTrackingScreenState extends State<OrderTrackingScreen>
    with SingleTickerProviderStateMixin {
  static const List<Map<String, String>> _statusSteps = [
    {'key': 'CONFIRMED', 'label': 'Confirmed'},
    {'key': 'ASSIGNED', 'label': 'Rider Assigned'},
    {'key': 'PICKED_UP', 'label': 'Picked Up'},
    {'key': 'OUT_FOR_DELIVERY', 'label': 'On the Way'},
    {'key': 'DELIVERED', 'label': 'Delivered'},
  ];

  io.Socket? _trackingSocket;
  io.Socket? _ordersSocket;
  final JawgTrackingMapController _mapController = JawgTrackingMapController();

  late AnimationController _markerAnimController;
  LatLng _fromPos = const LatLng(0, 0);
  LatLng _toPos = const LatLng(0, 0);
  LatLng? _currentRiderPos;
  double _fromHeading = 0;
  double _toHeading = 0;
  double _currentHeading = 0;
  bool _followRider = false;
  bool _isSocketConnected = false;

  late String _orderStatus;
  int _etaMinutes = 18;

  @override
  void initState() {
    super.initState();
    _orderStatus = _normalizeStatus(widget.initialStatus);
    _fromPos = widget.restaurantLocation;
    _toPos = widget.restaurantLocation;
    _currentRiderPos = widget.restaurantLocation;

    _markerAnimController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..addListener(() {
        final t = Curves.easeInOut.transform(_markerAnimController.value);
        final lat =
            _fromPos.latitude + (_toPos.latitude - _fromPos.latitude) * t;
        final lng =
            _fromPos.longitude + (_toPos.longitude - _fromPos.longitude) * t;
        final heading = _lerpAngle(_fromHeading, _toHeading, t);
        _currentRiderPos = LatLng(lat, lng);
        _currentHeading = heading;
        unawaited(
          _mapController.updateRiderPosition(
            lat: lat,
            lng: lng,
            bearing: heading,
            followCamera: _followRider,
          ),
        );
      });

    _updateEtaFromPosition(widget.restaurantLocation);
    _connectSockets();
  }

  @override
  void dispose() {
    _markerAnimController.dispose();
    _trackingSocket?.dispose();
    _ordersSocket?.dispose();
    super.dispose();
  }

  String _normalizeStatus(String raw) {
    final s = raw.trim().toUpperCase();
    if (s == 'RESTAURANT_ACCEPTED' ||
        s == 'PREPARING' ||
        s == 'READY_FOR_PICKUP') {
      return 'CONFIRMED';
    }
    if (s == 'RIDER_ASSIGNED' || s == 'ACCEPTED') return 'ASSIGNED';
    if (s == 'EN_ROUTE_TO_CUSTOMER') return 'OUT_FOR_DELIVERY';
    return s;
  }

  double _lerpAngle(double start, double end, double t) {
    final double diff = ((end - start + 540) % 360) - 180;
    return (start + diff * t + 360) % 360;
  }

  void _handleLocationPayload(Map data) {
    final lat = ((data['lat'] ?? data['latitude']) as num?)?.toDouble();
    final lng = ((data['lng'] ?? data['longitude']) as num?)?.toDouble();
    final heading = ((data['heading'] ?? data['bearing']) as num?)?.toDouble() ?? 0;
    if (lat != null && lng != null) {
      _animateRiderTo(LatLng(lat, lng), heading);
    }
  }

  void _animateRiderTo(LatLng nextPos, double nextHeading) {
    _fromPos = _currentRiderPos ?? nextPos;
    _toPos = nextPos;
    _fromHeading = _currentHeading;
    _toHeading = nextHeading;
    _updateEtaFromPosition(nextPos);
    _markerAnimController.forward(from: 0);
  }

  void _updateEtaFromPosition(LatLng riderPos) {
    final distKm = _haversineKm(
      riderPos.latitude,
      riderPos.longitude,
      widget.customerLocation.latitude,
      widget.customerLocation.longitude,
    );
    // Average urban scooter speed ~24 km/h (2.5 min/km) + 2 min buffer
    final eta = math.max(1, (distKm * 2.5 + 2).round());
    if (mounted) {
      setState(() => _etaMinutes = _orderStatus == 'DELIVERED' ? 0 : eta);
    }
  }

  double _haversineKm(double lat1, double lng1, double lat2, double lng2) {
    const r = 6371.0;
    final dLat = (lat2 - lat1) * math.pi / 180.0;
    final dLng = (lng2 - lng1) * math.pi / 180.0;
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(lat1 * math.pi / 180.0) *
            math.cos(lat2 * math.pi / 180.0) *
            math.sin(dLng / 2) *
            math.sin(dLng / 2);
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
  }

  void _connectSockets() {
    final cleanBase = widget.socketBaseUrl.replaceAll(RegExp(r'/$'), '');

    _trackingSocket = io.io(
      '$cleanBase/tracking',
      io.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .setAuth({'token': widget.jwtToken})
          .enableAutoConnect()
          .enableReconnection()
          .build(),
    );

    _trackingSocket?.onConnect((_) {
      if (mounted) {
        setState(() => _isSocketConnected = true);
      }
      _trackingSocket?.emitWithAck(
        'join_order_tracking',
        {'orderId': widget.orderId},
        ack: (data) {
          if (data is Map && data['cachedLocation'] is Map) {
            _handleLocationPayload(data['cachedLocation'] as Map);
          }
          if (data is Map && data['status'] != null && mounted) {
            setState(
              () => _orderStatus = _normalizeStatus(data['status'].toString()),
            );
          }
        },
      );
    });

    _trackingSocket?.onDisconnect((_) {
      if (mounted) {
        setState(() => _isSocketConnected = false);
      }
    });

    _trackingSocket?.on('rider:location_update', (data) {
      if (data is! Map) return;
      _handleLocationPayload(data);
    });

    _trackingSocket?.on('tracking:stopped', (data) {
      if (!mounted) return;
      final status = (data is Map && data['status'] != null)
          ? _normalizeStatus(data['status'].toString())
          : 'DELIVERED';
      setState(() {
        _orderStatus = status;
        if (status == 'DELIVERED') _etaMinutes = 0;
      });
    });

    _ordersSocket = io.io(
      '$cleanBase/orders',
      io.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .setAuth({'token': widget.jwtToken})
          .enableAutoConnect()
          .build(),
    );

    _ordersSocket?.onConnect((_) {
      _ordersSocket?.emit('subscribe:order', {'orderId': widget.orderId});
    });

    _ordersSocket?.on('order:status_updated', (data) {
      if (data is Map && data['newStatus'] != null && mounted) {
        setState(() {
          _orderStatus = _normalizeStatus(data['newStatus'].toString());
        });
      }
    });
  }

  Future<void> _callRider() async {
    final cleaned = widget.riderPhone.replaceAll(RegExp(r'[^0-9+]'), '');
    final uri = Uri(scheme: 'tel', path: cleaned);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    }
  }

  int get _currentStepIndex {
    final idx = _statusSteps.indexWhere((s) => s['key'] == _orderStatus);
    return idx >= 0 ? idx : 0;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('Track Order #${widget.orderNumber}'),
        backgroundColor: const Color(0xFF0A0A0D),
        foregroundColor: Colors.white,
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Icon(
              _isSocketConnected ? Icons.wifi : Icons.wifi_off,
              color: _isSocketConnected ? Colors.greenAccent : Colors.redAccent,
              size: 18,
            ),
          ),
        ],
      ),
      body: Stack(
        children: [
          JawgDarkTrackingMap(
            restaurantLocation: widget.restaurantLocation,
            customerLocation: widget.customerLocation,
            initialRiderLocation: _currentRiderPos ?? widget.restaurantLocation,
            controller: _mapController,
          ),
          Positioned(
            top: 16,
            right: 16,
            child: FloatingActionButton.small(
              heroTag: 'follow_rider_fab',
              backgroundColor: _followRider
                  ? Colors.amber.shade700
                  : const Color(0xFF1A1A22),
              foregroundColor: Colors.white,
              onPressed: () {
                setState(() => _followRider = !_followRider);
                final pos = _currentRiderPos;
                if (_followRider && pos != null) {
                  unawaited(
                    _mapController.updateRiderPosition(
                      lat: pos.latitude,
                      lng: pos.longitude,
                      bearing: _currentHeading,
                      followCamera: true,
                    ),
                  );
                }
              },
              tooltip: _followRider ? 'Following rider' : 'Follow rider',
              child: Icon(_followRider ? Icons.gps_fixed : Icons.gps_not_fixed),
            ),
          ),
          DraggableScrollableSheet(
            initialChildSize: 0.34,
            minChildSize: 0.24,
            maxChildSize: 0.55,
            builder: (context, scrollController) {
              return Container(
                decoration: const BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black26,
                      blurRadius: 16,
                      offset: Offset(0, -4),
                    ),
                  ],
                ),
                child: ListView(
                  controller: scrollController,
                  padding: const EdgeInsets.all(20),
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 4,
                        margin: const EdgeInsets.only(bottom: 16),
                        decoration: BoxDecoration(
                          color: Colors.grey.shade300,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _orderStatus == 'DELIVERED'
                                  ? 'Order Delivered'
                                  : 'Arriving in $_etaMinutes min',
                              style: const TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              _statusSteps[_currentStepIndex]['label'] ?? '',
                              style: TextStyle(
                                fontSize: 13,
                                color: Colors.amber.shade800,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                        IconButton.filled(
                          onPressed: _callRider,
                          icon: const Icon(Icons.call),
                          tooltip: 'Call Rider',
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Row(
                      children: List.generate(_statusSteps.length, (i) {
                        final active = i <= _currentStepIndex;
                        return Expanded(
                          child: Column(
                            children: [
                              Container(
                                height: 5,
                                margin:
                                    const EdgeInsets.symmetric(horizontal: 2),
                                decoration: BoxDecoration(
                                  color: active
                                      ? Colors.amber.shade700
                                      : Colors.grey.shade300,
                                  borderRadius: BorderRadius.circular(3),
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                _statusSteps[i]['label']!,
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 10,
                                  fontWeight: active
                                      ? FontWeight.w700
                                      : FontWeight.normal,
                                  color: active
                                      ? Colors.black87
                                      : Colors.grey.shade500,
                                ),
                              ),
                            ],
                          ),
                        );
                      }),
                    ),
                    const Divider(height: 28),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: CircleAvatar(
                        backgroundColor: Colors.amber.shade100,
                        child: Icon(
                          Icons.delivery_dining,
                          color: Colors.amber.shade900,
                        ),
                      ),
                      title: Text(
                        widget.riderName,
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      subtitle: const Text('Delivery Partner'),
                      trailing: OutlinedButton.icon(
                        onPressed: _callRider,
                        icon: const Icon(Icons.phone, size: 16),
                        label: const Text('Call'),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}
