import { isDevice } from 'expo-device';
import { Linking, Platform } from 'react-native';

/** Only invoked by the confirmed action. Never dial from a simulator or browser. */
export async function openEmergencyPhone(): Promise<'opened' | 'unavailable'> {
  if (!isDevice || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return 'unavailable';
  try {
    await Linking.openURL('tel:911');
    // Opening the OS surface does not prove that a call connected.
    return 'opened';
  } catch {
    return 'unavailable';
  }
}
