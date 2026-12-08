import React, { useEffect, useCallback, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { authService } from '../../services/authService';
import { ArrowRight } from 'lucide-react';

export const SplashScreen: React.FC<{ onComplete?: () => void }> = ({ onComplete }) => {
  const { setScreen, restaurant } = useApp();
  const finishedRef = useRef(false);

  const determineNextScreen = useCallback(async () => {
    const userRes = await authService.getCurrentUser();
    const isAuthenticated = userRes.success && !!userRes.data;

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

    const permissionsDone = localStorage.getItem('feedo_permissions_setup_done') === 'true';
    if (permissionsDone) {
      setScreen('login');
      return;
    }

    setScreen('welcome');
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

export default SplashScreen;
