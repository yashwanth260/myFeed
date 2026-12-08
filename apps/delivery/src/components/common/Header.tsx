import React from 'react';
import { Headset, HeartHandshake, ArrowLeft } from 'lucide-react';

interface HeaderProps {
  onOpenSupport: () => void;
  onOpenCare: () => void;
  onOpenProfile?: () => void;
  canGoBack?: boolean;
  onBack?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenSupport,
  onOpenCare,
  canGoBack = false,
  onBack,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xl border-b border-slate-100 shadow-[0_2px_12px_rgba(0,0,0,0.03)] px-4 py-2.5 font-sans">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between gap-3">
          {/* Left Side: Feedo Logo + Styled Wordmark */}
          <div className="flex items-center gap-2">
            <img
              src="/brand/feedo-logo.png"
              alt="Feedo Logo"
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain drop-shadow-[0_2px_8px_rgba(250,204,21,0.35)] select-none pointer-events-none"
            />
            <span className="font-black tracking-tight text-xl sm:text-2xl text-[#1A1A1A]">
              Feed<span className="text-[#D4AF37]">o</span>
            </span>
          </div>

          {/* Right Side: Care + Help & Support (Profile removed from header) */}
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenCare}
              type="button"
              className="w-9 h-9 rounded-full bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-950 border border-slate-200/90 hover:border-amber-400 flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95"
              title="Care / Customer Assistance"
              aria-label="Care / Customer Assistance"
            >
              <HeartHandshake size={17} strokeWidth={2.2} />
            </button>

            <button
              onClick={onOpenSupport}
              type="button"
              className="w-9 h-9 rounded-full bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-950 border border-slate-200/90 hover:border-amber-400 flex items-center justify-center transition-all cursor-pointer shadow-xs active:scale-95"
              title="Help & Support"
              aria-label="Help & Support"
            >
              <Headset size={17} strokeWidth={2.2} />
            </button>
          </div>
        </div>

        {/* Back Option Bar just below the logo */}
        {canGoBack && onBack && (
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-amber-50 text-slate-800 hover:text-amber-900 border border-slate-200/80 hover:border-amber-300 text-xs font-bold transition-all cursor-pointer active:scale-95"
              title="Back"
              aria-label="Go Back"
            >
              <ArrowLeft size={15} strokeWidth={2.3} />
              <span>Back</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
