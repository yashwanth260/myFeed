import React, { useState, useEffect } from 'react';
import { MainProfileView } from './MainProfileView';
import { DetailedMyProfileView } from './DetailedMyProfileView';

interface ProfileViewProps {
  onOpenHelpSupport?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ onOpenHelpSupport }) => {
  const [currentScreen, setCurrentScreen] = useState<'main' | 'detailed'>('main');

  useEffect(() => {
    if (currentScreen !== 'detailed') return;
    const onPopState = () => {
      setCurrentScreen('main');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [currentScreen]);

  const openDetailed = () => {
    try {
      window.history.pushState({ profileSub: 'detailed' }, '', '#/profile/details');
    } catch {}
    setCurrentScreen('detailed');
  };

  return (
    <div className="w-full">
      {currentScreen === 'main' ? (
        <MainProfileView
          onOpenMyProfile={openDetailed}
          onOpenHelpSupport={() => {
            if (onOpenHelpSupport) {
              onOpenHelpSupport();
            }
          }}
        />
      ) : (
        <DetailedMyProfileView onBack={() => setCurrentScreen('main')} />
      )}
    </div>
  );
};
