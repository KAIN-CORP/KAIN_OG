import type { CharacterRigSpec, PetPose } from '../shared/types';

interface Avatar3DProps {
  form: CharacterRigSpec;
  pose: PetPose;
}

export function Avatar3D({ form, pose }: Avatar3DProps) {
  const isChibi = form.style === 'chibi-3d';
  const faceImg = form.usePhotoFace ? (form.portraitDataUrl || form.photoDataUrl) : null;
  const clipId = `face-clip-${form.id.replace(/[^a-z0-9]/gi, '').slice(0, 8) || 'av'}`;

  return (
    <div className={`avatar3d ${isChibi ? 'chibi' : ''}`} data-pose={pose} data-gesture-profile={form.gestureProfile}>
      <svg
        className="avatar3d-svg"
        width="144"
        height="156"
        viewBox="0 0 144 156"
        aria-label={form.name}
      >
        <defs>
          <radialGradient id={`skin-${clipId}`} cx="38%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="45%" stopColor={form.skinColor} stopOpacity="1" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
          </radialGradient>
          <linearGradient id={`outfit-${clipId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={form.outfitPrimary} />
            <stop offset="100%" stopColor="#12141c" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id={`hair-${clipId}`} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="35%" stopColor={form.hairColor} />
            <stop offset="100%" stopColor="#0b0c12" stopOpacity="0.38" />
          </linearGradient>
          {faceImg && (
            <clipPath id={clipId}>
              <ellipse cx="72" cy={isChibi ? 54 : 44} rx={isChibi ? 27 : 22} ry={isChibi ? 25 : 23} />
            </clipPath>
          )}
        </defs>

        {/* Ground contact shadow */}
        <ellipse className="av-shadow" cx="72" cy="149" rx="34" ry="5.5" fill="#1e1526" opacity="0.24" />

        <g className="av-root">
          {/* Back hair layer */}
          {form.hairStyle === 'long' && (
            <path
              className="av-hair-back"
              d="M44 38 Q36 74 42 110 Q72 118 102 110 Q108 74 100 38 Z"
              fill={form.hairColor}
              stroke="#2d2024"
              strokeWidth="2.4"
            />
          )}
          {form.hairStyle === 'twintails' && (
            <g className="av-hair-back" fill={form.hairColor} stroke="#2d2024" strokeWidth="2.2">
              <path d="M46 38 Q22 52 26 98 Q38 100 44 66 Z" />
              <path d="M98 38 Q122 52 118 98 Q106 100 100 66 Z" />
            </g>
          )}
          {form.hairStyle === 'ponytail' && (
            <path
              className="av-hair-back"
              d="M90 30 Q120 34 114 82 Q100 78 96 52 Z"
              fill={form.hairColor}
              stroke="#2d2024"
              strokeWidth="2.2"
            />
          )}

          {/* Left leg */}
          <g className="av-leg av-leg-l">
            <rect x="57" y="108" width="13" height="28" rx="6" fill={form.outfitPrimary} stroke="#2d2024" strokeWidth="2.2" />
            <ellipse cx="64" cy="140" rx="10" ry="6" fill={form.shoeColor} stroke="#2d2024" strokeWidth="2.2" />
            <ellipse cx="61" cy="138" rx="4" ry="2" fill="#fff" opacity="0.28" />
          </g>

          {/* Right leg */}
          <g className="av-leg av-leg-r">
            <rect x="74" y="108" width="13" height="28" rx="6" fill={form.outfitPrimary} stroke="#2d2024" strokeWidth="2.2" />
            <ellipse cx="81" cy="140" rx="10" ry="6" fill={form.shoeColor} stroke="#2d2024" strokeWidth="2.2" />
            <ellipse cx="78" cy="138" rx="4" ry="2" fill="#fff" opacity="0.28" />
          </g>

          {/* Left arm + forearm + articulated hand */}
          <g className="av-arm av-arm-l">
            <rect x="42" y="72" width="11" height="22" rx="5.5" fill={form.outfitPrimary} stroke="#2d2024" strokeWidth="2.2" />
            <g className="av-forearm av-forearm-l">
              <rect x="41" y="90" width="10" height="19" rx="5" fill={form.skinColor} stroke="#2d2024" strokeWidth="2" />
              {/* Hand */}
              <circle cx="46" cy="111" r="6" fill={form.skinColor} stroke="#2d2024" strokeWidth="2" />
              <line x1="42" y1="112" x2="39" y2="117" stroke={form.skinColor} strokeWidth="2.6" strokeLinecap="round" />
            </g>
          </g>

          {/* Torso with 3D cel shading */}
          <g className="av-torso">
            <path
              d="M52 70 Q72 64 92 70 L95 110 Q72 115 49 110 Z"
              fill={form.outfitPrimary}
              stroke="#2d2024"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M52 70 Q72 64 92 70 L95 110 Q72 115 49 110 Z"
              fill={`url(#outfit-${clipId})`}
              opacity="0.4"
            />
            {/* Inner shirt / collar */}
            <path d="M62 69 L72 86 L82 69 Z" fill={form.outfitSecondary} stroke="#2d2024" strokeWidth="1.6" />
            {/* Accent tie / gem / stripe */}
            <path d="M70 72 L74 72 L76 92 L72 97 L68 92 Z" fill={form.accentColor} />
            {/* Subtle 3D rim light on torso */}
            <path d="M55 74 L53 105" stroke="#ffffff" strokeOpacity="0.3" strokeWidth="2.2" strokeLinecap="round" />
          </g>

          {/* Right arm + forearm + articulated hand (used for waving, pointing, thinking!) */}
          <g className="av-arm av-arm-r">
            <rect x="91" y="72" width="11" height="22" rx="5.5" fill={form.outfitPrimary} stroke="#2d2024" strokeWidth="2.2" />
            <g className="av-forearm av-forearm-r">
              <rect x="93" y="90" width="10" height="19" rx="5" fill={form.skinColor} stroke="#2d2024" strokeWidth="2" />
              {/* Hand */}
              <circle cx="98" cy="111" r="6" fill={form.skinColor} stroke="#2d2024" strokeWidth="2" />
              {/* Index finger for pointing gesture */}
              <line className="av-finger" x1="102" y1="111" x2="112" y2="111" stroke={form.skinColor} strokeWidth="3" strokeLinecap="round" />
            </g>
          </g>

          {/* Head group */}
          <g className="av-head">
            {/* Neck */}
            <rect x="66" y="61" width="12" height="11" rx="4" fill={form.skinColor} stroke="#2d2024" strokeWidth="2" />

            {/* Halo accessory */}
            {form.accessory === 'halo' && (
              <ellipse cx="72" cy="11" rx="18" ry="4.5" fill="none" stroke="#ffd86b" strokeWidth="3.2" />
            )}

            {/* Cat ears / Horns */}
            {form.accessory === 'cat_ears' && (
              <g fill={form.hairColor} stroke="#2d2024" strokeWidth="2.2">
                <path d="M50 30 L45 11 L62 23 Z" />
                <path d="M94 30 L99 11 L82 23 Z" />
                <path d="M51 27 L49 16 L59 23 Z" fill="#ffb0b8" stroke="none" />
                <path d="M93 27 L95 16 L85 23 Z" fill="#ffb0b8" stroke="none" />
              </g>
            )}
            {form.accessory === 'horns' && (
              <g fill={form.accentColor} stroke="#2d2024" strokeWidth="2">
                <path d="M53 27 Q44 14 48 8 Q57 14 61 23 Z" />
                <path d="M91 27 Q100 14 96 8 Q87 14 83 23 Z" />
              </g>
            )}

            {/* Base head sphere with 3D lighting */}
            <ellipse
              cx="72"
              cy={isChibi ? 54 : 44}
              rx={isChibi ? 28 : 23}
              ry={isChibi ? 26 : 24}
              fill={form.skinColor}
              stroke="#2d2024"
              strokeWidth="2.4"
            />
            <ellipse
              cx="72"
              cy={isChibi ? 54 : 44}
              rx={isChibi ? 28 : 23}
              ry={isChibi ? 26 : 24}
              fill={`url(#skin-${clipId})`}
            />

            {faceImg ? (
              <image
                href={faceImg}
                x={isChibi ? 45 : 50}
                y={isChibi ? 29 : 21}
                width={isChibi ? 54 : 44}
                height={isChibi ? 50 : 46}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#${clipId})`}
              />
            ) : (
              <>
                {/* Anime 3D eyes with sparkle highlights */}
                <g className="av-eyes">
                  <g transform={`translate(0, ${isChibi ? 8 : 0})`}>
                    <ellipse cx="62" cy="45" rx="4.6" ry="6" fill="#231926" />
                    <ellipse cx="62" cy="46.5" rx="3.4" ry="3.8" fill={form.eyeColor} />
                    <circle cx="60.4" cy="42.4" r="1.8" fill="#ffffff" />

                    <ellipse cx="82" cy="45" rx="4.6" ry="6" fill="#231926" />
                    <ellipse cx="82" cy="46.5" rx="3.4" ry="3.8" fill={form.eyeColor} />
                    <circle cx="80.4" cy="42.4" r="1.8" fill="#ffffff" />

                    {/* Blush cheeks */}
                    <ellipse cx="54" cy="52" rx="4" ry="2.2" fill="#ff8f99" opacity="0.55" />
                    <ellipse cx="90" cy="52" rx="4" ry="2.2" fill="#ff8f99" opacity="0.55" />
                  </g>
                </g>

                {/* Closed eyes for sleep */}
                <g className="av-eyes-closed" stroke="#2d2024" strokeWidth="2.4" fill="none" strokeLinecap="round" transform={`translate(0, ${isChibi ? 8 : 0})`}>
                  <path d="M57 46 Q62 50 67 46" />
                  <path d="M77 46 Q82 50 87 46" />
                </g>

                {/* Mouth */}
                <path className="av-mouth" d={`M67 ${isChibi ? 66 : 58} Q72 ${isChibi ? 70 : 62} 77 ${isChibi ? 66 : 58}`} fill="none" stroke="#8a4448" strokeWidth="2.2" strokeLinecap="round" />
                <ellipse className="av-mouth-talk" cx="72" cy={isChibi ? 67 : 59} rx="4" ry="3.5" fill="#e06b74" stroke="#6d2d34" strokeWidth="1.5" />
              </>
            )}

            {/* Glasses */}
            {form.accessory === 'glasses' && (
              <g fill="none" stroke="#2d2024" strokeWidth="2" transform={`translate(0, ${isChibi ? 8 : 0})`}>
                <circle cx="62" cy="45" r="7.5" />
                <circle cx="82" cy="45" r="7.5" />
                <line x1="69.5" y1="45" x2="74.5" y2="45" />
              </g>
            )}

            {/* Front hair bangs */}
            {!faceImg && form.hairStyle !== 'none' && (
              <g fill={form.hairColor} stroke="#2d2024" strokeWidth="2.2" strokeLinejoin="round">
                {form.hairStyle === 'spiky' ? (
                  <path d="M47 39 Q46 18 72 16 Q98 18 97 39 L91 31 L84 40 L76 28 L70 39 L63 29 L55 39 Z" />
                ) : (
                  <path d="M47 40 Q48 16 72 16 Q96 16 97 40 Q88 30 78 36 Q72 28 64 36 Q55 30 47 40 Z" />
                )}
                {/* Anime glossy hair highlight */}
                <path d="M56 26 Q72 21 88 26" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
              </g>
            )}

            {/* Headphones */}
            {form.accessory === 'headphones' && (
              <g>
                <path d="M47 42 Q47 16 72 16 Q97 16 97 42" fill="none" stroke={form.accentColor} strokeWidth="4.5" strokeLinecap="round" />
                <rect x="41" y="36" width="9" height="16" rx="4" fill="#2d2838" stroke={form.accentColor} strokeWidth="2" />
                <rect x="94" y="36" width="9" height="16" rx="4" fill="#2d2838" stroke={form.accentColor} strokeWidth="2" />
              </g>
            )}

            {/* Ribbon */}
            {form.accessory === 'ribbon' && (
              <g fill={form.accentColor} stroke="#2d2024" strokeWidth="1.6">
                <circle cx="88" cy="24" r="3.5" />
                <path d="M88 24 L80 18 L81 29 Z" />
                <path d="M88 24 L97 18 L96 29 Z" />
              </g>
            )}
          </g>
        </g>
      </svg>
    </div>
  );
}
