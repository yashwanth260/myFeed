import React, { useEffect, useState } from 'react';
import { FeedoLogo } from '../components/common/FeedoLogo';
import { ArrowRight, Sparkles, ShieldCheck } from 'lucide-react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [animateOut, setAnimateOut] = useState(false);

  useEffect(() => {
    // Smooth auto transition after 2.2s if untouched
    const timer = setTimeout(() => {
      setAnimateOut(true);
      setTimeout(onComplete, 400);
    }, 2200);

    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#070709] flex flex-col justify-between items-center p-6 text-center transition-all duration-500 ${
        animateOut ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Background Luxury Ambient Glows */}
      <div className="absolute top-1/4 -left-20 w-80 h-80 bg-feedo-gold/15 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-amber-500/10 rounded-full blur-[100px] pointer-events-none" />

      {/* Top Tag */}
      <div className="pt-8">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-feedo-gold/10 border border-feedo-gold/30 text-feedo-gold text-xs font-bold tracking-widest uppercase shadow-sm">
          <Sparkles className="w-3.5 h-3.5" />
          Ultra-Fast Premium Delivery
        </span>
      </div>

      {/* Center Logo & Branding */}
      <div className="flex flex-col items-center">
        <div className="relative mb-2">
          {/* Radial ambient glow around official emblem */}
          <div className="absolute -inset-6 bg-gradient-to-r from-feedo-gold/30 via-red-600/20 to-feedo-gold/30 rounded-full blur-2xl animate-pulse" />
          <FeedoLogo size="xl" showTagline={true} />
        </div>

        <div className="mt-8 max-w-xs space-y-2">
          <p className="text-gray-300 text-sm font-medium">
            Fine Dining • 10-Min Feedomart • Fresh Prime Meat
          </p>
          <div className="flex items-center justify-center gap-2 text-xs text-feedo-gold/80 pt-1 font-semibold">
            <ShieldCheck className="w-4 h-4 text-feedo-gold" />
            <span>Guaranteed Fresh & Tamper-Sealed</span>
          </div>
        </div>

        {/* Loading Spinner Dots */}
        <div className="flex items-center gap-2 mt-8">
          <span className="w-2.5 h-2.5 rounded-full bg-feedo-gold animate-bounce [animation-delay:-0.3s]" />
          <span className="w-2.5 h-2.5 rounded-full bg-feedo-gold animate-bounce [animation-delay:-0.15s]" />
          <span className="w-2.5 h-2.5 rounded-full bg-feedo-gold animate-bounce" />
        </div>
      </div>

      {/* Bottom Action Button */}
      <div className="w-full max-w-xs pb-6">
        <button
          onClick={onComplete}
          className="w-full py-4 rounded-2xl bg-gold-gradient text-black font-extrabold text-sm shadow-gold-glow hover:opacity-95 transform active:scale-95 transition-all flex items-center justify-center gap-2"
        >
          <span>Get Started</span>
          <ArrowRight className="w-4 h-4" />
        </button>
        <p className="text-[11px] text-gray-500 mt-3 font-medium">
          Feedo Customer Platform • v1.0.0
        </p>
      </div>
    </div>
  );
};

