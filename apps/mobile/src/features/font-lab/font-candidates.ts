import { useFonts } from "expo-font";

export type FontOption = { id: string; label: string; family?: string };

const system: FontOption = { id: "system", label: "System" };
const varela: FontOption = {
  id: "varela-round",
  label: "Varela Round",
  family: "LobaLabVarelaRound",
};

const assistant: FontOption = { id: "assistant", label: "Assistant", family: "LobaLabAssistant" };
const rubik: FontOption = { id: "rubik", label: "Rubik", family: "LobaLabRubik" };

const bilingual: readonly FontOption[] = [
  { id: "alef", label: "Alef", family: "LobaLabAlef" },
  { id: "bellefair", label: "Bellefair", family: "LobaLabBellefair" },
  { id: "secular-one", label: "Secular One", family: "LobaLabSecularOne" },
  { id: "suez-one", label: "Suez One", family: "LobaLabSuezOne" },
  { id: "amatic-sc", label: "Amatic SC", family: "LobaLabAmaticSC" },
];

export const englishFonts: readonly FontOption[] = [
  system,
  varela,
  assistant,
  rubik,
  ...bilingual,
  { id: "david-libre", label: "David Libre", family: "LobaLabDavidLibre" },
  { id: "dm-serif-text", label: "DM Serif Text", family: "LobaLabDMSerifText" },
];

export const hebrewFonts: readonly FontOption[] = [
  system,
  varela,
  assistant,
  rubik,
  ...bilingual,
  { id: "gveret-levin", label: "Gveret Levin", family: "LobaLabGveretLevin" },
  { id: "david-libre", label: "David Libre", family: "LobaLabDavidLibre" },
];

// Metro requires literal paths. These faces are loaded only by the Font Lab.
const sources = {
  LobaLabAlef: require("../../../assets/fonts/font-lab/Alef-Regular.ttf"),
  LobaLabBellefair: require("../../../assets/fonts/font-lab/Bellefair-Regular.ttf"),
  LobaLabSecularOne: require("../../../assets/fonts/font-lab/SecularOne-Regular.ttf"),
  LobaLabSuezOne: require("../../../assets/fonts/font-lab/SuezOne-Regular.ttf"),
  LobaLabAmaticSC: require("../../../assets/fonts/font-lab/AmaticSC-Regular.ttf"),
  LobaLabGveretLevin: require("../../../assets/fonts/font-lab/GveretLevin-Regular.ttf"),
  LobaLabAssistant: require("../../../assets/fonts/font-lab/Assistant-Regular.ttf"),
  LobaLabRubik: require("../../../assets/fonts/font-lab/Rubik-Regular.ttf"),
  LobaLabVarelaRound: require("../../../assets/fonts/font-lab/VarelaRound-Regular.ttf"),
  LobaLabDMSerifText: require("../../../assets/fonts/font-lab/DMSerifText-Regular.ttf"),
  LobaLabDavidLibre: require("../../../assets/fonts/font-lab/DavidLibre-Regular.ttf"),
};

export function useFontLabFonts(): { ready: boolean; error: Error | null } {
  const [ready, error] = useFonts(sources);
  return { ready, error };
}
