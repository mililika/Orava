// Text and text input in the app's typeface. Use these instead of React Native's own, so every
// word is set in the same font. The font is loaded by public/index.html (web only); elsewhere the
// system font stands in.

import type { ComponentProps } from 'react';
import {
  Platform,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type TextProps,
} from 'react-native';

export function Text({ style, ...props }: TextProps) {
  return <RNText {...props} style={[s.font, style]} />;
}

export function TextInput({ style, ...props }: ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...props} style={[s.font, style]} />;
}

const s = StyleSheet.create({
  font: {
    fontFamily: Platform.OS === 'web' ? '"Public Sans", system-ui, sans-serif' : undefined,
  },
});
