import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

export function ErrorNotice({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.box}>
      <Ionicons name="alert-circle-outline" size={21} color="#a34631" />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    alignSelf: 'stretch',
    gap: 10,
    padding: 14,
    marginVertical: 8,
    borderRadius: 16,
    backgroundColor: '#fff2e9',
    borderColor: '#edcbbb',
    borderWidth: 1,
  },
  text: { flex: 1, color: '#813720', fontSize: 14, lineHeight: 21, fontWeight: '500' },
});
