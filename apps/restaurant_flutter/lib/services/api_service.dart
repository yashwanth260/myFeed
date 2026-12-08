import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../models/order.dart';
import '../models/menu_item.dart';

class RestaurantApiService {
  static String get baseUrl => AppConfig.apiBaseUrl;
  static const String restaurantId = String.fromEnvironment(
    'RESTAURANT_ID',
    defaultValue: 'res-feedo-central',
  );
  static String? _authToken;

  static void setAuthToken(String? token) {
    _authToken = token;
  }

  Map<String, String> _headers() => {
        'Content-Type': 'application/json',
        if (_authToken != null && _authToken!.isNotEmpty)
          'Authorization': 'Bearer $_authToken',
      };

  Future<List<RestaurantOrder>> fetchActiveOrders() async {
    try {
      final res = await http
          .get(Uri.parse('$baseUrl/orders'), headers: _headers())
          .timeout(const Duration(seconds: 12));
      if (res.statusCode == 200) {
        final decoded = json.decode(res.body);
        final data = decoded['data'] ?? decoded;
        final list = data is List
            ? data
            : ((data['orders'] as List<dynamic>?) ?? <dynamic>[]);
        return list.map((o) => RestaurantOrder.fromJson(o)).toList();
      }
    } catch (_) {
      if (kReleaseMode) rethrow;
    }

    if (kReleaseMode) return <RestaurantOrder>[];

    // Debug-only fallback seed orders
    return [
      RestaurantOrder(
        id: 'ord-101',
        orderNumber: 'CC-8821',
        customerName: 'Priya Sharma',
        customerPhone: '+91 98451 22334',
        status: 'CONFIRMED',
        totalAmountPaise: 49800,
        createdAt: DateTime.now().subtract(const Duration(minutes: 5)),
        items: [
          OrderItem(id: 'i1', name: 'Hyderabadi Dum Biryani', quantity: 2, pricePaise: 24900),
        ],
      ),
    ];
  }

  Future<bool> updateOrderStatus(String orderId, String nextStatus) async {
    try {
      final res = await http
          .patch(
            Uri.parse('$baseUrl/orders/$orderId/status'),
            headers: _headers(),
            body: json.encode({'status': nextStatus}),
          )
          .timeout(const Duration(seconds: 12));
      return res.statusCode >= 200 && res.statusCode < 300;
    } catch (_) {
      return !kReleaseMode;
    }
  }

  Future<List<MenuItem>> fetchMenuCatalog() async {
    try {
      final res = await http
          .get(Uri.parse('$baseUrl/restaurants/$restaurantId'), headers: _headers())
          .timeout(const Duration(seconds: 12));
      if (res.statusCode == 200) {
        final decoded = json.decode(res.body);
        final data = decoded['data'] ?? decoded;
        final list = (data['menuItems'] as List<dynamic>?) ??
            (data['items'] as List<dynamic>?) ??
            <dynamic>[];
        return list.map((i) => MenuItem.fromJson(i)).toList();
      }
    } catch (_) {
      if (kReleaseMode) rethrow;
    }

    if (kReleaseMode) return <MenuItem>[];

    return [
      MenuItem(
        id: 'item-biryani-01',
        name: 'Hyderabadi Dum Biryani',
        category: 'Biryani',
        description: 'Authentic saffron slow-cooked basmati rice with tender spiced chicken.',
        pricePaise: 24900,
        imageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500',
        isVeg: false,
        isAvailable: true,
      ),
    ];
  }
}
