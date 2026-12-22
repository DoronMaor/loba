import { useFonts } from "expo-font";

export type FontOption = { id: string; label: string; family?: string };

const system: FontOption = { id: "system", label: "System" };
const faces = {
  Alef: { id: "alef", label: "Alef", family: "LobaLabAlef" },
  Arimo: { id: "arimo", label: "Arimo", family: "LobaLabArimo" },
  Assistant: { id: "assistant", label: "Assistant", family: "LobaLabAssistant" },
  DMSans: { id: "dm-sans", label: "DM Sans", family: "LobaLabDMSans" },
  Heebo: { id: "heebo", label: "Heebo", family: "LobaLabHeebo" },
  IBMPlexSansHebrew: { id: "ibm-plex-sans-hebrew", label: "IBM Plex Sans Hebrew", family: "LobaLabIBMPlexSansHebrew" },
  Inter: { id: "inter", label: "Inter", family: "LobaLabInter" },
  Manrope: { id: "manrope", label: "Manrope", family: "LobaLabManrope" },
  MiriamLibre: { id: "miriam-libre", label: "Miriam Libre", family: "LobaLabMiriamLibre" },
  NotoSansHebrew: { id: "noto-sans-hebrew", label: "Noto Sans Hebrew", family: "LobaLabNotoSansHebrew" },
  OpenSans: { id: "open-sans", label: "Open Sans", family: "LobaLabOpenSans" },
  Rubik: { id: "rubik", label: "Rubik", family: "LobaLabRubik" },
  VarelaRound: { id: "varela-round", label: "Varela Round", family: "LobaLabVarelaRound" },
  WorkSans: { id: "work-sans", label: "Work Sans", family: "LobaLabWorkSans" },
};

export const englishFonts: readonly FontOption[] = [
  system,
  faces.Inter,
  faces.DMSans,
  faces.Manrope,
  faces.WorkSans,
  faces.OpenSans,
  faces.Heebo,
  faces.Arimo,
  faces.Assistant,
  faces.Rubik,
  faces.Alef,
];

export const hebrewFonts: readonly FontOption[] = [
  system,
  faces.Heebo,
  faces.NotoSansHebrew,
  faces.IBMPlexSansHebrew,
  faces.Assistant,
  faces.Rubik,
  faces.OpenSans,
  faces.Arimo,
  faces.Alef,
  faces.MiriamLibre,
  faces.VarelaRound,
];

// Static assets: browsing and previews work offline.
const sources = {
  LobaLabAlef: require("../../../assets/fonts/font-lab/Alef-Regular.ttf"),
  LobaLabArimo: require("../../../assets/fonts/font-lab/Arimo-Regular.ttf"),
  LobaLabAssistant: require("../../../assets/fonts/font-lab/Assistant-Regular.ttf"),
  LobaLabDMSans: require("../../../assets/fonts/font-lab/DMSans-Regular.ttf"),
  LobaLabHeebo: require("../../../assets/fonts/font-lab/Heebo-Regular.ttf"),
  LobaLabIBMPlexSansHebrew: require("../../../assets/fonts/font-lab/IBMPlexSansHebrew-Regular.ttf"),
  LobaLabInter: require("../../../assets/fonts/font-lab/Inter-Regular.ttf"),
  LobaLabManrope: require("../../../assets/fonts/font-lab/Manrope-Regular.ttf"),
  LobaLabMiriamLibre: require("../../../assets/fonts/font-lab/MiriamLibre-Regular.ttf"),
  LobaLabNotoSansHebrew: require("../../../assets/fonts/font-lab/NotoSansHebrew-Regular.ttf"),
  LobaLabOpenSans: require("../../../assets/fonts/font-lab/OpenSans-Regular.ttf"),
  LobaLabRubik: require("../../../assets/fonts/font-lab/Rubik-Regular.ttf"),
  LobaLabVarelaRound: require("../../../assets/fonts/font-lab/VarelaRound-Regular.ttf"),
  LobaLabWorkSans: require("../../../assets/fonts/font-lab/WorkSans-Regular.ttf"),
};

export function useFontLabFonts(): { ready: boolean; error: Error | null } {
  const [ready, error] = useFonts(sources);
  return { ready, error };
}
