import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { consumeSupabaseGoogleCallback, registerGoogleCallbackListener, hasPendingGoogleCallbackInUrl, GoogleOAuthUser } from './utils/supabaseGoogleAuth';
import { ToastContainer } from './components/common/ToastContainer';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { NotificationsDrawer } from './components/layout/NotificationsDrawer';
import { OfflineModal } from './components/layout/OfflineModal';
import { SignOutConfirmModal } from './components/common/SignOutConfirmModal';
import { PermissionReminderDialog } from './components/common/PermissionReminderDialog';

// Modals
import { IncomingOrderModal } from './screens/main/IncomingOrderModal';
import { OrderDetailModal } from './screens/main/OrderDetailModal';
import { RejectOrderModal } from './screens/main/RejectOrderModal';

// Pre-auth screens
import { SplashScreen } from './screens/preauth/SplashScreen';
import { WelcomeScreen } from './screens/preauth/WelcomeScreen';
import { OnboardingScreen } from './screens/preauth/OnboardingScreen';
import { TermsConditionsScreen } from './screens/preauth/TermsConditionsScreen';
import { PrivacyPolicyScreen } from './screens/preauth/PrivacyPolicyScreen';
import { LegalAcceptanceScreen } from './screens/preauth/LegalAcceptanceScreen';
import { PermissionsScreen } from './screens/preauth/PermissionsScreen';
import { LoginScreen } from './screens/preauth/LoginScreen';
import { OtpScreen } from './screens/preauth/OtpScreen';
import { RegistrationScreen } from './screens/preauth/RegistrationScreen';
import { DocumentUploadScreen } from './screens/preauth/DocumentUploadScreen';
import { VerificationStatusScreen } from './screens/preauth/VerificationStatusScreen';
import { ApprovalScreen } from './screens/preauth/ApprovalScreen';
import { RestaurantSetupScreen } from './screens/preauth/RestaurantSetupScreen';

// Main screens
import { DashboardScreen } from './screens/main/DashboardScreen';
import { OrdersScreen } from './screens/main/OrdersScreen';
import { MenuScreen } from './screens/main/MenuScreen';
import { FinanceScreen } from './screens/main/FinanceScreen';
import { AnalyticsScreen } from './screens/main/AnalyticsScreen';
import { ReviewsScreen } from './screens/main/ReviewsScreen';
import { OffersScreen } from './screens/main/OffersScreen';
import { ProfileScreen } from './screens/main/ProfileScreen';
import { DocumentsScreen } from './screens/main/DocumentsScreen';
import { StaffScreen } from './screens/main/StaffScreen';
import { NotificationsScreen } from './screens/main/NotificationsScreen';
import { InventoryScreen } from './screens/main/InventoryScreen';
import { SupportScreen } from './screens/main/SupportScreen';
import { SettingsScreen } from './screens/main/SettingsScreen';
import { AdminScreen } from './screens/main/AdminScreen';

import {
  VolumeX,
  ArrowLeft,
} from 'lucide-react';

const MainAppContent: React.FC = () => {
  const [showIntroSplash, setShowIntroSplash] = React.useState(() => {
    try {
      if (window.location.hash.includes('access_token=')) return false;
      return sessionStorage.getItem('feedo_restaurant_splash_shown') !== '1';
    } catch {
      return true;
    }
  });
  const [isCompletingGoogleLogin, setIsCompletingGoogleLogin] = React.useState<boolean>(() =>
    hasPendingGoogleCallbackInUrl(),
  );
  const {
    currentScreen,
    setScreen,
    replaceRestaurant,
    goBack,
    isAudioUnlocked,
    unlockAudio,
    showToast,
  } = useApp();

  React.useEffect(() => {
    const handleGoogleUser = (gUser: GoogleOAuthUser | null) => {
      if (!gUser?.email) {
        setIsCompletingGoogleLogin(false);
        return;
      }
      setIsCompletingGoogleLogin(true);
      const gEmail = gUser.email;
      const gName = gUser.name || gEmail.split('@')[0] || '';
      const selectedCategory = (localStorage.getItem('feedo_selected_business_category') || 'FOOD').toUpperCase();
      const nextKey = `${gEmail.trim().toLowerCase()}::${selectedCategory}`;
      const prevKey = (localStorage.getItem('feedo_restaurant_active_account_key') || '').trim().toLowerCase();
      if (prevKey && nextKey && prevKey !== nextKey) {
        [
          'feedo_restaurant_details',
          'feedo_restaurant_documents',
          'feedo_restaurant_current_screen',
          'feedo_restaurant_screen_history',
          'feedo_rest_auth_view',
        ].forEach((k) => {
          try { localStorage.removeItem(k); } catch {}
        });
        window.dispatchEvent(new Event('feedo-restaurant-account-reset'));
      }
      if (nextKey) {
        localStorage.setItem('feedo_restaurant_active_account_key', nextKey);
      }

      localStorage.setItem('feedo_permissions_setup_done', 'true');
      const host = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
      const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
      const isCapacitorLocal = isHttps && (host === 'localhost' || host === '127.0.0.1');
      const apiBase =
        (import.meta as any)?.env?.VITE_API_BASE_URL ||
        (isCapacitorLocal
          ? 'https://52-63-67-62.sslip.io/api/v1'
          : isHttps
            ? `${window.location.origin}/api/v1`
            : `http://${host}:4000/api/v1`);

      fetch(`${apiBase}/auth/google-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: gUser.accessToken,
          email: gEmail,
          fullName: gName,
          role: 'RESTAURANT_OWNER',
          businessCategory: selectedCategory,
        }),
      })
        .then(async (r) => {
          const json = await r.json();
          if (!r.ok) throw new Error(json?.message || 'Google sign-in verification failed.');
          return json;
        })
        .then((json) => {
          const data = json?.data ?? json;
          if (data?.accessToken) {
            localStorage.setItem('feedo_restaurant_token', data.accessToken);
            if (data.refreshToken) localStorage.setItem('feedo_restaurant_refresh_token', data.refreshToken);
            window.dispatchEvent(new Event('feedo-restaurant-auth-changed'));
          }
          if (data?.restaurant) {
            sessionStorage.removeItem('feedo_new_registration');
            const restPayload = {
              id: data.restaurant.id,
              restaurantName: data.restaurant.name,
              ownerName: data.restaurant.ownerName || '',
              ownerEmail: data.restaurant.ownerEmail || gEmail,
              ownerPhone: data.restaurant.ownerPhone || '',
              businessCategory: data.restaurant.businessCategory || selectedCategory,
              regStatus: data.restaurant.isApproved ? 'APPROVED' : 'UNDER_REVIEW',
            } as const;
            replaceRestaurant(restPayload);
            try {
              const map = JSON.parse(localStorage.getItem('feedo_restaurant_registered_emails') || '{}');
              map[nextKey] = { ...restPayload };
              localStorage.setItem('feedo_restaurant_registered_emails', JSON.stringify(map));
            } catch {}
            setScreen(data.restaurant.isApproved ? 'dashboard' : 'verification_status');
            setIsCompletingGoogleLogin(false);
            return;
          }
          try {
            const map = JSON.parse(localStorage.getItem('feedo_restaurant_registered_emails') || '{}');
            if (map[nextKey] && map[nextKey].restaurantName && map[nextKey].ownerPhone) {
              sessionStorage.removeItem('feedo_new_registration');
              replaceRestaurant({ ...map[nextKey], ownerEmail: gEmail, businessCategory: selectedCategory as any });
              setScreen(map[nextKey].regStatus === 'APPROVED' ? 'dashboard' : 'verification_status');
              setIsCompletingGoogleLogin(false);
              return;
            }
          } catch {}
          replaceRestaurant({
            ownerName: '',
            ownerEmail: gEmail,
            ownerPhone: '',
            businessCategory: selectedCategory as any,
          });
          localStorage.setItem('feedo_rest_auth_view', 'register');
          sessionStorage.setItem('feedo_new_registration', 'true');
          setScreen('register');
          setIsCompletingGoogleLogin(false);
        })
        .catch((err: any) => {
          showToast(err?.message || 'Google Sign-In failed. Please try again.', 'error');
          setIsCompletingGoogleLogin(false);
        });
    };

    consumeSupabaseGoogleCallback().then(handleGoogleUser);
    return registerGoogleCallbackListener((user) => {
      setIsCompletingGoogleLogin(true);
      handleGoogleUser(user);
    });
  }, [setScreen, replaceRestaurant, showToast]);

  const isPreAuth = [
    'splash',
    'welcome',
    'terms',
    'privacy',
    'acceptance',
    'permissions',
    'onboarding',
    'login',
    'otp',
    'register',
    'documents',
    'verification_status',
    'approval',
    'setup',
  ].includes(currentScreen);

  const renderCurrentScreen = () => {
    switch (currentScreen) {
      // Pre-Auth
      case 'splash':
        return <SplashScreen />;
      case 'welcome':
        return <WelcomeScreen />;
      case 'terms':
      case 'privacy':
      case 'acceptance':
        return <TermsConditionsScreen />;
      case 'permissions':
        return <PermissionsScreen />;
      case 'onboarding':
        return <OnboardingScreen />;
      case 'login':
        return <LoginScreen />;
      case 'otp':
        return <OtpScreen />;
      case 'register':
        return <RegistrationScreen />;
      case 'documents':
        return <DocumentUploadScreen />;
      case 'verification_status':
        return <VerificationStatusScreen />;
      case 'approval':
        return <ApprovalScreen />;
      case 'setup':
        return <RestaurantSetupScreen />;

      // Main Section
      case 'dashboard':
        return <DashboardScreen />;
      case 'orders':
        return <OrdersScreen />;
      case 'menu':
        return <MenuScreen />;
      case 'analytics':
        return <AnalyticsScreen />;
      case 'offers':
        return <OffersScreen />;
      case 'settings':
        return <SettingsScreen />;

      // Business Tools
      case 'inventory':
        return <InventoryScreen />;
      case 'earnings':
        return <FinanceScreen />;
      case 'reviews':
        return <ReviewsScreen />;
      case 'profile':
        return <ProfileScreen />;
      case 'documents_compliance':
        return <DocumentsScreen />;
      case 'staff':
        return <StaffScreen />;
      case 'notifications_center':
        return <NotificationsScreen />;
      case 'support':
        return <SupportScreen />;
      case 'admin':
        return <AdminScreen />;

      default:
        return <DashboardScreen />;
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFBF0] text-[#1A1A1A] font-sans selection:bg-[#F5D77A] selection:text-[#1A1A1A] overflow-x-clip flex flex-col">
      {isCompletingGoogleLogin && (
        <div className="fixed inset-0 z-[9999] bg-[#0A0A0D]/95 flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="w-10 h-10 border-4 border-[#D4AF37] border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-base font-extrabold text-[#D4AF37]">Completing Google Sign-In...</p>
          <p className="text-xs text-gray-300 mt-1">Verifying your restaurant account and loading your profile.</p>
        </div>
      )}
      {showIntroSplash && (
        <SplashScreen
          onComplete={() => {
            try {
              sessionStorage.setItem('feedo_restaurant_splash_shown', '1');
            } catch {}
            setShowIntroSplash(false);
          }}
        />
      )}
      {/* Modals & Slide-overs */}
      <ToastContainer />
      <IncomingOrderModal />
      <OrderDetailModal />
      <RejectOrderModal />
      <NotificationsDrawer />
      <OfflineModal />
      <SignOutConfirmModal />
      <Sidebar />

      {/* Main Responsive Layout */}
      {isPreAuth ? (
        <div className="flex-1 overflow-y-auto bg-[#FFFBF0]">
          {!['splash', 'welcome', 'login', 'otp', 'register', 'documents', 'verification_status', 'privacy', 'onboarding'].includes(currentScreen) && (
            <div className="max-w-3xl mx-auto px-4 pt-4">
              <button
                type="button"
                onClick={() => goBack(currentScreen === 'login' ? 'welcome' : 'login')}
                aria-label="Go Back"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F8F5EC] border border-[#EAE4D3] text-xs font-bold text-[#1A1A1A] shadow-2xs transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#B8860B]" />
                <span>Back</span>
              </button>
            </div>
          )}
          {renderCurrentScreen()}
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 relative">
          {/* Main Area: Top Navbar + Scrollable Content + Mobile Bottom Nav */}
          <div className="flex-1 flex flex-col min-w-0 min-h-screen">
            <Navbar />
            <main className="flex-1 min-w-0 overflow-y-auto bg-[#FFFBF0]">
              <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 md:pb-8">
                {currentScreen !== 'dashboard' &&
                  !['finance', 'notifications_center', 'support', 'reviews', 'staff'].includes(currentScreen) && (
                    <div className="mb-4">
                      <button
                        type="button"
                        onClick={() => goBack('dashboard')}
                        aria-label="Go Back"
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F8F5EC] border border-[#EAE4D3] text-xs font-bold text-[#1A1A1A] shadow-2xs transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4 text-[#B8860B]" />
                        <span>Back</span>
                      </button>
                    </div>
                  )}
                {renderCurrentScreen()}
              </div>
            </main>
            <MobileBottomNav />
          </div>
        </div>
      )}
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <MainAppContent />
    </AppProvider>
  );
}

export default App;
