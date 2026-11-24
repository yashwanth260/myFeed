import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/feedo_colors.dart';
import '../../../core/localization/language_provider.dart';
import '../../../core/theme/theme_provider.dart';
import '../../../../shared/widgets/feedo_button.dart';
import '../../../../shared/widgets/feedo_logo.dart';

class LanguageSelectionScreen extends ConsumerStatefulWidget {
  const LanguageSelectionScreen({super.key});

  @override
  ConsumerState<LanguageSelectionScreen> createState() => _LanguageSelectionScreenState();
}

class _LanguageSelectionScreenState extends ConsumerState<LanguageSelectionScreen> {
  late AppLanguage _selectedLang;

  @override
  void initState() {
    super.initState();
    _selectedLang = ref.read(languageProvider);
  }

  void _onContinue() {
    ref.read(languageProvider.notifier).setLanguage(_selectedLang);
    final storage = ref.read(localStorageServiceProvider);
    if (storage.isLoggedIn) {
      context.go('/home');
    } else {
      context.go('/onboarding');
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      backgroundColor: isDark ? FeedoColors.bgDark : const Color(0xFFFFFDF8),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 24.0, vertical: 20),
          child: Column(
            children: [
              const Spacer(flex: 1),

              // Gold Emblem Logo
              const FeedoLogo(size: 84, showShadow: true),
              const SizedBox(height: 24),

              // Title
              Text(
                _selectedLang == AppLanguage.kannada
                    ? 'ನಿಮ್ಮ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ'
                    : 'Choose Your Language',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontFamily: 'Poppins',
                  fontSize: 24,
                  fontWeight: FontWeight.w800,
                  color: isDark ? FeedoColors.textPrimaryDark : FeedoColors.textPrimaryLight,
                ),
              ),
              const SizedBox(height: 8),

              // Subtitle
              Text(
                _selectedLang == AppLanguage.kannada
                    ? 'ಫೀಡೋವನ್ನು ನಿಮ್ಮ ಮೆಚ್ಚಿನ ಭಾಷೆಯಲ್ಲಿ ಅನುಭವಿಸಿ'
                    : 'Select your preferred language to experience Feedo',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontFamily: 'Inter',
                  fontSize: 14,
                  color: isDark ? FeedoColors.textSecondaryDark : FeedoColors.textSecondaryLight,
                ),
              ),

              const Spacer(flex: 2),

              // 1. English Option Card
              _buildLanguageCard(
                language: AppLanguage.english,
                title: 'English',
                tag: 'Default',
                description: 'Browse all restaurants, dishes & services in English',
                symbol: 'A',
                isDark: isDark,
              ),

              const SizedBox(height: 16),

              // 2. Kannada Option Card
              _buildLanguageCard(
                language: AppLanguage.kannada,
                title: 'ಕನ್ನಡ (Kannada)',
                tag: 'ಕರ್ನಾಟಕ',
                description: 'ಎಲ್ಲಾ ಆಹಾರ, ಆರ್ಡರ್‌ಗಳು ಮತ್ತು ಸೇವೆಗಳು ಕನ್ನಡದಲ್ಲಿ',
                symbol: 'ಅ',
                isDark: isDark,
              ),

              const Spacer(flex: 3),

              // Continue Button
              FeedoButton(
                text: _selectedLang == AppLanguage.kannada ? 'ಮುಂದುವರಿಯಿರಿ' : 'Continue',
                onPressed: _onContinue,
                icon: const Icon(Icons.arrow_forward_rounded, color: Colors.white, size: 20),
              ),

              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildLanguageCard({
    required AppLanguage language,
    required String title,
    required String tag,
    required String description,
    required String symbol,
    required bool isDark,
  }) {
    final isSelected = _selectedLang == language;

    return GestureDetector(
      onTap: () {
        setState(() {
          _selectedLang = language;
        });
      },
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: isSelected
              ? FeedoColors.lightGold.withOpacity(isDark ? 0.2 : 0.25)
              : (isDark ? FeedoColors.cardDark : Colors.white),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: isSelected
                ? FeedoColors.primaryGold
                : (isDark ? FeedoColors.borderDark : const Color(0xFFE5E7EB)),
            width: isSelected ? 2.0 : 1.0,
          ),
          boxShadow: [
            BoxShadow(
              color: isSelected
                  ? FeedoColors.primaryGold.withOpacity(0.2)
                  : Colors.black.withOpacity(0.04),
              blurRadius: isSelected ? 12 : 6,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Row(
          children: [
            // Lettermark Symbol Box
            Container(
              width: 50,
              height: 50,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: isSelected ? FeedoColors.goldGradient : null,
                color: isSelected ? null : (isDark ? const Color(0xFF2A2416) : const Color(0xFFF3F4F6)),
                border: Border.all(
                  color: isSelected ? FeedoColors.deepGold : Colors.transparent,
                  width: 1.5,
                ),
              ),
              child: Center(
                child: Text(
                  symbol,
                  style: TextStyle(
                    fontFamily: 'Poppins',
                    fontSize: 22,
                    fontWeight: FontWeight.w900,
                    color: isSelected
                        ? const Color(0xFF1F1A0E)
                        : (isDark ? FeedoColors.textPrimaryDark : FeedoColors.textPrimaryLight),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 16),

            // Text Info
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        title,
                        style: TextStyle(
                          fontFamily: 'Poppins',
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: isDark ? FeedoColors.textPrimaryDark : FeedoColors.textPrimaryLight,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                        decoration: BoxDecoration(
                          color: isSelected
                              ? FeedoColors.deepGold.withOpacity(0.2)
                              : (isDark ? Colors.white10 : Colors.black.withOpacity(0.05)),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(
                          tag,
                          style: TextStyle(
                            fontFamily: 'Inter',
                            fontSize: 10,
                            fontWeight: FontWeight.w800,
                            color: isSelected ? FeedoColors.deepGold : Colors.grey,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    description,
                    style: TextStyle(
                      fontFamily: 'Inter',
                      fontSize: 12,
                      color: isDark ? FeedoColors.textSecondaryDark : FeedoColors.textSecondaryLight,
                    ),
                  ),
                ],
              ),
            ),

            // Selection Radio / Checkmark
            Container(
              width: 24,
              height: 24,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(
                  color: isSelected ? FeedoColors.deepGold : Colors.grey.shade400,
                  width: 2,
                ),
                color: isSelected ? FeedoColors.primaryGold : Colors.transparent,
              ),
              child: isSelected
                  ? const Icon(Icons.check, size: 16, color: Color(0xFF1F1A0E))
                  : null,
            ),
          ],
        ),
      ),
    );
  }
}
