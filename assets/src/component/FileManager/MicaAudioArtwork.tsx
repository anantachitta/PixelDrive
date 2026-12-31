import { Box, SxProps, Theme } from "@mui/material";

export interface MicaAudioPalette {
  id: string;
  primary: string;
  secondary: string;
  tertiary: string;
  pattern: "bars" | "arcs" | "waves" | "blocks" | "diamond" | "pulse";
}

// Flattened Windows 11 Mica color pairs for audio files
export const MICA_AUDIO_PALETTES: MicaAudioPalette[] = [
  { id: "cobalt", primary: "#0078D4", secondary: "#4CC2FF", tertiary: "#038387", pattern: "bars" },
  { id: "iris", primary: "#8764B8", secondary: "#C239B3", tertiary: "#4CC2FF", pattern: "arcs" },
  { id: "teal", primary: "#038387", secondary: "#50E6FF", tertiary: "#107C10", pattern: "waves" },
  { id: "amber", primary: "#CA5010", secondary: "#FFB900", tertiary: "#D13438", pattern: "blocks" },
  { id: "sage", primary: "#107C10", secondary: "#6CCB5F", tertiary: "#038387", pattern: "diamond" },
  { id: "berry", primary: "#C239B3", secondary: "#FF8AD8", tertiary: "#8764B8", pattern: "pulse" },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getMicaAudioPalette(seed: string): MicaAudioPalette {
  return MICA_AUDIO_PALETTES[hashSeed(seed) % MICA_AUDIO_PALETTES.length];
}

interface MicaAudioArtworkProps {
  seed: string;
  size?: number;
  borderRadius?: number;
  /** Enables GPU-accelerated ambient gradient spillover onto surrounding layers */
  spillover?: boolean;
  sx?: SxProps<Theme>;
}

/**
 * Renders a flattened geometric Mica audio artwork tile whose color gradient
 * spills smoothly into surrounding layers using hardware-accelerated transforms.
 */
export const MicaAudioArtwork = ({
  seed,
  size = 56,
  borderRadius = 10,
  spillover = true,
  sx,
}: MicaAudioArtworkProps) => {
  const palette = getMicaAudioPalette(seed);

  return (
    <Box
      sx={{
        position: "relative",
        width: size,
        height: size,
        flexShrink: 0,
        transform: "translateZ(0)",
        ...sx,
      }}
    >
      {spillover && (
        <Box
          aria-hidden="true"
          sx={{
            position: "absolute",
            inset: "-42%",
            borderRadius: "50%",
            pointerEvents: "none",
            zIndex: 0,
            opacity: 0.34,
            filter: "blur(18px)",
            transform: "translate3d(0, 0, 0)",
            background: `radial-gradient(circle at 30% 30%, ${palette.primary}, transparent 60%), radial-gradient(circle at 75% 75%, ${palette.secondary}, transparent 62%), radial-gradient(circle at 50% 90%, ${palette.tertiary}, transparent 68%)`,
          }}
        />
      )}
      <Box
        sx={{
          position: "relative",
          zIndex: 1,
          width: size,
          height: size,
          borderRadius: `${borderRadius}px`,
          overflow: "hidden",
          display: "block",
          background: palette.primary,
        }}
      >
        <svg viewBox="0 0 100 100" width={size} height={size} style={{ display: "block" }}>
          {palette.pattern === "bars" && (
            <>
              <rect width="100" height="100" fill={palette.primary} />
              <rect x="14" y="42" width="12" height="38" rx="6" fill={palette.secondary} opacity="0.92" />
              <rect x="33" y="20" width="12" height="60" rx="6" fill="#FFFFFF" opacity="0.92" />
              <rect x="52" y="32" width="12" height="48" rx="6" fill={palette.secondary} opacity="0.86" />
              <rect x="71" y="48" width="12" height="32" rx="6" fill={palette.tertiary} opacity="0.95" />
            </>
          )}
          {palette.pattern === "arcs" && (
            <>
              <rect width="100" height="100" fill={palette.primary} />
              <circle cx="82" cy="82" r="56" fill={palette.secondary} opacity="0.85" />
              <circle cx="24" cy="24" r="28" fill={palette.tertiary} opacity="0.72" />
              <circle cx="50" cy="50" r="14" fill="#FFFFFF" opacity="0.92" />
            </>
          )}
          {palette.pattern === "waves" && (
            <>
              <rect width="100" height="100" fill={palette.primary} />
              <path d="M0 64 Q25 44 50 64 T100 64 L100 100 L0 100 Z" fill={palette.tertiary} opacity="0.88" />
              <path d="M0 76 Q25 58 50 76 T100 76 L100 100 L0 100 Z" fill={palette.secondary} opacity="0.82" />
              <circle cx="30" cy="30" r="13" fill="#FFFFFF" opacity="0.9" />
            </>
          )}
          {palette.pattern === "blocks" && (
            <>
              <rect width="100" height="100" fill={palette.primary} />
              <rect x="14" y="14" width="38" height="38" rx="8" fill={palette.secondary} opacity="0.92" />
              <rect x="48" y="48" width="38" height="38" rx="8" fill={palette.tertiary} opacity="0.88" />
              <circle cx="70" cy="28" r="14" fill="#FFFFFF" opacity="0.92" />
            </>
          )}
          {palette.pattern === "diamond" && (
            <>
              <rect width="100" height="100" fill={palette.primary} />
              <polygon points="50,14 86,50 50,86 14,50" fill={palette.secondary} opacity="0.9" />
              <polygon points="50,30 70,50 50,70 30,50" fill="#FFFFFF" opacity="0.9" />
              <circle cx="50" cy="50" r="8" fill={palette.tertiary} />
            </>
          )}
          {palette.pattern === "pulse" && (
            <>
              <rect width="100" height="100" fill={palette.primary} />
              <circle cx="50" cy="50" r="38" fill={palette.tertiary} opacity="0.65" />
              <circle cx="50" cy="50" r="26" fill={palette.secondary} opacity="0.88" />
              <rect x="43" y="34" width="14" height="32" rx="7" fill="#FFFFFF" opacity="0.95" />
            </>
          )}
        </svg>
      </Box>
    </Box>
  );
};

export default MicaAudioArtwork;
