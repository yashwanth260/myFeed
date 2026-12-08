import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const [fadeOut, setFadeOut] = useState(false);
  const doneRef = useRef(false);

  const finishSplash = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setFadeOut(true);
    setTimeout(onFinish, 350);
  }, [onFinish]);

  useEffect(() => {
    const fallbackTimer = setTimeout(finishSplash, 6500);
    return () => clearTimeout(fallbackTimer);
  }, [finishSplash]);

  return (
    <div
      className={`fixed inset-0 z-50 bg-black flex items-center justify-center overflow-hidden transition-opacity duration-400 ${
        fadeOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        src="/intro.mp4"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={finishSplash}
        onError={finishSplash}
        className="max-w-full max-h-full w-auto h-auto object-contain"
      />
      <button
        type="button"
        onClick={finishSplash}
        className="absolute top-6 right-6 z-10 px-4 py-2 rounded-full bg-black/60 hover:bg-black/80 text-white text-xs font-bold border border-white/20 backdrop-blur-md flex items-center gap-1.5 cursor-pointer"
      >
        <span>Skip</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

