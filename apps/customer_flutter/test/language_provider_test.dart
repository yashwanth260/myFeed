import 'package:flutter_test/flutter_test.dart';
import 'package:feedo_customer/core/localization/language_provider.dart';

void main() {
  group('Language Provider & AppStrings Tests', () {
    test('English strings provide correct translations', () {
      final strings = AppStrings(AppLanguage.english);
      expect(strings.srvRestaurants, 'Restaurants & Food');
      expect(strings.srvGrocery, 'Grocery & Staples');
      expect(strings.navHome, 'Home');
      expect(strings.navOrders, 'Orders');
      expect(strings.isKn, isFalse);
    });

    test('Kannada strings provide correct translations', () {
      final strings = AppStrings(AppLanguage.kannada);
      expect(strings.srvRestaurants, 'ರೆಸ್ಟೋರೆಂಟ್‌ಗಳು & ಊಟ');
      expect(strings.srvGrocery, 'ದಿನಸಿ / ಕಿರಾಣಿ');
      expect(strings.navHome, 'ಮುಖಪುಟ');
      expect(strings.navOrders, 'ಆರ್ಡರ್‌ಗಳು');
      expect(strings.isKn, isTrue);
    });

    test('Category chips in Kannada return non-empty strings', () {
      final strings = AppStrings(AppLanguage.kannada);
      expect(strings.catAll, 'ಎಲ್ಲಾ');
      expect(strings.catBiryani, 'ಬಿರಿಯಾನಿ');
    });
  });
}
