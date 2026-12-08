import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [animateOut, setAnimateOut] = useState(false);
  const completedRef = useRef(false);

  const handleFinish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setAnimateOut(true);
    setTimeout(onComplete, 350);
  }, [onComplete]);

  useEffect(() => {
    // Fallback timeout in case video autoplay is blocked or stalls
    const fallbackTimer = setTimeout(handleFinish, 6500);
    return () => clearTimeout(fallbackTimer);
  }, [handleFinish]);

  return (
    <div
      className={`fixed inset-0 z-50 bg-black flex items-center justify-center overflow-hidden transition-all duration-400 ${
        animateOut ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        src="/intro.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={handleFinish}
        onError={handleFinish}
        className="max-w-full max-h-full w-auto h-auto object-contain"
      />
      <button
        type="button"
        onClick={handleFinish}
        className="absolute top-6 right-6 z-10 px-4 py-2 rounded-full bg-black/60 hover:bg-black/80 text-white text-xs font-bold border border-white/20 backdrop-blur-md flex items-center gap-1.5 cursor-pointer"
      >
        <span>Skip</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

