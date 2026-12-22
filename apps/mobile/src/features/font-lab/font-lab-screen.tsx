import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from '@/components/screen';
import { SelectionOption } from '@/components/selection-option';
import { colors, radii, spacing, typography } from '@/theme';
import { englishFonts, hebrewFonts, useFontLabFonts, type FontOption } from './font-candidates';
import { FontLabResults } from './font-lab-results';

import notices from "../../../assets/fonts/font-lab/notices.json";

const samples = {
  english: {
    title: 'English', code: 'EN', heading: 'Next stop: City Hall',
    body: 'Take line 18 toward the city center. Get off at the third stop.',
    detail: 'Line 18  ·  08:45  ·  3 stops',
  },
  hebrew: {
    title: 'עברית', code: 'HE', heading: 'התחנה הבאה: העירייה',
    body: 'עולים על קו 18 לכיוון מרכז העיר ויורדים בתחנה השלישית.',
    detail: 'קו 18  ·  08:45  ·  3 תחנות',
  },
};

function FontSection({ language, options, picked, onPick, ready }: {
  language: keyof typeof samples;
  options: readonly FontOption[];
  picked?: FontOption;
  onPick: (option: FontOption) => void;
  ready: boolean;
}) {
  const sample = samples[language];
  const active = picked && (ready || !picked.family) ? picked : undefined;
  const preview = active ?? options.find(option => !option.family);
  const direction = language === 'hebrew' ? styles.rtl : styles.ltr;
  const draw = [direction, { fontFamily: preview?.family }];
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <Text style={styles.code}>{sample.code}</Text>
        <Text accessibilityRole="header" style={styles.title}>{sample.title}</Text>
      </View>
      <View style={styles.choices}>
        {options.map(option => (
          <SelectionOption key={option.id} selected={active?.id === option.id}
            disabled={!!option.family && !ready} style={styles.option}
            accessibilityLabel={`${language === 'english' ? 'English' : 'Hebrew'}: ${option.label}`}
            onPress={() => onPick(option)}>
            {color => <Text style={[styles.choiceText, { color }]}>{option.label}</Text>}
          </SelectionOption>
        ))}
      </View>
      <View style={styles.sample}>
        <Text style={styles.caption}>{active ? 'YOUR PICK' : 'PREVIEW'} · {preview?.label ?? 'System'}</Text>
        <Text accessibilityLanguage={language === 'hebrew' ? 'he-IL' : 'en'} style={[styles.headline, ...draw]}>{sample.heading}</Text>
        <Text accessibilityLanguage={language === 'hebrew' ? 'he-IL' : 'en'} style={[styles.body, ...draw]}>{sample.body}</Text>
        <View style={styles.rule} />
        <Text accessibilityLanguage={language === 'hebrew' ? 'he-IL' : 'en'} style={[styles.detail, ...draw]}>{sample.detail}</Text>
      </View>
    </View>
  );
}

export function FontLabScreen() {
  const { ready, error } = useFontLabFonts();
  const [english, setEnglish] = useState<FontOption>();
  const [hebrew, setHebrew] = useState<FontOption>();
  const [showLicenses, setShowLicenses] = useState(false);
  const loaded = ready && !error;
  return (
    <Screen title="Font Lab" subtitle="Compare your system font with Google Fonts. Pick one for each language. Only the samples change.">
      {!loaded && <Text accessibilityLiveRegion="polite" style={styles.notice}>
        {error ? 'The extra fonts couldn’t load. You can still try the system font.' : 'Loading the extra fonts…'}
      </Text>}
      <FontSection language="english" options={englishFonts} picked={english} onPick={setEnglish} ready={loaded} />
      <FontSection language="hebrew" options={hebrewFonts} picked={hebrew} onPick={setHebrew} ready={loaded} />
      <FontLabResults english={(!english?.family || loaded) ? english?.label : undefined}
        hebrew={(!hebrew?.family || loaded) ? hebrew?.label : undefined} />
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showLicenses }} onPress={() => setShowLicenses(!showLicenses)}>
        <Text style={styles.notice}>Font licenses</Text>
      </Pressable>
      {showLicenses && Object.entries(notices).map(([name, notice]) => <Text key={name} selectable>{name}{'\n'}{notice}</Text>)}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm, marginTop: spacing.xs },
  sectionHeading: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  title: typography.sectionTitle,
  code: { ...typography.eyebrow, color: colors.ink, backgroundColor: colors.surfaceMuted, paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs, borderRadius: radii.sm, overflow: 'hidden' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  option: { borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, maxWidth: '100%' },
  choiceText: { ...typography.body, textAlign: 'center', flexShrink: 1 },
  sample: { borderRadius: radii.lg, borderWidth: 1, borderColor: colors.borderSoft, padding: spacing.lg,
    backgroundColor: colors.surface, gap: spacing.sm },
  caption: { ...typography.eyebrow, color: colors.inkMuted },
  headline: { fontSize: 26, color: colors.ink },
  body: { fontSize: 16, color: colors.ink },
  detail: { fontSize: 14, color: colors.inkMuted },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  rtl: { textAlign: 'right', writingDirection: 'rtl' },
  ltr: { textAlign: 'left', writingDirection: 'ltr' },
  notice: typography.description,
});
