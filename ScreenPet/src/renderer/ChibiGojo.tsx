import type { PetPose } from '../shared/types';

interface ChibiGojoProps {
  name: string;
  pose: PetPose;
}

/**
 * Animated Chibi Gojo-inspired character faithfully matching the user's uploaded look:
 * spiky snow-white hair, sleek black blindfold (peeks glowing blue Six Eyes during Domain/Float!),
 * joyful chibi expression, and dark high-collar uniform with bouncy natural walk/jump/float/gestures.
 */
export function ChibiGojo({ name, pose }: ChibiGojoProps) {
  const showEyes = pose === 'domain' || pose === 'float' || pose === 'happy';
  const isBackView = pose === 'type';

  if (isBackView) {
    // Dedicated BACK VIEW when sitting in the swivel chair facing & typing on his laptop!
    return (
      <div className="c-gojo back-view" data-pose={pose} aria-label={`${name} typing`}>
        <svg className="c-gojo-svg" width="136" height="148" viewBox="0 0 136 148">
          <defs>
            <linearGradient id="gj-hair-back" x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="68%" stopColor="#eceef4" />
              <stop offset="100%" stopColor="#cfd4e0" />
            </linearGradient>
            <linearGradient id="gj-suit-back" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#262c38" />
              <stop offset="100%" stopColor="#10131c" />
            </linearGradient>
          </defs>

          <g className="gj-root">
            {/* Seated bent legs tucked neatly on/under the swivel chair */}
            <g className="gj-leg gj-leg-l">
              <path d="M52 108 L46 124 L62 126 L66 108 Z" fill="url(#gj-suit-back)" stroke="#16141a" strokeWidth="2.2" />
            </g>
            <g className="gj-leg gj-leg-r">
              <path d="M70 108 L74 126 L90 124 L84 108 Z" fill="url(#gj-suit-back)" stroke="#16141a" strokeWidth="2.2" />
            </g>

            {/* Both arms reaching forward toward the laptop keyboard typing! */}
            <g className="gj-arm gj-arm-l">
              <path d="M50 86 L34 95 Q30 98 35 101 L54 94 Z" fill="url(#gj-suit-back)" stroke="#16141a" strokeWidth="2.1" />
            </g>
            <g className="gj-arm gj-arm-r">
              <path d="M86 86 L102 95 Q106 98 101 101 L82 94 Z" fill="url(#gj-suit-back)" stroke="#16141a" strokeWidth="2.1" />
            </g>

            {/* Back of dark high-collar uniform torso */}
            <g className="gj-torso">
              <path
                d="M48 83 Q68 77 88 83 L86 113 Q68 117 50 113 Z"
                fill="url(#gj-suit-back)"
                stroke="#16141a"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              {/* Center back seam & shoulder highlight */}
              <line x1="68" y1="84" x2="68" y2="112" stroke="#363e4f" strokeWidth="1.5" />
              <path d="M52 84 Q68 80 84 84" fill="none" stroke="#475569" strokeOpacity="0.45" strokeWidth="1.8" />
            </g>

            {/* Back of Head: full spiky snow-white hair + black blindfold wrap/knot! */}
            <g className="gj-head">
              {/* Cute side ears visible from behind */}
              <ellipse cx="40" cy="66" rx="6" ry="7" fill="#f3dcd2" stroke="#16141a" strokeWidth="2.2" />
              <ellipse cx="96" cy="66" rx="6" ry="7" fill="#f3dcd2" stroke="#16141a" strokeWidth="2.2" />

              {/* Lower neck/back head base */}
              <ellipse cx="68" cy="68" rx="22" ry="15" fill="#f3dcd2" stroke="#16141a" strokeWidth="2.2" />

              {/* Black blindfold strap & cute knot tied at the back of his head */}
              <path
                d="M41 59 Q68 64 95 59 L94 69 Q68 74 42 69 Z"
                fill="#1b2029"
                stroke="#101218"
                strokeWidth="2.1"
              />
              <circle cx="68" cy="66" r="4.5" fill="#232936" stroke="#101218" strokeWidth="1.6" />
              <path d="M66 69 L61 78 L67 74 Z" fill="#1b2029" stroke="#101218" strokeWidth="1.2" />
              <path d="M70 69 L75 78 L69 74 Z" fill="#1b2029" stroke="#101218" strokeWidth="1.2" />

              {/* Full spiky snow-white hair covering the back of the head */}
              <path
                d="M36 58 L26 48 L36 42 L26 31 L41 30 L37 15 L52 24 L57 7 L68 21 L79 7 L85 23 L100 14 L96 29 L110 29 L99 41 L110 48 L99 58 L89 56 L82 63 L74 56 L68 63 L61 56 L53 63 L46 56 Z"
                fill="url(#gj-hair-back)"
                stroke="#16141a"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {/* Soft glossy crown highlight */}
              <path d="M48 29 Q68 22 88 29" fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2.5" strokeLinecap="round" />
            </g>
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className="c-gojo" data-pose={pose} aria-label={name}>
      <svg className="c-gojo-svg" width="136" height="148" viewBox="0 0 136 148">
        <defs>
          <radialGradient id="gj-aura" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={pose === 'domain' ? '#a855f7' : '#38bdf8'} stopOpacity="0.65" />
            <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="gj-hair" x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="72%" stopColor="#f1f2f6" />
            <stop offset="100%" stopColor="#d8dce6" />
          </linearGradient>
          <linearGradient id="gj-suit" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#262c38" />
            <stop offset="100%" stopColor="#12161f" />
          </linearGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse className="gj-shadow" cx="68" cy="140" rx="28" ry="5" fill="#18121f" opacity="0.24" />

        {/* Infinity / Domain energy aura */}
        {(pose === 'domain' || pose === 'float' || pose === 'teleport') && (
          <g className="gj-aura-ring">
            <circle cx="68" cy="80" r="56" fill="url(#gj-aura)" />
            <circle cx="68" cy="80" r="46" fill="none" stroke={pose === 'domain' ? '#c084fc' : '#7dd3fc'} strokeWidth="2" strokeDasharray="8 6" opacity="0.85" />
          </g>
        )}

        <g className="gj-root">
          {/* Left Leg (wide expressive chibi stride!) */}
          <g className="gj-leg gj-leg-l">
            <path d="M56 106 L44 132 L57 135 L67 109 Z" fill="url(#gj-suit)" stroke="#16141a" strokeWidth="2.4" strokeLinejoin="round" />
            <ellipse cx="48" cy="134" rx="8" ry="4.2" fill="#11131a" stroke="#16141a" strokeWidth="2" />
          </g>

          {/* Right Leg */}
          <g className="gj-leg gj-leg-r">
            <path d="M70 109 L81 134 L94 130 L82 106 Z" fill="url(#gj-suit)" stroke="#16141a" strokeWidth="2.4" strokeLinejoin="round" />
            <ellipse cx="89" cy="133" rx="8" ry="4.2" fill="#11131a" stroke="#16141a" strokeWidth="2" />
          </g>

          {/* Left Arm */}
          <g className="gj-arm gj-arm-l">
            <path d="M52 86 L40 106 Q39 111 45 111 L56 93 Z" fill="url(#gj-suit)" stroke="#16141a" strokeWidth="2.3" strokeLinejoin="round" />
            <circle cx="43" cy="109" r="4.5" fill="#fae5dc" stroke="#16141a" strokeWidth="1.9" />
          </g>

          {/* Right Arm (waves, points, crosses fingers for Domain!) */}
          <g className="gj-arm gj-arm-r">
            <path d="M84 86 L95 106 Q96 111 90 111 L79 93 Z" fill="url(#gj-suit)" stroke="#16141a" strokeWidth="2.3" strokeLinejoin="round" />
            <circle cx="92" cy="109" r="4.5" fill="#fae5dc" stroke="#16141a" strokeWidth="1.9" />
            <line className="gj-finger" x1="95" y1="108" x2="104" y2="104" stroke="#fae5dc" strokeWidth="3" strokeLinecap="round" />
          </g>

          {/* Dark High-Collar Uniform Torso */}
          <g className="gj-torso">
            <path
              d="M52 83 Q68 78 84 83 L86 112 Q68 117 50 112 Z"
              fill="url(#gj-suit)"
              stroke="#16141a"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {/* High collar button & seam */}
            <line x1="68" y1="84" x2="68" y2="112" stroke="#363e4f" strokeWidth="1.6" />
            <circle cx="64" cy="91" r="1.4" fill="#b4bccb" />
          </g>

          {/* Cute Chibi Head Group */}
          <g className="gj-head">
            {/* Cute side ears */}
            <ellipse cx="40" cy="65" rx="6.5" ry="7.5" fill="#fae5dc" stroke="#16141a" strokeWidth="2.3" />
            <ellipse cx="40.5" cy="65.5" rx="3" ry="3.8" fill="#ecc4b8" />
            <ellipse cx="96" cy="65" rx="6.5" ry="7.5" fill="#fae5dc" stroke="#16141a" strokeWidth="2.3" />
            <ellipse cx="95.5" cy="65.5" rx="3" ry="3.8" fill="#ecc4b8" />

            {/* Soft rounded chibi face */}
            <ellipse cx="68" cy="61" rx="28" ry="24" fill="#fdf0ea" stroke="#16141a" strokeWidth="2.6" />

            {/* Subtle blush */}
            <ellipse cx="49" cy="69" rx="4" ry="2" fill="#f7b2b0" opacity="0.5" />
            <ellipse cx="87" cy="69" rx="4" ry="2" fill="#f7b2b0" opacity="0.5" />

            {/* Glowing Sky-Blue Six Eyes (peek during Float/Domain/Happy!) */}
            {showEyes && (
              <g className="gj-six-eyes">
                <ellipse cx="57" cy="62" rx="4.5" ry="3.2" fill="#38bdf8" />
                <circle cx="57" cy="62" r="1.6" fill="#e0f2fe" />
                <ellipse cx="79" cy="62" rx="4.5" ry="3.2" fill="#38bdf8" />
                <circle cx="79" cy="62" r="1.6" fill="#e0f2fe" />
              </g>
            )}

            {/* Iconic Sleek Matte Black Blindfold */}
            <path
              className="gj-blindfold"
              d="M39 51 Q68 47 97 51 L96 65 Q68 69 40 65 Z"
              fill="#1d222b"
              stroke="#101218"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            {/* Soft sheen highlight across blindfold */}
            <path d="M46 54 Q68 51 89 54" fill="none" stroke="#475569" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />

            {/* Joyful open chibi smile / talk mouth */}
            <path className="gj-mouth" d="M62 72 Q68 73 74 72 Q68 82 62 72 Z" fill="#cf7f7f" stroke="#5b3438" strokeWidth="1.4" strokeLinejoin="round" />
            <ellipse className="gj-mouth-talk" cx="68" cy="74" rx="5.5" ry="4.5" fill="#cf7f7f" stroke="#5b3438" strokeWidth="1.4" />

            {/* Iconic Spiky Snow-White Hair */}
            <path
              className="gj-hair"
              d="M37 54 L27 48 L36 42 L26 32 L40 31 L36 16 L51 24 L56 8 L66 21 L78 6 L84 22 L99 13 L96 29 L110 28 L99 40 L109 47 L97 52 Q68 44 37 54 Z"
              fill="url(#gj-hair)"
              stroke="#16141a"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Crisp hair strand highlight */}
            <path d="M46 31 Q68 23 89 31" fill="none" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    </div>
  );
}
