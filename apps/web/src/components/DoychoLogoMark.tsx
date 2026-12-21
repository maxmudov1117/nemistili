import React from 'react';

interface DoychoLogoMarkProps {
  size?: number;
  className?: string;
  /** Set true for always-inverted (dark background) contexts such as dark banners/footers. */
  inverted?: boolean;
}

/**
 * doycho Brand Mark — rounded speech bubble with bold geometric "D" and 4-point AI sparkle star.
 * Light mode: deep navy #1B204A bubble, golden yellow #FACC2E "D", coral-red #F05545 AI star.
 * Dark mode (automatic via CSS): golden yellow #FACC2E bubble, deep navy #1B204A "D", coral-red #F05545 AI star.
 */
export function DoychoLogoMark({ size = 34, className = '', inverted = false }: DoychoLogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`doycho-logo-svg${inverted ? ' is-inverted' : ''}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      {/* Rounded speech bubble body with bottom-left pointer tail */}
      <path
        className="doycho-bubble"
        d="M15 4H29C35.0751 4 40 8.92487 40 15V25C40 31.0751 35.0751 36 29 36H17L9 41.5V35.2C5.98 33.42 4 30.14 4 26.4V15C4 8.92487 8.92487 4 15 4Z"
      />
      {/* Bold geometric "D" */}
      <path
        className="doycho-letter"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M14.5 11.5H21.2C26.75 11.5 30.5 14.95 30.5 20C30.5 25.05 26.75 28.5 21.2 28.5H14.5V11.5ZM19.3 15.8V24.2H21.1C23.95 24.2 25.65 22.6 25.65 20C25.65 17.4 23.95 15.8 21.1 15.8H19.3Z"
      />
      {/* 4-point coral-red AI sparkle star in top-right */}
      <path
        className="doycho-star"
        d="M34.2 2.2C34.48 5.25 35.55 6.32 38.6 6.6C35.55 6.88 34.48 7.95 34.2 11C33.92 7.95 32.85 6.88 29.8 6.6C32.85 6.32 33.92 5.25 34.2 2.2Z"
      />
    </svg>
  );
}
