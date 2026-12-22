export default function BrandLogo({ size = 'md', showTagline = false }) {
  const iconSize = size === 'lg' ? 42 : size === 'sm' ? 26 : 32;
  return (
    <span className={`buraqq-logo buraqq-logo-${size}`}>
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="buraqq-logo-mark"
        aria-hidden="true"
      >
        {/* Signature red location pin with crisp white car silhouette */}
        <path
          d="M20 3C12.27 3 6 9.18 6 16.82C6 26.2 17.55 35.65 19.35 37.05C19.73 37.34 20.27 37.34 20.65 37.05C22.45 35.65 34 26.2 34 16.82C34 9.18 27.73 3 20 3Z"
          fill="#F01D2D"
        />
        <circle cx="20" cy="16.8" r="10.2" fill="#0B0F14" />
        {/* Minimal front car icon */}
        <path
          d="M14.2 15.8L15.4 12.6C15.7 11.9 16.3 11.5 17 11.5H23C23.7 11.5 24.3 11.9 24.6 12.6L25.8 15.8H26.4C27 15.8 27.5 16.3 27.5 16.9V20.5C27.5 21.1 27 21.5 26.4 21.5H25.7V22.5C25.7 23 25.3 23.4 24.8 23.4H24C23.5 23.4 23.1 23 23.1 22.5V21.5H16.9V22.5C16.9 23 16.5 23.4 16 23.4H15.2C14.7 23.4 14.3 23 14.3 22.5V21.5H13.6C13 21.5 12.5 21.1 12.5 20.5V16.9C12.5 16.3 13 15.8 13.6 15.8H14.2ZM16.3 13.3L15.5 15.5H24.5L23.7 13.3C23.6 13.1 23.4 12.9 23.1 12.9H16.9C16.6 12.9 16.4 13.1 16.3 13.3ZM15.1 19.3C15.8 19.3 16.3 18.8 16.3 18.1C16.3 17.4 15.8 16.9 15.1 16.9C14.4 16.9 13.9 17.4 13.9 18.1C13.9 18.8 14.4 19.3 15.1 19.3ZM24.9 19.3C25.6 19.3 26.1 18.8 26.1 18.1C26.1 17.4 25.6 16.9 24.9 16.9C24.2 16.9 23.7 17.4 23.7 18.1C23.7 18.8 24.2 19.3 24.9 19.3Z"
          fill="#F3F5F8"
        />
      </svg>
      <span className="buraqq-logo-text">
        <span className="buraqq-wordmark">
          Buraqq<span className="buraqq-wordmark-sub">Drive</span>
        </span>
        {showTagline && (
          <span className="buraqq-logo-tagline">Ride Smart. Travel Easy.</span>
        )}
      </span>
    </span>
  );
}
