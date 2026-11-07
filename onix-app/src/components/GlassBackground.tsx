import { memo, useId } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '../theme';

type Orb = { id: string; cx: number; cy: number; r: number; color: string; opacity: number };

/**
 * Deep onyx backdrop with soft glowing color orbs — the colorful layer that
 * glass surfaces refract. Drawn with SVG radial gradients so it costs nothing
 * at runtime (no live blur needed for the background itself).
 */
function GlassBackgroundBase({ variant = 'default' }: { variant?: 'default' | 'warm' | 'call' }) {
  const { width, height } = useWindowDimensions();
  // Gradient ids must be unique per instance: several screens stay mounted in a stack.
  const uid = useId().replace(/:/g, '');

  const orbs: Orb[] =
    variant === 'call'
      ? [
          { id: 'a', cx: 0.2, cy: 0.25, r: 0.9, color: colors.orbViolet, opacity: 0.55 },
          { id: 'b', cx: 0.9, cy: 0.8, r: 0.9, color: colors.orbCyan, opacity: 0.4 },
        ]
      : variant === 'warm'
        ? [
            { id: 'a', cx: 0.1, cy: 0.1, r: 0.8, color: colors.orbPink, opacity: 0.45 },
            { id: 'b', cx: 0.95, cy: 0.35, r: 0.7, color: colors.orbViolet, opacity: 0.5 },
            { id: 'c', cx: 0.3, cy: 0.95, r: 0.8, color: colors.orbCyan, opacity: 0.3 },
          ]
        : [
            { id: 'a', cx: 0.05, cy: 0.05, r: 0.85, color: colors.orbViolet, opacity: 0.55 },
            { id: 'b', cx: 1.0, cy: 0.4, r: 0.75, color: colors.orbCyan, opacity: 0.35 },
            { id: 'c', cx: 0.15, cy: 0.9, r: 0.8, color: colors.orbPink, opacity: 0.28 },
          ];

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} pointerEvents="none">
      <Svg width={width} height={height}>
        <Defs>
          {orbs.map((o) => (
            <RadialGradient
              key={o.id}
              id={`orb-${uid}-${o.id}`}
              cx={o.cx * width}
              cy={o.cy * height}
              r={o.r * width}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={o.color} stopOpacity={o.opacity} />
              <Stop offset="0.55" stopColor={o.color} stopOpacity={o.opacity * 0.25} />
              <Stop offset="1" stopColor={o.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {orbs.map((o) => (
          <Rect key={o.id} x={0} y={0} width={width} height={height} fill={`url(#orb-${uid}-${o.id})`} />
        ))}
      </Svg>
    </View>
  );
}

export const GlassBackground = memo(GlassBackgroundBase);
