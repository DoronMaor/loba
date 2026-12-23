// Most glyphs accompany a named control. Opt in only when artwork stands alone.
export function glyphAccessibility(label?: string) {
  return {
    accessible: !!label,
    accessibilityRole: label ? 'image' as const : undefined,
    accessibilityLabel: label,
    accessibilityElementsHidden: !label,
    importantForAccessibility: label ? 'yes' as const : 'no-hide-descendants' as const,
    'aria-hidden': !label,
    focusable: false,
  };
}
