import 'package:flutter_test/flutter_test.dart';
import 'package:customer_flutter/core/localization/language_provider.dart';

void main() {
  group('Language Provider & AppStrings Tests', () {
    test('English strings provide correct translations', () {
      final strings = AppStrings.of(AppLanguage.english);
      expect(strings.appName, 'FEEDO');
      expect(strings.srvRestaurants, 'Restaurants & Food');
      expect(strings.srvGrocery, 'Grocery & Mart');
      expect(strings.navHome, 'Home');
      expect(strings.navOrders, 'Orders');
    });

    test('Kannada strings provide correct translations', () {
      final strings = AppStrings.of(AppLanguage.kannada);
      expect(strings.appName, 'ಫೀಡೋ');
      expect(strings.srvRestaurants, 'ಹೋಟೆಲ್ & ಆಹಾರ');
      expect(strings.srvGrocery, 'ಕಿರಾಣಿ ಸಾಮಾನುಗಳು');
      expect(strings.navHome, 'ಮುಖಪುಟ');
      expect(strings.navOrders, 'ಆರ್ಡರ್‌ಗಳು');
    });

    test('Category chips in Kannada return non-empty strings', () {
      final strings = AppStrings.of(AppLanguage.kannada);
      expect(strings.chipAllHotels, contains('ಎಲ್ಲಾ'));
      expect(strings.chipPopular, contains('ಜನಪ್ರಿಯ'));
    });
  });
}

