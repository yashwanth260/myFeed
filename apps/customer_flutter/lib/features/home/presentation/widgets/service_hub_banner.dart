import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/theme/feedo_colors.dart';
import '../../../../core/localization/language_provider.dart';
import '../home_provider.dart';

class ServiceHubBanner extends ConsumerWidget {
  const ServiceHubBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final selectedCategory = ref.watch(selectedCategoryProvider);
    final strings = ref.watch(appStringsProvider);

    final List<Map<String, dynamic>> services = [
      {
        'id': 'restaurants',
        'title': strings.srvRestaurants,
        'subtitle': strings.srvRestaurantsSub,
        'icon': Icons.restaurant_rounded,
        'gradient': const [Color(0xFFF5D77A), Color(0xFFD4AF37)],
        'iconColor': const Color(0xFF4A3400),
        'filter': 'Restaurants',
        'isParcel': false,
      },
      {
        'id': 'grocery',
        'title': strings.srvGrocery,
        'subtitle': strings.srvGrocerySub,
        'icon': Icons.shopping_basket_rounded,
        'gradient': const [Color(0xFFA7F3D0), Color(0xFF10B981)],
        'iconColor': const Color(0xFF064E3B),
        'filter': 'Grocery',
        'isParcel': false,
      },
      {
        'id': 'fruits_veggies',
        'title': strings.srvFruitsVeggies,
        'subtitle': strings.srvFruitsVeggiesSub,
        'icon': Icons.eco_rounded,
        'gradient': const [Color(0xFFD9F99D), Color(0xFF84CC16)],
        'iconColor': const Color(0xFF365314),
        'filter': 'Healthy',
        'isParcel': false,
      },
      {
        'id': 'meat_chicken',
        'title': strings.srvMeatChicken,
        'subtitle': strings.srvMeatChickenSub,
        'icon': Icons.set_meal_rounded,
        'gradient': const [Color(0xFFFECDD3), Color(0xFFF43F5E)],
        'iconColor': const Color(0xFF881337),
        'filter': 'Fresh Meat',
        'isParcel': false,
      },
      {
        'id': 'dairy_milk',
        'title': strings.srvDairyMilk,
        'subtitle': strings.srvDairyMilkSub,
        'icon': Icons.water_drop_rounded,
        'gradient': const [Color(0xFFBAE6FD), Color(0xFF0284C7)],
        'iconColor': const Color(0xFF0C4A6E),
        'filter': 'Dairy',
        'isParcel': false,
      },
      {
        'id': 'bakery_sweets',
        'title': strings.srvBakerySweets,
        'subtitle': strings.srvBakerySweetsSub,
        'icon': Icons.cake_rounded,
        'gradient': const [Color(0xFFFBCFE8), Color(0xFFEC4899)],
        'iconColor': const Color(0xFF701A75),
        'filter': 'Desserts',
        'isParcel': false,
      },
      {
        'id': 'flowers',
        'title': strings.srvFlowers,
        'subtitle': strings.srvFlowersSub,
        'icon': Icons.local_florist_rounded,
        'gradient': const [Color(0xFFE9D5FF), Color(0xFF8B5CF6)],
        'iconColor': const Color(0xFF4C1D95),
        'filter': 'Flowers',
        'isParcel': false,
      },
      {
        'id': 'parcel',
        'title': strings.srvParcel,
        'subtitle': strings.srvParcelSub,
        'icon': Icons.local_shipping_rounded,
        'gradient': const [Color(0xFFFDE68A), Color(0xFFB8860B)],
        'iconColor': const Color(0xFF451A03),
        'filter': null,
        'isParcel': true,
      },
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Section Header Row
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 10),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      strings.servicesTitle,
                      style: TextStyle(
                        fontFamily: 'Poppins',
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.3,
                        color: isDark ? FeedoColors.textPrimaryDark : FeedoColors.textPrimaryLight,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      strings.servicesSubtitle,
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 11,
                        color: isDark ? FeedoColors.textMutedDark : FeedoColors.textMutedLight,
                      ),
                    ),
                  ],
                ),
              ),
              if (selectedCategory != null)
                GestureDetector(
                  onTap: () => ref.read(selectedCategoryProvider.notifier).state = null,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: FeedoColors.lightGold.withOpacity(0.25),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: FeedoColors.primaryGold, width: 1),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          strings.showAll,
                          style: const TextStyle(
                            fontFamily: 'Inter',
                            color: FeedoColors.deepGold,
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(width: 4),
                        const Icon(Icons.close_rounded, size: 13, color: FeedoColors.deepGold),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),

        // Decent & Unique 2-Column Responsive Service Tiles Grid
        LayoutBuilder(
          builder: (context, constraints) {
            final isWide = constraints.maxWidth >= 720;
            final crossAxisCount = isWide ? 4 : 2;
            final childAspectRatio = isWide ? 2.5 : 2.05;

            return Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: GridView.builder(
                padding: EdgeInsets.zero,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: services.length,
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: crossAxisCount,
                  crossAxisSpacing: 10,
                  mainAxisSpacing: 10,
                  childAspectRatio: childAspectRatio,
                ),
                itemBuilder: (context, index) {
                  final item = services[index];
                  final isParcel = item['isParcel'] == true;
                  final isSelected = !isParcel && selectedCategory == item['filter'];
                  final List<Color> gradient = item['gradient'] as List<Color>;
                  final Color iconColor = item['iconColor'] as Color;

                  return GestureDetector(
                    onTap: () {
                      if (isParcel) {
                        context.push('/parcel');
                      } else {
                        final filter = item['filter'] as String;
                        ref.read(selectedCategoryProvider.notifier).state = isSelected ? null : filter;
                      }
                    },
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                      decoration: BoxDecoration(
                        color: isSelected
                            ? FeedoColors.lightGold.withOpacity(isDark ? 0.25 : 0.3)
                            : (isDark ? FeedoColors.cardDark : Colors.white),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color: isSelected
                              ? FeedoColors.primaryGold
                              : (isDark
                                  ? FeedoColors.borderDark
                                  : const Color(0xFFF0EBE0)),
                          width: isSelected ? 1.8 : 1.0,
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: isSelected
                                ? FeedoColors.primaryGold.withOpacity(0.25)
                                : Colors.black.withOpacity(isDark ? 0.2 : 0.03),
                            blurRadius: isSelected ? 8 : 4,
                            offset: const Offset(0, 2),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          // Vector Badge with Soft Radiant Gradient
                          Container(
                            width: 38,
                            height: 38,
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                colors: gradient,
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                              ),
                              borderRadius: BorderRadius.circular(12),
                              boxShadow: [
                                BoxShadow(
                                  color: gradient.last.withOpacity(0.3),
                                  blurRadius: 6,
                                  offset: const Offset(0, 2),
                                ),
                              ],
                            ),
                            child: Center(
                              child: Icon(
                                item['icon'] as IconData,
                                size: 20,
                                color: iconColor,
                              ),
                            ),
                          ),
                          const SizedBox(width: 9),

                          // Title and Subtitle in Selected Language
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Text(
                                  item['title'] as String,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontFamily: 'Poppins',
                                    fontSize: 12,
                                    fontWeight: isSelected ? FontWeight.w800 : FontWeight.w700,
                                    letterSpacing: -0.2,
                                    color: isSelected
                                        ? FeedoColors.deepGold
                                        : (isDark
                                            ? FeedoColors.textPrimaryDark
                                            : FeedoColors.textPrimaryLight),
                                  ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  item['subtitle'] as String,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontFamily: 'Inter',
                                    fontSize: 10,
                                    fontWeight: FontWeight.w500,
                                    color: isDark
                                        ? FeedoColors.textSecondaryDark
                                        : FeedoColors.textSecondaryLight,
                                  ),
                                ),
                              ],
                            ),
                          ),

                          // Active/Navigate Indicator
                          Icon(
                            isSelected ? Icons.check_circle_rounded : Icons.chevron_right_rounded,
                            size: 16,
                            color: isSelected
                                ? FeedoColors.deepGold
                                : (isDark ? Colors.white30 : Colors.black26),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            );
          },
        ),
      ],
    );
  }
}
