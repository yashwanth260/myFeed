import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';
import 'config/app_config.dart';
import 'config/map_config.dart';
import 'screens/order_tracking_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const FeedoCustomerApp());
}

class FeedoCustomerApp extends StatelessWidget {
  const FeedoCustomerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Feedo Customer',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark(useMaterial3: true).copyWith(
        colorScheme: ColorScheme.fromSeed(
          seedColor: Colors.amber,
          brightness: Brightness.dark,
        ),
      ),
      home: OrderTrackingScreen(
        orderId: const String.fromEnvironment('ORDER_ID', defaultValue: 'demo-order'),
        orderNumber: const String.fromEnvironment('ORDER_NUMBER', defaultValue: '1001'),
        socketBaseUrl: AppConfig.socketBaseUrl,
        jwtToken: const String.fromEnvironment('CUSTOMER_JWT', defaultValue: ''),
        restaurantName: 'Feedo Partner Kitchen',
        restaurantLocation: FeedoMapConfig.defaultCenter,
        customerLocation: LatLng(
          FeedoMapConfig.defaultCenter.latitude + 0.015,
          FeedoMapConfig.defaultCenter.longitude + 0.012,
        ),
        riderName: 'Live Delivery Partner',
        riderPhone: '',
      ),
    );
  }
}
