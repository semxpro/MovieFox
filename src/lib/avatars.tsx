export type PresetAvatar = {
  id: string;
  label: string;
  emoji: string;
  from: string;
  to: string;
};

/** Five built-in account logos. Always available; switching is one click and stored on the profile. */
export const PRESET_AVATARS: PresetAvatar[] = [
  { id: "fox", label: "Fox", emoji: "🦊", from: "#ff8a3d", to: "#ff3d6e" },
  { id: "panda", label: "Panda", emoji: "🐼", from: "#e2e8f0", to: "#64748b" },
  { id: "tiger", label: "Tiger", emoji: "🐯", from: "#fbbf24", to: "#f97316" },
  { id: "owl", label: "Owl", emoji: "🦉", from: "#a78bfa", to: "#6d28d9" },
  { id: "dragon", label: "Dragon", emoji: "🐲", from: "#34d399", to: "#0ea5e9" },
];

export function resolvePreset(id: string | null | undefined): PresetAvatar {
  return PRESET_AVATARS.find((a) => a.id === id) ?? PRESET_AVATARS[0];
}
