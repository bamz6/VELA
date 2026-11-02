import React from 'react';

interface VelaLogoProps {
  className?: string;
  size?: number;
  variant?: 'full' | 'icon' | 'mark';
}

export const VelaLogo: React.FC<VelaLogoProps> = ({
  className = '',
  size = 32,
  variant = 'icon'
}) => {
  // If rendering full logo with typography
  if (variant === 'full') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 512 512"
        width={size}
        height={size}
        className={className}
      >
        <defs>
          <radialGradient id="velaBgGlowFull" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#18152e" />
            <stop offset="60%" stopColor="#0c0b16" />
            <stop offset="100%" stopColor="#06050b" />
          </radialGradient>
          <linearGradient id="velaDocGradFull" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#231d45" />
            <stop offset="50%" stopColor="#181433" />
            <stop offset="100%" stopColor="#100d24" />
          </linearGradient>
          <linearGradient id="velaFoldGradFull" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--accent-600, #4f46e5)" />
            <stop offset="50%" stopColor="#7c3aed" />
            <stop offset="100%" stopColor="#c084fc" />
          </linearGradient>
          <linearGradient id="velaAccentGlowFull" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#a855f7" />
            <stop offset="50%" stopColor="var(--accent-500, #6366f1)" />
            <stop offset="100%" stopColor="var(--accent-700, #4338ca)" />
          </linearGradient>
          <linearGradient id="velaPdfBadgeGradFull" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ec4899" />
            <stop offset="30%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="var(--accent-600, #4f46e5)" />
          </linearGradient>
          <filter id="velaSoftGlowFull" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="10" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <filter id="velaNeonBloomFull" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="16" result="blur1" />
            <feGaussianBlur stdDeviation="6" result="blur2" />
            <feMerge>
              <feMergeNode in="blur1" />
              <feMergeNode in="blur2" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width="512" height="512" rx="112" fill="url(#velaBgGlowFull)" />
        <rect width="508" height="508" x="2" y="2" rx="110" fill="none" stroke="#2a2347" strokeWidth="2" strokeOpacity="0.8" />

        <circle cx="256" cy="225" r="115" fill="var(--accent-500, #6366f1)" opacity="0.18" filter="url(#velaSoftGlowFull)" />
        <circle cx="256" cy="210" r="70" fill="#a855f7" opacity="0.22" filter="url(#velaSoftGlowFull)" />

        <rect x="180" y="112" width="166" height="218" rx="18" fill="#1b1738" stroke="#3b326b" strokeWidth="1.5" strokeOpacity="0.5" transform="rotate(-6 263 221)" />

        <g filter="url(#velaSoftGlowFull)">
          <path
            d="M 174 116 L 292 116 L 340 164 L 340 334 Q 340 344 330 344 L 174 344 Q 164 344 164 334 L 164 126 Q 164 116 174 116 Z"
            fill="url(#velaDocGradFull)"
            stroke="var(--accent-700, #4338ca)"
            strokeWidth="2"
          />
          <path d="M 292 116 L 292 152 Q 292 164 304 164 L 340 164 Z" fill="url(#velaFoldGradFull)" />
          <path d="M 290 118 L 338 166 L 290 166 Z" fill="#0c0b16" opacity="0.35" />
          <rect x="194" y="152" width="68" height="5" rx="2.5" fill="var(--accent-500, #6366f1)" opacity="0.4" />
          <rect x="194" y="168" width="80" height="5" rx="2.5" fill="#474175" opacity="0.5" />
          <rect x="194" y="278" width="124" height="4.5" rx="2.25" fill="#38325a" opacity="0.6" />
          <rect x="194" y="292" width="100" height="4.5" rx="2.25" fill="#38325a" opacity="0.6" />
          <rect x="194" y="306" width="60" height="4.5" rx="2.25" fill="#38325a" opacity="0.5" />
        </g>

        <g filter="url(#velaNeonBloomFull)">
          <path d="M 218 200 C 230 200, 248 238, 256 256 C 250 240, 234 200, 218 200 Z" fill="#c084fc" opacity="0.3" />
          <path
            d="M 214 204 Q 234 204 246 234 L 256 258 L 266 234 Q 278 204 298 204 C 280 220 262 268 256 274 C 250 268 232 220 214 204 Z"
            fill="url(#velaAccentGlowFull)"
          />
          <path d="M 256 226 L 256 272" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
          <g transform="translate(256, 192)">
            <path d="M 0 -11 C 0.8 -4, 4 -0.8, 11 0 C 4 0.8, 0.8 4, 0 11 C -0.8 4, -4 0.8, -11 0 C -4 -0.8, -0.8 -4, 0 -11 Z" fill="#ffffff" />
            <circle cx="0" cy="0" r="1.5" fill="#e0e7ff" />
          </g>
        </g>

        <g transform="translate(152, 222)" filter="url(#velaSoftGlowFull)">
          <rect width="52" height="26" rx="7" fill="url(#velaPdfBadgeGradFull)" />
          <rect x="0.75" y="0.75" width="50.5" height="24.5" rx="6.25" fill="none" stroke="#ffffff" strokeWidth="1.2" strokeOpacity="0.35" />
          <text
            x="26"
            y="17.5"
            textAnchor="middle"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontSize="12"
            fontWeight="900"
            letterSpacing="1"
            fill="#ffffff"
          >
            PDF
          </text>
        </g>

        <text
          x="256"
          y="408"
          textAnchor="middle"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontSize="34"
          fontWeight="800"
          letterSpacing="8"
          fill="#f8fafc"
        >
          VELA
        </text>

        <text
          x="256"
          y="436"
          textAnchor="middle"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontSize="12"
          fontWeight="600"
          letterSpacing="5"
          fill="#a5b4fc"
        >
          PDF READER
        </text>
      </svg>
    );
  }

  // Variant 'icon' - Centered document with glowing V mark on rounded dark container
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      className={className}
    >
      <defs>
        <radialGradient id="velaBgGlowIcon" cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="#1e183a" />
          <stop offset="60%" stopColor="#0e0d1a" />
          <stop offset="100%" stopColor="#080710" />
        </radialGradient>
        <linearGradient id="velaDocGradIcon" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#251f49" />
          <stop offset="50%" stopColor="#191535" />
          <stop offset="100%" stopColor="#110e26" />
        </linearGradient>
        <linearGradient id="velaFoldGradIcon" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--accent-600, #4f46e5)" />
          <stop offset="50%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
        <linearGradient id="velaAccentGlowIcon" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="50%" stopColor="var(--accent-500, #6366f1)" />
          <stop offset="100%" stopColor="var(--accent-700, #4338ca)" />
        </linearGradient>
        <linearGradient id="velaPdfBadgeGradIcon" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ec4899" />
          <stop offset="30%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="var(--accent-600, #4f46e5)" />
        </linearGradient>
        <filter id="velaSoftGlowIcon" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="8" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
        <filter id="velaNeonBloomIcon" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="12" result="blur1" />
          <feGaussianBlur stdDeviation="4" result="blur2" />
          <feMerge>
            <feMergeNode in="blur1" />
            <feMergeNode in="blur2" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Squircle App Frame */}
      <rect width="512" height="512" rx="112" fill="url(#velaBgGlowIcon)" />
      <rect width="508" height="508" x="2" y="2" rx="110" fill="none" stroke="#372f5c" strokeWidth="3" strokeOpacity="0.8" />

      {/* Ambient Radial Bloom */}
      <circle cx="256" cy="245" r="140" fill="var(--accent-500, #6366f1)" opacity="0.22" filter="url(#velaSoftGlowIcon)" />
      <circle cx="256" cy="230" r="90" fill="#a855f7" opacity="0.26" filter="url(#velaSoftGlowIcon)" />

      {/* Scaled and vertically centered document group */}
      <g transform="translate(0, 18)">
        {/* Back Stacked Page (depth) */}
        <rect
          x="176"
          y="104"
          width="172"
          height="228"
          rx="18"
          fill="#1c183a"
          stroke="#413774"
          strokeWidth="1.5"
          strokeOpacity="0.6"
          transform="rotate(-5 262 218)"
        />

        {/* Main Document Body */}
        <g filter="url(#velaSoftGlowIcon)">
          <path
            d="M 170 108 L 294 108 L 344 158 L 344 336 Q 344 346 334 346 L 170 346 Q 160 346 160 336 L 160 118 Q 160 108 170 108 Z"
            fill="url(#velaDocGradIcon)"
            stroke="var(--accent-600, #4f46e5)"
            strokeWidth="2.5"
          />
          <path d="M 294 108 L 294 146 Q 294 158 306 158 L 344 158 Z" fill="url(#velaFoldGradIcon)" />
          <path d="M 292 110 L 342 160 L 292 160 Z" fill="#0c0b16" opacity="0.4" />
          <rect x="190" y="146" width="72" height="5.5" rx="2.75" fill="var(--accent-500, #6366f1)" opacity="0.5" />
          <rect x="190" y="162" width="84" height="5.5" rx="2.75" fill="#4c467a" opacity="0.55" />
          <rect x="190" y="278" width="130" height="5" rx="2.5" fill="#3a345e" opacity="0.65" />
          <rect x="190" y="293" width="106" height="5" rx="2.5" fill="#3a345e" opacity="0.65" />
          <rect x="190" y="308" width="64" height="5" rx="2.5" fill="#3a345e" opacity="0.55" />
        </g>

        {/* Center Glowing V Ribbon Mark */}
        <g filter="url(#velaNeonBloomIcon)">
          <path d="M 216 195 C 228 195, 248 234, 256 252 C 248 234, 232 195, 216 195 Z" fill="#c084fc" opacity="0.3" />
          <path
            d="M 212 198 Q 232 198 245 228 L 256 254 L 267 228 Q 280 198 300 198 C 282 216 263 265 256 272 C 249 265 230 216 212 198 Z"
            fill="url(#velaAccentGlowIcon)"
          />
          <path d="M 256 220 L 256 270" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
          <g transform="translate(256, 185)">
            <path d="M 0 -11 C 0.8 -4, 4 -0.8, 11 0 C 4 0.8, 0.8 4, 0 11 C -0.8 4, -4 0.8, -11 0 C -4 -0.8, -0.8 -4, 0 -11 Z" fill="#ffffff" />
            <circle cx="0" cy="0" r="1.5" fill="#e0e7ff" />
          </g>
        </g>

        {/* Floating PDF Badge */}
        <g transform="translate(148, 222)" filter="url(#velaSoftGlowIcon)">
          <rect width="54" height="27" rx="7.5" fill="url(#velaPdfBadgeGradIcon)" />
          <rect x="0.75" y="0.75" width="52.5" height="25.5" rx="6.75" fill="none" stroke="#ffffff" strokeWidth="1.2" strokeOpacity="0.4" />
          <text
            x="27"
            y="18.5"
            textAnchor="middle"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontSize="12.5"
            fontWeight="900"
            letterSpacing="1"
            fill="#ffffff"
          >
            PDF
          </text>
        </g>
      </g>
    </svg>
  );
};
