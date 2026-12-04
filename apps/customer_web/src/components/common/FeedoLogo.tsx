import React from 'react';

interface FeedoLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showTagline?: boolean;
  iconOnly?: boolean;
  className?: string;
  onClick?: () => void;
}

export const FeedoLogo: React.FC<FeedoLogoProps> = ({
  size = 'md',
  showTagline = false,
  iconOnly = false,
  className = '',
  onClick
}) => {
  const iconSizes = {
    sm: 'w-7 h-7 sm:w-8 sm:h-8',
    md: 'w-10 h-10 sm:w-11 sm:h-11',
    lg: 'w-16 h-16 sm:w-20 sm:h-20',
    xl: 'w-24 h-24 sm:w-32 sm:h-32',
  };

  const textSizes = {
    sm: 'text-base sm:text-lg',
    md: 'text-xl sm:text-2xl',
    lg: 'text-2xl sm:text-3xl',
    xl: 'text-3xl sm:text-4xl',
  };

  return (
    <div
      onClick={onClick}
      className={`inline-flex items-center gap-2.5 select-none ${onClick ? 'cursor-pointer hover:opacity-95 transition-opacity' : ''} ${className}`}
    >
      {/* Official Feedo Emblem (Gold Pin with Ruby Red Plate & Fork) */}
      <div className={`relative ${iconSizes[size]} flex-shrink-0 flex items-center justify-center`}>
        {/* Soft golden halo glow */}
        <div className="absolute inset-0 bg-feedo-gold/25 rounded-full blur-md transform scale-90" />
        
        {/* Logo Image */}
        <img
          src="/images/feedo-logo.png"
          alt="Feedo Logo"
          className="w-full h-full object-contain relative z-10 drop-shadow-[0_4px_12px_rgba(212,175,55,0.35)]"
        />
      </div>

      {!iconOnly && (
        <div className="flex flex-col">
          <span className={`font-black tracking-tight ${textSizes[size]} text-white leading-none`}>
            Feed<span className="gold-text">o</span>
          </span>
          {showTagline && (
            <span className="text-[10px] sm:text-xs tracking-wider uppercase font-bold text-feedo-gold/90 mt-1">
              Eat Happy, Live Hearty
            </span>
          )}
        </div>
      )}
    </div>
  );
};
