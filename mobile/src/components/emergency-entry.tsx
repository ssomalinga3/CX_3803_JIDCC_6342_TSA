import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

export function EmergencyEntry() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open Emergency help"
      onPress={() => router.push('/emergency')}
      style={styles.button}
    >
      <Text style={styles.text}>Emergency help</Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
  },
  text: { fontSize: 17, color: '#007aff', fontWeight: '600' },
});
