import React from 'react';

interface FeedoCoinIconProps {
  className?: string;
}

export const FeedoCoinIcon: React.FC<FeedoCoinIconProps> = ({ className = 'w-5 h-5' }) => {
  return (
    <img
      src="/images/feedo-coin.jpg"
      alt="Feedo Coin"
      className={`${className} rounded-full object-cover scale-105 select-none pointer-events-none flex-shrink-0`}
    />
  );
};
