import 'package:flutter/foundation.dart';

class AppConfig {
  static const String env = String.fromEnvironment(
    'FEEDO_ENV',
    defaultValue: kReleaseMode ? 'production' : 'development',
  );

  static const String _definedApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: '',
  );

  static const String _definedSocketBaseUrl = String.fromEnvironment(
    'SOCKET_BASE_URL',
    defaultValue: '',
  );

  static const String _stagingApiUrl = 'https://api-staging.feedo.in/api/v1';
  static const String _prodApiUrl = 'https://feedo-core-api.onrender.com/api/v1';
  static const String _devApiUrl = 'http://10.0.2.2:4000/api/v1';

  static String get apiBaseUrl {
    final resolved = _definedApiBaseUrl.isNotEmpty
        ? _definedApiBaseUrl
        : (env == 'staging'
            ? _stagingApiUrl
            : (kReleaseMode || env == 'production' ? _prodApiUrl : _devApiUrl));

    if (kReleaseMode) {
      if (!resolved.startsWith('https://') ||
          resolved.contains('localhost') ||
          resolved.contains('127.0.0.1') ||
          resolved.contains('10.0.2.2')) {
        throw StateError(
          'Release builds require an HTTPS non-localhost API_BASE_URL.',
        );
      }
    }
    return resolved;
  }

  static String get socketBaseUrl {
    if (_definedSocketBaseUrl.isNotEmpty) return _definedSocketBaseUrl;
    return apiBaseUrl.replaceFirst(RegExp(r'/api/v1/?$'), '');
  }
}
