import { useEffect, useState } from 'react';
import BrandLogo from './BrandLogo';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export default function SplashScreen({ onFinish }) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 2900);
    const doneTimer = setTimeout(() => onFinish(), 3400);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onFinish]);

  const handleSkip = () => {
    setFading(true);
    setTimeout(onFinish, 200);
  };

  return (
    <div
      className={`splash-screen ${fading ? 'splash-fade-out' : ''}`}
      role="status"
      aria-live="polite"
      onClick={handleSkip}
    >
      <div className="splash-stage">
        {/* Welcome message revealed as the car arrives */}
        <div className="splash-welcome">
          <div className="splash-greeting">{getGreeting()}</div>
          <div className="splash-brand-wrap">
            <BrandLogo size="lg" />
          </div>
          <p className="splash-message">
            Your personal driver is ready. Welcome aboard.
          </p>
        </div>

        {/* Road & arriving luxury sedan animation */}
        <div className="splash-road-scene" aria-hidden="true">
          <div className="splash-car-track">
            <div className="splash-car">
              {/* Soft headlight cone ahead of the car */}
              <div className="splash-headlight-beam" />
              {/* Subtle grey light streak behind the car */}
              <div className="splash-taillight-trail" />
              <svg
                width="164"
                height="54"
                viewBox="0 0 164 54"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="splash-car-svg"
              >
                {/* Sedan body silhouette */}
                <path
                  d="M12 36L16 25C17.2 22 20 20 23.2 20H40L56 9.5C58.6 7.8 61.6 7 64.7 7H102C105.6 7 109 8.2 111.8 10.4L126 21H142C149 21 155 25.5 156 32L157 36C157.4 37.8 156 39.5 154.2 39.5H139.5C138.8 33.4 133.6 28.8 127.3 28.8C121 28.8 115.8 33.4 115.1 39.5H49.9C49.2 33.4 44 28.8 37.7 28.8C31.4 28.8 26.2 33.4 25.5 39.5H14.5C12.7 39.5 11.4 37.8 12 36Z"
                  fill="#151B24"
                  stroke="#A4AEBC"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                {/* Windows */}
                <path
                  d="M46.5 20L59 11.8C60.7 10.7 62.7 10.1 64.7 10.1H82V20H46.5Z"
                  fill="#1D2530"
                />
                <path
                  d="M86 10.1H101.2C104 10.1 106.7 11 108.9 12.7L118.5 20H86V10.1Z"
                  fill="#1D2530"
                />
                {/* Headlight & crimson rear taillight */}
                <rect x="148" y="25" width="7" height="3.2" rx="1.5" fill="#F3F5F8" />
                <rect x="14" y="24.5" width="8" height="3.2" rx="1.5" fill="#F01D2D" />
                {/* Subtle side belt accent */}
                <line x1="25" y1="26.5" x2="144" y2="26.5" stroke="#2B3442" strokeWidth="1" />
                {/* Wheels */}
                <g className="splash-wheel">
                  <circle cx="37.7" cy="40.5" r="9" fill="#0B0F14" stroke="#F3F5F8" strokeWidth="2" />
                  <circle cx="37.7" cy="40.5" r="3.4" fill="#F01D2D" />
                </g>
                <g className="splash-wheel">
                  <circle cx="127.3" cy="40.5" r="9" fill="#0B0F14" stroke="#F3F5F8" strokeWidth="2" />
                  <circle cx="127.3" cy="40.5" r="3.4" fill="#F01D2D" />
                </g>
              </svg>
            </div>
          </div>
          <div className="splash-road-line" />
          <div className="splash-road-dashes" />
        </div>

        <span className="splash-hint">Click anywhere to skip</span>
      </div>
    </div>
  );
}
