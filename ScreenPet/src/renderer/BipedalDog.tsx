import type { Outfit, PetPose } from '../shared/types';

interface BipedalDogProps {
  name: string;
  pose: PetPose;
  outfit: Outfit;
}

/**
 * Upright, two-leg walking intelligent dog assistant (Brian-inspired silhouette)
 * with articulated arms, hands, legs, wagging tail, expressive eyebrows, and lip-sync mouth.
 */
export function BipedalDog({ name, pose, outfit }: BipedalDogProps) {
  return (
    <div className="b-dog" data-pose={pose} aria-label={name}>
      <svg className="b-dog-svg" width="136" height="156" viewBox="0 0 136 156">
        <defs>
          <radialGradient id="bdog-fur" cx="38%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="68%" stopColor="#f2eee6" />
            <stop offset="100%" stopColor="#d8d0c2" />
          </radialGradient>
          <linearGradient id="bdog-shadow-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2c2420" stopOpacity="0.16" />
            <stop offset="50%" stopColor="#2c2420" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2c2420" stopOpacity="0.16" />
          </linearGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse className="bd-shadow" cx="68" cy="149" rx="30" ry="5" fill="url(#bdog-shadow-grad)" />

        <g className="bd-root">
          {/* Wagging tail behind hips */}
          <path
            className="bd-tail"
            d="M46 104 Q24 98 20 82 Q24 78 30 85 Q38 96 50 98 Z"
            fill="url(#bdog-fur)"
            stroke="#2f2523"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />

          {/* Optional hero cape */}
          {outfit === 'cape' && (
            <path
              d="M50 70 Q34 102 30 128 Q60 122 86 126 L82 70 Z"
              fill="#b84a32"
              stroke="#2f2523"
              strokeWidth="2.2"
            />
          )}

          {/* Left Leg (upright bipedal walk) */}
          <g className="bd-leg bd-leg-l">
            <rect x="52" y="106" width="13" height="32" rx="6.5" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.4" />
            <ellipse cx="60" cy="141" rx="11" ry="6" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.4" />
          </g>

          {/* Right Leg (upright bipedal walk) */}
          <g className="bd-leg bd-leg-r">
            <rect x="71" y="106" width="13" height="32" rx="6.5" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.4" />
            <ellipse cx="79" cy="141" rx="11" ry="6" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.4" />
          </g>

          {/* Left Arm + Hand */}
          <g className="bd-arm bd-arm-l">
            <rect x="38" y="70" width="12" height="24" rx="6" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.3" />
            <g className="bd-forearm bd-forearm-l">
              <rect x="37" y="88" width="11" height="19" rx="5.5" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.2" />
              <circle cx="42.5" cy="109" r="6" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.2" />
            </g>
          </g>

          {/* Upright Torso */}
          <g className="bd-torso">
            <path
              d="M49 69 Q68 62 87 69 Q94 94 86 112 Q68 118 50 112 Q42 94 49 69 Z"
              fill="url(#bdog-fur)"
              stroke="#2f2523"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {/* Soft belly highlight */}
            <ellipse cx="69" cy="92" rx="12" ry="15" fill="#ffffff" opacity="0.55" />

            {/* Collar (signature Brian-style red/gold collar, or teal scarf) */}
            {outfit === 'scarf' ? (
              <g>
                <path d="M51 67 Q68 74 85 67 L87 74 Q68 81 49 74 Z" fill="#148d88" stroke="#2f2523" strokeWidth="2" />
                <path d="M76 74 L84 95 L74 96 L69 77 Z" fill="#148d88" stroke="#2f2523" strokeWidth="2" />
              </g>
            ) : (
              <g>
                <path d="M52 67 Q68 73 84 67 L84 73 Q68 79 52 73 Z" fill="#d94238" stroke="#2f2523" strokeWidth="2" />
                <circle cx="68" cy="79" r="4.8" fill="#f7cf60" stroke="#2f2523" strokeWidth="1.8" />
              </g>
            )}
          </g>

          {/* Right Arm + Hand (waves, types on PC, points, thinks!) */}
          <g className="bd-arm bd-arm-r">
            <rect x="86" y="70" width="12" height="24" rx="6" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.3" />
            <g className="bd-forearm bd-forearm-r">
              <rect x="88" y="88" width="11" height="19" rx="5.5" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.2" />
              <circle cx="93.5" cy="109" r="6" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.2" />
              <line className="bd-finger" x1="98" y1="109" x2="108" y2="109" stroke="#f2eee6" strokeWidth="4" strokeLinecap="round" />
            </g>
          </g>

          {/* Expressive Upright Dog Head */}
          <g className="bd-head">
            {/* Floppy smart ears */}
            <path
              className="bd-ear"
              d="M48 31 Q37 38 40 58 Q46 60 52 46 Z"
              fill="#e4dcd0"
              stroke="#2f2523"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              className="bd-ear"
              d="M84 31 Q95 38 92 58 Q86 60 80 46 Z"
              fill="#e4dcd0"
              stroke="#2f2523"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />

            {/* Main head dome */}
            <ellipse cx="66" cy="40" rx="22" ry="20" fill="url(#bdog-fur)" stroke="#2f2523" strokeWidth="2.5" />

            {/* Characteristic elongated smooth snout (Brian-style!) */}
            <path
              d="M66 39 Q90 36 96 47 Q96 58 76 59 Q62 59 58 50 Z"
              fill="url(#bdog-fur)"
              stroke="#2f2523"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />

            {/* Black nose tip */}
            <ellipse cx="95" cy="45" rx="5.2" ry="3.8" fill="#2a2224" />
            <ellipse cx="93.5" cy="43.8" rx="1.6" ry="1" fill="#ffffff" opacity="0.65" />

            {/* Intelligent eyes + eyebrows */}
            <g className="bd-eyes">
              <ellipse cx="62" cy="36" rx="4.2" ry="5.5" fill="#ffffff" stroke="#2f2523" strokeWidth="1.8" />
              <circle cx="63.3" cy="36.2" r="2.2" fill="#231c22" />
              <ellipse cx="73" cy="35.5" rx="4.2" ry="5.5" fill="#ffffff" stroke="#2f2523" strokeWidth="1.8" />
              <circle cx="74.3" cy="35.7" r="2.2" fill="#231c22" />
              <path d="M57 29 Q62 26 66 29" fill="none" stroke="#2f2523" strokeWidth="2" strokeLinecap="round" />
              <path d="M69 28 Q74 25 78 28" fill="none" stroke="#2f2523" strokeWidth="2" strokeLinecap="round" />
            </g>

            {/* Closed eyes when sleeping */}
            <g className="bd-eyes-closed" stroke="#2f2523" strokeWidth="2.2" fill="none" strokeLinecap="round">
              <path d="M57 37 Q62 41 66 37" />
              <path d="M69 36 Q74 40 78 36" />
            </g>

            {/* Optional Glasses */}
            {outfit === 'glasses' && (
              <g fill="none" stroke="#2f2523" strokeWidth="2">
                <circle cx="62" cy="36" r="6.5" />
                <circle cx="74" cy="35.5" r="6.5" />
                <line x1="68.5" y1="36" x2="67.5" y2="36" />
              </g>
            )}

            {/* Optional Top Hat */}
            {outfit === 'hat' && (
              <g>
                <rect x="48" y="8" width="36" height="14" rx="3" fill="#2f2b3d" stroke="#1e1a26" strokeWidth="2" />
                <rect x="40" y="20" width="52" height="5" rx="2" fill="#2f2b3d" stroke="#1e1a26" strokeWidth="2" />
              </g>
            )}

            {/* Optional Bow */}
            {outfit === 'bow' && (
              <g fill="#e86f88" stroke="#2f2523" strokeWidth="1.6">
                <circle cx="52" cy="24" r="3.5" />
                <path d="M52 24 L44 18 L45 29 Z" />
                <path d="M52 24 L60 18 L59 29 Z" />
              </g>
            )}

            {/* Mouth (smirk + talking animation) */}
            <path className="bd-mouth" d="M69 52 Q78 55 87 51" fill="none" stroke="#2f2523" strokeWidth="2.1" strokeLinecap="round" />
            <ellipse className="bd-mouth-talk" cx="79" cy="52.5" rx="4.5" ry="3.2" fill="#d96a6a" stroke="#2f2523" strokeWidth="1.6" />
          </g>
        </g>
      </svg>
    </div>
  );
}
