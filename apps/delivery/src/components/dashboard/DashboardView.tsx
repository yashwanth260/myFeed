import React, { useState } from 'react';
import { NavTab } from '../common/BottomNav';
import { OnlineStatusCard } from '../home/OnlineStatusCard';
import { ReferFriendCard } from '../home/ReferFriendCard';
import { FiveBannerCarousel, BannerItem } from '../home/FiveBannerCarousel';
import { HomeBrandFooter } from '../home/HomeBrandFooter';
import { InsuranceModal } from '../profile/InsuranceModal';
import { useDelivery } from '../../context/DeliveryContext';
import { useAuth } from '../../context/AuthContext';
import { mockInsuranceDetails } from '../../data/mockProfile';
import { Navigation, ArrowRight } from 'lucide-react';

interface DashboardViewProps {
  onNavigateTab: (tab: NavTab) => void;
  onOpenTrips?: () => void;
  onOpenHelp: () => void;
  onOpenCare: () => void;
  onOpenReferralModal: () => void;
  onOpenBookSlot?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigateTab,
  onOpenTrips,
  onOpenHelp,
  onOpenCare,
  onOpenReferralModal,
  onOpenBookSlot,
}) => {
  const { activeOrder } = useDelivery();
  const { partner } = useAuth();
  const [showCareCoverageModal, setShowCareCoverageModal] = useState(false);

  const handleBannerAction = (banner: BannerItem, source: 'card' | 'cta' = 'cta') => {
    if (banner.id === 'banner-1' || banner.actionDestination === 'care') {
      if (banner.id === 'banner-4') {
        if (source === 'cta') {
          onOpenCare();
        } else {
          setShowCareCoverageModal(true);
        }
        return;
      }
      onOpenCare();
    } else if (banner.id === 'banner-4') {
      if (source === 'cta') {
        onOpenCare();
      } else {
        setShowCareCoverageModal(true);
      }
    } else if (banner.actionDestination === 'help' || banner.id === 'banner-5') {
      onOpenHelp();
    } else if (banner.actionDestination === 'profile') {
      onNavigateTab('profile');
    } else if (onOpenTrips) {
      onOpenTrips();
    } else {
      onNavigateTab('earnings');
    }
  };

  return (
    <div className="space-y-3 pb-28 md:pb-12 max-w-xl mx-auto w-full font-sans">
      {/* On-Duty Active Trip Notification Banner (if a live delivery is active) */}
      {activeOrder && (
        <div
          onClick={() => (onOpenTrips ? onOpenTrips() : onNavigateTab('earnings'))}
          className="rounded-3xl bg-white border-2 border-amber-400 p-3.5 sm:p-4 shadow-sm flex items-center justify-between gap-3 cursor-pointer group hover:shadow-md transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center flex-shrink-0 animate-pulse border border-amber-300/80">
              <Navigation size={18} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                <span className="text-[10px] font-black text-amber-700 uppercase tracking-wider">
                  Active Delivery In Progress
                </span>
              </div>
              <div className="text-xs sm:text-sm font-black text-slate-900 mt-0.5">
                {activeOrder.store.name} ➔ {activeOrder.customer.name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 text-xs font-black text-amber-700 group-hover:translate-x-1 transition-transform">
            <span>View Trip</span>
            <ArrowRight size={14} />
          </div>
        </div>
      )}

      {/* 2 & 3. "Let's serve the food!" & Online / Offline Toggle unified in ONE box */}
      <OnlineStatusCard onRequestGoOnline={onOpenBookSlot} />

      {/* 4. Refer a Friend Section: "Refer the friend" */}
      <ReferFriendCard onOpenReferralModal={onOpenReferralModal} />

      {/* 5. Swipeable Banner Carousel (Exactly 5 banners) */}
      <FiveBannerCarousel onBannerAction={handleBannerAction} />

      {/* Brand Footer: "Eat happy. Live hearty!" */}
      <HomeBrandFooter />

      {showCareCoverageModal && (
        <InsuranceModal
          insurance={partner?.insurance || mockInsuranceDetails}
          onClose={() => setShowCareCoverageModal(false)}
          onViewCarePolicy={() => {
            setShowCareCoverageModal(false);
            onOpenCare();
          }}
        />
      )}
    </div>
  );
};
