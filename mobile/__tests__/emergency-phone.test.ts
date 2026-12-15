import { Linking, Platform } from 'react-native';
import { openEmergencyPhone } from '@/data/emergency-phone';

jest.mock('expo-device', () => ({ isDevice: false }));
const device = jest.requireMock('expo-device');
// Every branch is mocked: this suite must never invoke an actual phone application.
beforeEach(() => {
  device.isDevice = false;
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => jest.restoreAllMocks());
test('simulators never invoke a telephone URI', async () => {
  expect(await openEmergencyPhone()).toBe('unavailable');
  expect(Linking.openURL).not.toHaveBeenCalled();
});
test('physical native phone handoff uses only the fixed 911 URI, with no location', async () => {
  device.isDevice = true;
  jest.replaceProperty(Platform, 'OS', 'ios');
  expect(await openEmergencyPhone()).toBe('opened');
  expect(Linking.openURL).toHaveBeenCalledWith('tel:911');
});
test('phone handoff failures are redacted and browsers never dial', async () => {
  device.isDevice = true;
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error('native failure'));
  expect(await openEmergencyPhone()).toBe('unavailable');
  jest.mocked(Linking.openURL).mockClear();
  jest.replaceProperty(Platform, 'OS', 'web');
  expect(await openEmergencyPhone()).toBe('unavailable');
  expect(Linking.openURL).not.toHaveBeenCalled();
});
