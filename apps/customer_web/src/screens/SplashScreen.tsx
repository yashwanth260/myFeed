import React, { useCallback, useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [animateOut, setAnimateOut] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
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
        poster="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        autoPlay
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        onPlaying={() => setVideoReady(true)}
        onEnded={handleFinish}
        onError={handleFinish}
        className={`max-w-full max-h-full w-auto h-auto object-contain transition-opacity duration-200 ${videoReady ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
};

