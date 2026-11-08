import { useId } from 'react';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

const LEFT_WING =
  'M119 139 C96 132 75 115 61 90 C55 80 51 67 49 53 C34 70 31 92 40 113 C30 108 23 100 17 90 C18 128 39 160 74 179 C89 187 105 188 119 181 Z';
const RIGHT_WING =
  'M137 139 C160 132 181 115 195 90 C201 80 205 67 207 53 C222 70 225 92 216 113 C226 108 233 100 239 90 C238 128 217 160 182 179 C167 187 151 188 137 181 Z';
const BODY =
  'M128 80 C140 96 142 112 136 127 C151 144 151 161 141 179 L128 204 L115 179 C105 161 105 144 120 127 C114 112 116 96 128 80 Z';
const HEAD = 'M125 64 C132 57 143 58 149 65 L162 69 L150 75 C145 83 136 85 128 80 L120 89 C118 79 119 70 125 64 Z';
const CREST = 'M126 65 C117 52 120 39 132 26 C128 42 139 47 137 59 C143 46 151 43 159 40 C151 51 154 59 146 66 Z';
const TAIL = 'M128 148 C143 172 140 198 128 224 C116 198 113 172 128 148 Z';
const LEFT_TAIL = 'M116 148 C107 174 91 194 72 207 C81 184 88 161 108 143 Z';
const RIGHT_TAIL = 'M140 148 C149 174 165 194 184 207 C175 184 168 161 148 143 Z';

/** Original Феникс brand mark: a rising firebird, not the legacy Onix ring. */
export function PhoenixMark({ size = 150, background = true }: { size?: number; background?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const bg = `phoenix-bg-${uid}`;
  const glow = `phoenix-glow-${uid}`;
  const fire = `phoenix-fire-${uid}`;
  const flame = `phoenix-flame-${uid}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 256 256">
      <Defs>
        <LinearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#4b2b23" />
          <Stop offset="1" stopColor="#211714" />
        </LinearGradient>
        <RadialGradient id={glow} cx="0.28" cy="0.18" r="0.85">
          <Stop offset="0" stopColor="#c45f3b" stopOpacity="0.48" />
          <Stop offset="1" stopColor="#c45f3b" stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id={fire} x1="0" y1="0" x2="0.7" y2="1">
          <Stop offset="0" stopColor="#ffd78e" />
          <Stop offset="0.48" stopColor="#f49a62" />
          <Stop offset="1" stopColor="#d95f3f" />
        </LinearGradient>
        <LinearGradient id={flame} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#fff0bd" />
          <Stop offset="0.5" stopColor="#f5a05f" />
          <Stop offset="1" stopColor="#c45f3b" />
        </LinearGradient>
      </Defs>
      {background ? (
        <>
          <Rect x="3" y="3" width="250" height="250" rx="62" fill={`url(#${bg})`} />
          <Rect x="3" y="3" width="250" height="250" rx="62" fill={`url(#${glow})`} />
        </>
      ) : null}
      <G transform="translate(28 22) scale(0.78)">
        <Path d={LEFT_TAIL} fill={`url(#${fire})`} opacity="0.9" />
        <Path d={RIGHT_TAIL} fill={`url(#${fire})`} opacity="0.9" />
        <Path d={LEFT_WING} fill={`url(#${fire})`} />
        <Path d={RIGHT_WING} fill={`url(#${fire})`} />
        <Path d={TAIL} fill={`url(#${flame})`} />
        <Path d={BODY} fill={`url(#${flame})`} />
        <Path d={CREST} fill={`url(#${flame})`} />
        <Path d={HEAD} fill="#ffd78e" />
        <Circle cx="144" cy="69" r="2.4" fill="#4b2b23" />
        <Path
          d="M105 151 C79 140 60 120 49 92 M151 151 C177 140 196 120 207 92"
          fill="none"
          stroke="#fff3d6"
          strokeOpacity="0.48"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </G>
    </Svg>
  );
}
