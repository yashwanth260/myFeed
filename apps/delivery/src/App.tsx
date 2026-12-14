import React, { useState, useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { DeliveryProvider, useDelivery } from './context/DeliveryContext';
import { Header } from './components/common/Header';
import { BottomNav, NavTab } from './components/common/BottomNav';
import { Sidebar } from './components/common/Sidebar';
import { SplashScreen } from './components/common/SplashScreen';
import { DashboardView } from './components/dashboard/DashboardView';
import { EarningsView } from './components/earnings/EarningsView';
import { ProfileView } from './components/profile/ProfileView';
import { HelpSupportView } from './components/support/HelpSupportView';
import { BookSlotView } from './components/shifts/BookSlotView';
import { CustomerCareModal } from './components/support/CustomerCareModal';
import { ReferralModal } from './components/referral/ReferralModal';
import { EmergencySOSModal } from './components/emergency/EmergencySOSModal';
import { NotificationsModal } from './components/common/NotificationsModal';
import { OrderOfferModal } from './components/delivery/OrderOfferModal';
import { DeliverySuccessModal } from './components/delivery/DeliverySuccessModal';
import { AuthView } from './components/auth/AuthView';
import { AdminDemoPortal } from './components/admin/AdminDemoPortal';
import { FloatingDemoControlPanel } from './components/dev/FloatingDemoControlPanel';

const AppContent: React.FC = () => {
  const { isAuthenticated, isAdminPortalOpen, setIsAdminPortalOpen } = useAuth();
  const {
    offeredOrder,
    acceptOrderOffer,
    declineOrderOffer,
    showSuccessModal,
    closeSuccessModal,
    lastCompletedEarning,
    lastDeliveryEarning,
    lastTipAmount,
    activeOrder,
    activeOrders,
  } = useDelivery();

  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      if (window.location.hash.includes('access_token=')) return false;
      return sessionStorage.getItem('feedo_delivery_splash_shown') !== '1';
    } catch {
      return true;
    }
  });

  // Immediately skip splash screen when returning from Android Google Sign-In deep link
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    CapApp.getLaunchUrl()
      .then((launch) => {
        if (launch?.url?.includes('access_token=')) {
          try { sessionStorage.setItem('feedo_delivery_splash_shown', '1'); } catch {}
          setShowSplash(false);
        }
      })
      .catch(() => {});
    CapApp.addListener('appUrlOpen', ({ url }) => {
      if (url?.includes('access_token=')) {
        try { sessionStorage.setItem('feedo_delivery_splash_shown', '1'); } catch {}
        setShowSplash(false);
      }
    }).then((h) => {
      handle = h;
    });
    return () => {
      handle?.remove().catch(() => {});
    };
  }, []);
  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    try {
      const hash = window.location.hash.replace(/^#\/?/, '');
      if (hash === 'home' || hash === 'earnings' || hash === 'shifts' || hash === 'profile') {
        return hash;
      }
      if (hash === 'book-slot') return 'shifts';
      if (hash === 'orders') return 'earnings';
      const saved = sessionStorage.getItem('feedo_delivery_active_tab');
      if (saved === 'home' || saved === 'earnings' || saved === 'shifts' || saved === 'profile') {
        return saved;
      }
      if (saved === 'orders') return 'earnings';
    } catch {}
    return 'home';
  });
  const [earningsSection, setEarningsSection] = useState<'earnings' | 'trips'>(() => {
    try {
      const hash = window.location.hash.replace(/^#\/?/, '');
      if (hash === 'orders' || sessionStorage.getItem('feedo_delivery_earnings_section') === 'trips') {
        return 'trips';
      }
    } catch {}
    return 'earnings';
  });
  const [tabHistory, setTabHistory] = useState<NavTab[]>([]);
  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const isHandlingPopStateRef = useRef(false);

  const pushNavHistory = (hash: string) => {
    try {
      if (!isHandlingPopStateRef.current) {
        window.history.pushState({ feedoStep: true }, '', hash);
      }
    } catch {}
  };

  const navigateToTab = (nextTab: NavTab, nextEarningsSection?: 'earnings' | 'trips') => {
    setShowHelpCenter(false);
    if (nextTab === 'earnings' && nextEarningsSection) {
      setEarningsSection(nextEarningsSection);
    } else if (nextTab === 'earnings' && nextTab !== activeTab) {
      setEarningsSection('earnings');
    }
    if (nextTab !== activeTab) {
      setTabHistory((prev) => [...prev, activeTab]);
      setActiveTab(nextTab);
      pushNavHistory(`#/${nextTab}`);
    }
  };

  const openHelpCenter = () => {
    if (!showHelpCenter) {
      setShowHelpCenter(true);
      pushNavHistory('#/help');
    }
  };

  const openBookSlot = () => {
    navigateToTab('shifts');
  };

  const openTripsInEarnings = () => {
    navigateToTab('earnings', 'trips');
  };

  const handleBack = () => {
    if (isAdminPortalOpen) {
      setIsAdminPortalOpen(false);
      return;
    }
    if (showReferralModal) {
      setShowReferralModal(false);
      return;
    }
    if (showCareModal) {
      setShowCareModal(false);
      return;
    }
    if (showNotifications) {
      setShowNotifications(false);
      return;
    }
    if (showSosModal) {
      setShowSosModal(false);
      return;
    }
    if (showHelpCenter) {
      setShowHelpCenter(false);
      return;
    }
    if (tabHistory.length > 0) {
      const previous = tabHistory[tabHistory.length - 1];
      setTabHistory((prev) => prev.slice(0, -1));
      setActiveTab(previous);
      return;
    }
    if (activeTab !== 'home') {
      setActiveTab('home');
    }
  };

  const handleBackRef = useRef(handleBack);
  handleBackRef.current = handleBack;

  useEffect(() => {
    const onPopState = () => {
      isHandlingPopStateRef.current = true;
      handleBackRef.current();
      setTimeout(() => {
        isHandlingPopStateRef.current = false;
      }, 0);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [showSosModal, setShowSosModal] = useState<boolean>(false);
  const [showHelpCenter, setShowHelpCenter] = useState<boolean>(() => {
    try {
      return window.location.hash === '#/help' || sessionStorage.getItem('feedo_delivery_help_center') === '1';
    } catch {
      return false;
    }
  });
  const [showCareModal, setShowCareModal] = useState<boolean>(false);
  const [showReferralModal, setShowReferralModal] = useState<boolean>(false);

  useEffect(() => {
    try {
      if (!isAuthenticated || window.location.hash.includes('access_token=')) {
        return;
      }
      sessionStorage.setItem('feedo_delivery_earnings_section', earningsSection);
      if (showHelpCenter) {
        sessionStorage.setItem('feedo_delivery_help_center', '1');
        if (window.location.hash !== '#/help') {
          window.history.replaceState(null, '', '#/help');
        }
      } else {
        sessionStorage.removeItem('feedo_delivery_help_center');
        sessionStorage.setItem('feedo_delivery_active_tab', activeTab);
        const targetHash = `#/${activeTab}`;
        if (window.location.hash !== targetHash) {
          window.history.replaceState(null, '', targetHash);
        }
      }
    } catch {}
  }, [activeTab, showHelpCenter, earningsSection, isAuthenticated]);

  if (showSplash) {
    return (
      <SplashScreen
        onFinish={() => {
          try {
            sessionStorage.setItem('feedo_delivery_splash_shown', '1');
          } catch {}
          setShowSplash(false);
        }}
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <AuthView
        onSuccessLogin={() => { }}
        onOpenSupport={() => setShowHelpCenter(true)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 md:py-6 flex items-center justify-center p-0 md:p-4 selection:bg-[#FACC15] selection:text-slate-950 font-sans">
      {/* Mobile Device Viewport Shell (Centred on desktop, full-screen on mobile phones) */}
      <div className="w-full max-w-[430px] h-[100dvh] md:h-[880px] bg-[#F8F9FA] md:rounded-[44px] shadow-[0_25px_60px_-15px_rgba(0,0,0,0.6)] overflow-hidden flex flex-col relative border-0 md:border-[10px] md:border-slate-800 text-slate-900">
        
        {/* Mobile Device Status Bar (Notch + Time + 5G + Battery) */}
        <div className="hidden md:flex items-center justify-between px-6 pt-3 pb-1 bg-white select-none text-[11px] font-bold text-slate-800 z-30 shrink-0 border-b border-slate-50">
          <span>9:41</span>
          <div className="w-24 h-4 bg-slate-900 rounded-full flex items-center justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-slate-800 ml-auto mr-1.5" />
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[10px] font-extrabold text-slate-600">5G</span>
            <span className="text-[10px]">100%</span>
          </div>
        </div>

        {/* Top Header: Feedo branding, Care, Support & Profile */}
        <Header
          canGoBack={showHelpCenter || activeTab !== 'home'}
          onBack={handleBack}
          onOpenSupport={openHelpCenter}
          onOpenCare={() => {
            setShowCareModal(true);
            pushNavHistory(window.location.hash || `#/${activeTab}`);
          }}
          onOpenProfile={() => navigateToTab('profile')}
        />

        {/* Main Content View (Scrollable phone viewport) */}
        <main className="flex-1 overflow-y-auto p-3.5 pb-4 overscroll-contain bg-[#F8F9FA]">
          {showHelpCenter ? (
            <div className="space-y-4 max-w-xl mx-auto">
              <button
                onClick={() => setShowHelpCenter(false)}
                className="text-xs font-bold text-amber-600 hover:text-amber-700 hover:underline flex items-center gap-1 cursor-pointer"
              >
                ← Back to Home
              </button>
              <HelpSupportView />
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <DashboardView
                  onNavigateTab={navigateToTab}
                  onOpenTrips={openTripsInEarnings}
                  onOpenHelp={openHelpCenter}
                  onOpenCare={() => {
                    setShowCareModal(true);
                    pushNavHistory(window.location.hash || `#/${activeTab}`);
                  }}
                  onOpenReferralModal={() => {
                    setShowReferralModal(true);
                    pushNavHistory(window.location.hash || `#/${activeTab}`);
                  }}
                  onOpenBookSlot={openBookSlot}
                />
              )}
              {activeTab === 'earnings' && (
                <EarningsView
                  defaultSection={earningsSection}
                  onSectionChange={setEarningsSection}
                />
              )}
              {activeTab === 'shifts' && (
                <BookSlotView onBookedAndGoOnline={() => navigateToTab('home')} />
              )}
              {activeTab === 'profile' && (
                <ProfileView onOpenHelpSupport={openHelpCenter} />
              )}
            </>
          )}
        </main>

        {/* Mobile Bottom Navigation (4 items: Home, Earnings, Orders, Profile) */}
        <BottomNav
          activeTab={showHelpCenter ? 'home' : activeTab}
          setActiveTab={navigateToTab}
          activeOrderCount={activeOrders && activeOrders.length > 0 ? activeOrders.length : (activeOrder ? 1 : 0)}
        />

        {/* Care / Customer Assistance Modal */}
        {showCareModal && (
          <CustomerCareModal
            onClose={() => setShowCareModal(false)}
            onOpenLiveChat={() => {
              setShowCareModal(false);
              setShowHelpCenter(true);
            }}
          />
        )}

        {/* Refer a Friend Modal */}
        {showReferralModal && (
          <ReferralModal onClose={() => setShowReferralModal(false)} />
        )}

        {/* Admin Demo Approval Portal */}
        {isAdminPortalOpen && (
          <AdminDemoPortal onClose={() => setIsAdminPortalOpen(false)} />
        )}

        {/* Order Incoming Offer Modal */}
        {offeredOrder && (
          <OrderOfferModal
            order={offeredOrder}
            onAccept={acceptOrderOffer}
            onDecline={declineOrderOffer}
          />
        )}

        {/* Delivery Success Celebration Modal */}
        {showSuccessModal && (
          <DeliverySuccessModal
            earningAmount={lastCompletedEarning ?? 46.50}
            deliveryEarning={lastDeliveryEarning ?? 26.50}
            tipAmount={lastTipAmount ?? 20.00}
            onClose={closeSuccessModal}
            onViewOrders={() => {
              closeSuccessModal();
              openTripsInEarnings();
            }}
          />
        )}

        {/* Notifications Drawer/Modal */}
        {showNotifications && (
          <NotificationsModal onClose={() => setShowNotifications(false)} />
        )}

        {/* Emergency SOS Modal */}
        {showSosModal && (
          <EmergencySOSModal onClose={() => setShowSosModal(false)} />
        )}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <LanguageProvider>
        <DeliveryProvider>
          <AppContent />
        </DeliveryProvider>
      </LanguageProvider>
    </AuthProvider>
  );
}
