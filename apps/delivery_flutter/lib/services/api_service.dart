import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../models/trip.dart';

class DeliveryApiService {
  static String get baseUrl => AppConfig.apiBaseUrl;
  static String? _authToken;

  static void setAuthToken(String? token) {
    _authToken = token;
  }

  Map<String, String> _headers() => {
        'Content-Type': 'application/json',
        if (_authToken != null && _authToken!.isNotEmpty)
          'Authorization': 'Bearer $_authToken',
      };

  Future<DeliveryTrip?> fetchActiveTripOffer() async {
    try {
      final res = await http
          .get(Uri.parse('$baseUrl/delivery/offers'), headers: _headers())
          .timeout(const Duration(seconds: 12));
      if (res.statusCode == 200) {
        final decoded = json.decode(res.body);
        final data = decoded['data'] ?? decoded;
        if (data is Map && data['offer'] != null) {
          return DeliveryTrip.fromJson(data['offer']);
        }
        if (data is List && data.isNotEmpty) {
          return DeliveryTrip.fromJson(data.first);
        }
      }
    } catch (_) {
      if (kReleaseMode) rethrow;
    }

    if (kReleaseMode) return null;

    // Debug-only fallback active trip offer
    return DeliveryTrip(
      id: 'trip-902',
      orderId: 'ord-101',
      restaurantName: 'Feedo Central Hub',
      restaurantAddress: '124 Indiranagar, 100ft Road',
      customerName: 'Priya Sharma',
      customerAddress: 'Tower B, 402 Palm Heights, Koramangala',
      customerPhone: '+91 98451 22334',
      payoutPaise: 6500,
      distanceKm: 3.4,
      status: 'OFFERED',
      createdAt: DateTime.now(),
    );
  }

  Future<bool> acceptTrip(String tripId) async {
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl/delivery/offers/$tripId/accept'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 12));
      return res.statusCode >= 200 && res.statusCode < 300;
    } catch (_) {
      return !kReleaseMode;
    }
  }

  Future<bool> updateTripStatus(String tripId, String nextStatus) async {
    try {
      final res = await http
          .post(
            Uri.parse('$baseUrl/delivery/orders/$tripId/step'),
            headers: _headers(),
            body: json.encode({'status': nextStatus, 'step': nextStatus}),
          )
          .timeout(const Duration(seconds: 12));
      return res.statusCode >= 200 && res.statusCode < 300;
    } catch (_) {
      return !kReleaseMode;
    }
  }

  Future<void> sendLocationUpdate(double lat, double lng) async {
    try {
      await http
          .post(
            Uri.parse('$baseUrl/delivery/location'),
            headers: _headers(),
            body: json.encode({'latitude': lat, 'longitude': lng}),
          )
          .timeout(const Duration(seconds: 8));
    } catch (_) {}
  }
}
