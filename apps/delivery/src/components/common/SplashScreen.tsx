import React, { useCallback, useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const [fadeOut, setFadeOut] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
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
        poster="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        autoPlay
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        onPlaying={() => setVideoReady(true)}
        onEnded={finishSplash}
        onError={finishSplash}
        className={`max-w-full max-h-full w-auto h-auto object-contain transition-opacity duration-200 ${videoReady ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
};

