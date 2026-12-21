import { useFonts } from "expo-font";

export type FontOption = { id: string; label: string; family?: string };

const system: FontOption = { id: "system", label: "System" };
const varela: FontOption = {
  id: "varela-round",
  label: "Varela Round",
  family: "LobaLabVarelaRound",
};

export const englishFonts: readonly FontOption[] = [
  system,
  varela,
  { id: "dm-serif-text", label: "DM Serif Text", family: "LobaLabDMSerifText" },
];

export const hebrewFonts: readonly FontOption[] = [
  system,
  varela,
  { id: "david-libre", label: "David Libre", family: "LobaLabDavidLibre" },
];

// Metro requires literal paths. These faces are loaded only by the Font Lab.
const sources = {
  LobaLabVarelaRound: require("../../../assets/fonts/font-lab/VarelaRound-Regular.ttf"),
  LobaLabDMSerifText: require("../../../assets/fonts/font-lab/DMSerifText-Regular.ttf"),
  LobaLabDavidLibre: require("../../../assets/fonts/font-lab/DavidLibre-Regular.ttf"),
};

export function useFontLabFonts(): { ready: boolean; error: Error | null } {
  const [ready, error] = useFonts(sources);
  return { ready, error };
}
