import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radius } from '../theme';
interface Props extends TextInputProps {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  suffix?: string;
}
export function GlassInput({ label, icon, suffix, style, multiline, secureTextEntry, ...rest }: Props) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.field,
          multiline && { height: undefined, minHeight: 110, alignItems: 'flex-start', paddingVertical: 14 },
          focused && styles.focused,
        ]}
      >
        {icon ? <Ionicons name={icon} size={18} color={colors.textSecondary} /> : null}
        <TextInput
          accessibilityLabel={label || rest.placeholder}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          multiline={multiline}
          secureTextEntry={!!secureTextEntry && !passwordVisible}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[styles.input, multiline && { textAlignVertical: 'top' }, style]}
          {...rest}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? 'Скрыть пароль' : 'Показать пароль'}
            onPress={() => setPasswordVisible((v) => !v)}
            hitSlop={10}
          >
            <Ionicons
              name={passwordVisible ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={colors.textTertiary}
            />
          </Pressable>
        ) : null}
        {suffix ? <Text style={styles.suffix}>{suffix}</Text> : null}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  label: { color: colors.textSecondary, fontSize: 13, fontWeight: '500', marginLeft: 4 },
  field: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
  },
  focused: { borderColor: colors.accent, backgroundColor: colors.bgElevated },
  input: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 0 },
  suffix: { color: colors.textSecondary, fontSize: 15, fontWeight: '500' },
});
