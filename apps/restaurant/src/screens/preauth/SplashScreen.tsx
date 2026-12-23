import React, { useEffect, useCallback, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { authService } from '../../services/authService';

export const SplashScreen: React.FC<{ onComplete?: () => void }> = ({ onComplete }) => {
  const { setScreen, restaurant } = useApp();
  const [videoReady, setVideoReady] = useState(false);
  const finishedRef = useRef(false);

  const determineNextScreen = useCallback(async () => {
    const hasLocalToken =
      typeof window !== 'undefined' && !!window.localStorage.getItem('feedo_restaurant_token');
    const userRes = hasLocalToken ? await authService.getCurrentUser() : { success: false, data: null };
    const isAuthenticated =
      hasLocalToken && ((userRes.success && !!userRes.data) || !!restaurant.restaurantName);

    if (isAuthenticated) {
      const regStatus = restaurant.regStatus || 'DRAFT';
      if (regStatus === 'APPROVED' || regStatus === 'ACTIVE') {
        setScreen('dashboard');
        return;
      } else if (regStatus === 'UNDER_REVIEW' || regStatus === 'REJECTED') {
        setScreen('verification_status');
        return;
      } else if (restaurant.restaurantName) {
        setScreen('dashboard');
        return;
      }
    }

    setScreen('register');
  }, [setScreen, restaurant.regStatus, restaurant.restaurantName]);

  const finishSplash = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (onComplete) {
      onComplete();
      return;
    }
    determineNextScreen();
  }, [determineNextScreen, onComplete]);

  useEffect(() => {
    const timer = setTimeout(() => {
      finishSplash();
    }, 6500);

    return () => clearTimeout(timer);
  }, [finishSplash]);

  return (
    <div className="fixed inset-0 z-50 bg-black flex items-center justify-center overflow-hidden select-none">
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

export default SplashScreen;
