import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PromoBanner, MainCategory } from '../../types';
import { PROMO_BANNERS } from '../../data/mockData';
import { ChevronLeft, ChevronRight, Sparkles, Tag } from 'lucide-react';

interface PromoBannerCarouselProps {
  onSelectCategory: (category: MainCategory) => void;
}

export const PromoBannerCarousel: React.FC<PromoBannerCarouselProps> = ({ onSelectCategory }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isTouching, setIsTouching] = useState(false);

  const banners = PROMO_BANNERS.length > 0 ? PROMO_BANNERS : [];
  const bannerCount = banners.length;

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);
  const isSwiping = useRef(false);

  // Navigation handlers with timer reset
  const goToNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % bannerCount);
  }, [bannerCount]);

  const goToPrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + bannerCount) % bannerCount);
  }, [bannerCount]);

  const goToSlide = useCallback((index: number) => {
    setCurrentIndex(index);
  }, []);

  // 3-second automatic scrolling timer with hover and touch pause
  useEffect(() => {
    if (bannerCount <= 1 || isHovered || isTouching) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      goToNext();
    }, 3000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [currentIndex, isHovered, isTouching, bannerCount, goToNext]);

  // Preload next upcoming banner image
  useEffect(() => {
    if (bannerCount > 1) {
      const nextIdx = (currentIndex + 1) % bannerCount;
      const nextImg = banners[nextIdx]?.imageUrl;
      if (nextImg) {
        const img = new Image();
        img.src = nextImg;
      }
    }
  }, [currentIndex, banners, bannerCount]);

  // Touch handlers for mobile swipe navigation
  const handleTouchStart = (e: React.TouchEvent) => {
    setIsTouching(true);
    touchStartX.current = e.touches[0].clientX;
    touchDeltaX.current = 0;
    isSwiping.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current !== null) {
      touchDeltaX.current = touchStartX.current - e.touches[0].clientX;
    }
  };

  const handleTouchEnd = () => {
    setIsTouching(false);
    if (Math.abs(touchDeltaX.current) > 40) {
      isSwiping.current = true;
      if (touchDeltaX.current > 0) {
        goToNext();
      } else {
        goToPrev();
      }
    }
    touchStartX.current = null;
    touchDeltaX.current = 0;
  };

  const handleBannerClick = (category?: MainCategory) => {
    if (isSwiping.current) {
      isSwiping.current = false;
      return;
    }
    if (category) {
      onSelectCategory(category);
    }
  };

  if (bannerCount === 0) {
    return (
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#181820] to-[#0A0A0D] border border-feedo-gold/30 p-8 text-center my-4">
        <Sparkles className="w-8 h-8 text-feedo-gold mx-auto mb-2" />
        <h3 className="text-xl font-bold text-white">Welcome to Feedo</h3>
        <p className="text-xs text-feedo-gold mt-1">Eat Happy, Live Hearty</p>
      </div>
    );
  }

  return (
    <div
      className="relative rounded-3xl overflow-hidden bg-[#101015] border border-feedo-gold/25 shadow-gold-sm group select-none my-3"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Banner Media Carousel Track */}
      <div className="relative h-48 sm:h-60 w-full overflow-hidden">
        <div
          className="flex w-full h-full transition-transform duration-500 ease-in-out"
          style={{ transform: `translateX(-${currentIndex * 100}%)` }}
        >
          {banners.map((banner, idx) => (
            <div
              key={banner.id}
              onClick={() => handleBannerClick(banner.targetCategory)}
              className="w-full h-full flex-shrink-0 relative overflow-hidden cursor-pointer"
            >
              <img
                src={banner.imageUrl}
                alt={banner.title}
                loading={idx === 0 ? 'eager' : 'lazy'}
                className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700"
              />

              {/* Gradient Overlay for luxury readability */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0D] via-[#0A0A0D]/50 to-transparent pointer-events-none" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0D]/90 via-[#0A0A0D]/40 to-transparent pointer-events-none" />

              {/* Content Box */}
              <div className="absolute bottom-4 left-4 right-4 z-10 pointer-events-none">
                {/* Badge */}
                {banner.badge && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-feedo-gold/20 border border-feedo-gold/60 text-feedo-gold text-[10px] font-extrabold uppercase tracking-wider mb-2">
                    <Sparkles className="w-3 h-3" />
                    {banner.badge}
                  </div>
                )}

                <h2 className="text-lg sm:text-2xl font-black text-white leading-tight drop-shadow-md">
                  {banner.title}
                </h2>
                <p className="text-xs sm:text-sm text-gray-300 font-medium mt-1 max-w-md line-clamp-1">
                  {banner.subtitle}
                </p>

                {/* Coupon Code Pill */}
                {banner.couponCode && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-black bg-gold-gradient px-3 py-1 rounded-xl shadow-md">
                    <Tag className="w-3 h-3" />
                    <span>Use code: {banner.couponCode}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Navigation Arrows */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            goToPrev();
          }}
          aria-label="Previous banner"
          className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            goToNext();
          }}
          aria-label="Next banner"
          className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Footer Carousel Indicators */}
      <div className="px-4 py-2 bg-[#0E0E14] flex items-center justify-between border-t border-white/5">
        <span className="text-[11px] font-bold text-feedo-gold/80 tracking-wider">
          FEATURED {currentIndex + 1} / {bannerCount}
        </span>

        {/* Indicator dots */}
        <div className="flex items-center gap-1.5">
          {banners.map((_, idx) => (
            <button
              key={idx}
              onClick={(e) => {
                e.stopPropagation();
                goToSlide(idx);
              }}
              aria-label={`Go to slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === currentIndex
                  ? 'w-6 bg-feedo-gold shadow-gold-sm'
                  : 'w-1.5 bg-white/20 hover:bg-white/40'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
