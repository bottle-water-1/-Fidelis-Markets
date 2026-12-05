export type SignalStrengthLevel = "Weak" | "Moderate" | "Good" | "Strong";
export type SignalStrengthTone = "rose" | "gold" | "brand" | "teal";

export type SignalStrengthInfo = {
  value: number;
  level: SignalStrengthLevel;
  tone: SignalStrengthTone;
  message: string;
};

export const SIGNAL_STRENGTH_TICKS = [
  { value: 0, label: "Weak" },
  { value: 25, label: "Moderate" },
  { value: 50, label: "Good" },
  { value: 75, label: "Strong" },
] as const;

const LEVELS: Array<{
  max: number;
  level: SignalStrengthLevel;
  tone: SignalStrengthTone;
  message: string;
}> = [
  {
    max: 24,
    level: "Weak",
    tone: "rose",
    message: "Signal quality is low. Keep activity steady while it builds.",
  },
  {
    max: 49,
    level: "Moderate",
    tone: "gold",
    message: "Signal quality is developing as activity increases.",
  },
  {
    max: 74,
    level: "Good",
    tone: "brand",
    message: "Signal quality is steady and ready for regular use.",
  },
  {
    max: 100,
    level: "Strong",
    tone: "teal",
    message: "Signal quality is strong across recent activity.",
  },
];

/** Clamps stored values before mapping them to the documented display bands. */
export function signalStrengthInfo(rawValue: number): SignalStrengthInfo {
  const value = Number.isFinite(rawValue) ? Math.min(100, Math.max(0, Math.round(rawValue))) : 0;
  const match = LEVELS.find((level) => value <= level.max) ?? LEVELS[LEVELS.length - 1];
  return { value, level: match.level, tone: match.tone, message: match.message };
}
