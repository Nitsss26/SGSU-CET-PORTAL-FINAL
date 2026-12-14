/**
 * The one place difficulty colours are defined: Easy = green, Medium = yellow, Hard = red.
 * Medium is never orange (orange is the SGSU accent colour).
 */
export const DIFFICULTY_CLASSES = {
  Easy: { text: "text-diff-easy-foreground", solid: "bg-diff-easy", badge: "bg-diff-easy-soft text-diff-easy-foreground border border-diff-easy/30", ring: "ring-diff-easy/50" },
  Medium: { text: "text-diff-medium-foreground", solid: "bg-diff-medium", badge: "bg-diff-medium-soft text-diff-medium-foreground border border-diff-medium/50", ring: "ring-diff-medium/60" },
  Hard: { text: "text-diff-hard-foreground", solid: "bg-diff-hard", badge: "bg-diff-hard-soft text-diff-hard-foreground border border-diff-hard/30", ring: "ring-diff-hard/50" },
} as const;

export type DifficultyName = keyof typeof DIFFICULTY_CLASSES;
export const isDifficulty = (d: unknown): d is DifficultyName => d === "Easy" || d === "Medium" || d === "Hard";
export const difficultyClasses = (d: string) => (isDifficulty(d) ? DIFFICULTY_CLASSES[d] : null);
