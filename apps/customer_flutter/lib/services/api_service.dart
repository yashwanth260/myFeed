import '../config/app_config.dart';

class CustomerApiConfig {
  static String get baseUrl => AppConfig.apiBaseUrl;
  static String get socketBaseUrl => AppConfig.socketBaseUrl;
  static String? authToken;

  static void setAuthToken(String? token) {
    authToken = token;
  }

  static Map<String, String> authHeaders() => {
        'Content-Type': 'application/json',
        if (authToken != null && authToken!.isNotEmpty)
          'Authorization': 'Bearer $authToken',
      };
}
