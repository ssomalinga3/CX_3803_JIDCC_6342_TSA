import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { EmergencyScreen } from '@/components/emergency-screen';
import { EmergencyEntry } from '@/components/emergency-entry';
import { emergencyCoordinates } from '@/data/emergency';
import { openEmergencyPhone } from '@/data/emergency-phone';

jest.mock('@/data/emergency-phone', () => ({ openEmergencyPhone: jest.fn() }));
const phone = jest.mocked(openEmergencyPhone);
const { mockFocusState } = jest.requireMock('expo-router');
const permission = jest.mocked(Location.getForegroundPermissionsAsync);
const request = jest.mocked(Location.requestForegroundPermissionsAsync);
const watch = jest.mocked(Location.watchPositionAsync);
const granted = { granted: true, canAskAgain: true, status: 'granted', expires: 'never' } as const;
let update: Location.LocationCallback;
let remove: jest.Mock;
const fix = (timestamp = Date.now(), accuracy: number | null = 8): Location.LocationObject => ({
  timestamp,
  coords: {
    latitude: 1,
    longitude: 2,
    accuracy,
    altitude: null,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
  },
});
const press = async (name: string) => fireEvent.press(screen.getByRole('button', { name }));
async function locate() {
  await press('View exact location');
  await press('Use my location');
  await waitFor(() => expect(watch).toHaveBeenCalledTimes(1));
  await act(() => update(fix()));
}
beforeEach(() => {
  jest.clearAllMocks();
  mockFocusState.focused = true;
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  permission.mockResolvedValue(granted as Location.LocationPermissionResponse);
  request.mockResolvedValue(granted as Location.LocationPermissionResponse);
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(true);
  remove = jest.fn();
  watch.mockImplementation(async (_options, callback) => {
    update = callback;
    return { remove };
  });
  phone.mockResolvedValue('unavailable');
});
afterEach(() => {
  mockFocusState.focused = true;
  jest.useRealTimers();
});

test('opening the Hub and confirming a call never requires GPS; cancel does not hand off', async () => {
  await render(<EmergencyScreen />);
  expect(screen.getByText('Emergency help')).toBeOnTheScreen();
  expect(permission).not.toHaveBeenCalled();
  expect(watch).not.toHaveBeenCalled();
  expect(phone).not.toHaveBeenCalled();
  await press('Call 911');
  expect(screen.getByText('Confirm 911 call')).toBeOnTheScreen();
  await press('Cancel');
  expect(phone).not.toHaveBeenCalled();
  await press('Call 911');
  await press('Continue to phone');
  expect(phone).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Phone unavailable')).toBeOnTheScreen();
  expect(permission).not.toHaveBeenCalled();
});

test('repeat confirmation taps coalesce and a handoff never claims a connected call', async () => {
  let complete!: (result: 'opened') => void;
  phone.mockReturnValueOnce(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  await render(<EmergencyScreen />);
  await press('Call 911');
  await press('Continue to phone');
  await press('Continue to phone');
  expect(phone).toHaveBeenCalledTimes(1);
  await act(() => complete('opened'));
  expect(screen.getByText('Phone handoff requested')).toBeOnTheScreen();
  expect(
    screen.getByText('The phone was opened. This app cannot confirm whether a call connected.'),
  ).toBeOnTheScreen();
});

test('a late handoff result cannot replace navigation away from confirmation', async () => {
  let complete!: (result: 'opened') => void;
  phone.mockReturnValueOnce(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  await render(<EmergencyScreen />);
  await press('Call 911');
  await press('Continue to phone');
  await press('Back to Emergency help');
  await act(() => complete('opened'));
  expect(screen.getByText('Emergency help')).toBeOnTheScreen();
  expect(screen.queryByText('Phone handoff requested')).not.toBeOnTheScreen();
});

test('coordinates require explicit permission, include reported accuracy, and expire', async () => {
  jest.useFakeTimers();
  await render(<EmergencyScreen />);
  await locate();
  expect(screen.getByText('1.00000, 2.00000')).toBeOnTheScreen();
  expect(screen.getByText('Reported accuracy ±8 m')).toBeOnTheScreen();
  expect(phone).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(30_001));
  expect(screen.queryByText('1.00000, 2.00000')).not.toBeOnTheScreen();
  expect(
    screen.getByText('The last location fix has expired. No current coordinates are shown.'),
  ).toBeOnTheScreen();
  await press('Call 911');
  expect(screen.getByRole('button', { name: 'Continue to phone' })).toBeEnabled();
});

test('denied location keeps the call path available without invented coordinates', async () => {
  permission.mockResolvedValue({
    ...granted,
    granted: false,
    status: 'denied',
  } as Location.LocationPermissionResponse);
  request.mockResolvedValue({
    ...granted,
    granted: false,
    status: 'denied',
  } as Location.LocationPermissionResponse);
  await render(<EmergencyScreen />);
  await press('View exact location');
  await press('Use my location');
  expect(
    await screen.findByText('Location permission was denied. Calling remains available.'),
  ).toBeOnTheScreen();
  expect(watch).not.toHaveBeenCalled();
  await press('Call 911');
  expect(screen.getByText('Confirm 911 call')).toBeOnTheScreen();
});

test('disabled services use a separate fallback and do not request permission', async () => {
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValue(false);
  await render(<EmergencyScreen />);
  await press('View exact location');
  await press('Use my location');
  expect(
    await screen.findByText('Device location services are off. You can enable them in Settings.'),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Open Settings' })).toBeEnabled();
  expect(permission).not.toHaveBeenCalled();
  expect(watch).not.toHaveBeenCalled();
});

test('leaving the Emergency tab stops GPS and clears displayed fixes and confirmation', async () => {
  const view = await render(<EmergencyScreen />);
  await locate();
  mockFocusState.focused = false;
  await view.rerender(<EmergencyScreen />);
  expect(remove).toHaveBeenCalled();
  expect(screen.queryByText('1.00000, 2.00000')).not.toBeOnTheScreen();
  expect(phone).not.toHaveBeenCalled();
  mockFocusState.focused = true;
  await view.rerender(<EmergencyScreen />);
  expect(
    screen.getByText('Location is off. You can call without enabling location.'),
  ).toBeOnTheScreen();
  expect(watch).toHaveBeenCalledTimes(1);
});

test('coordinate validation rejects expired, nonfinite and invalid fixes and handles absent accuracy', () => {
  const now = Date.now();
  expect(emergencyCoordinates('ready', fix(now, null), now)?.accuracy).toBe('Accuracy unavailable');
  for (const bad of [
    fix(now - 30_000),
    fix(now + 6000),
    { ...fix(now), timestamp: NaN },
    { ...fix(now), coords: { ...fix(now).coords, latitude: 91 } },
    fix(now, -1),
  ]) {
    expect(emergencyCoordinates('ready', bad, now)).toBeUndefined();
  }
  expect(emergencyCoordinates('off', fix(now), now)).toBeUndefined();
});

test('stack-screen emergency shortcut opens the shared Emergency tab', async () => {
  await render(<EmergencyEntry />);
  await press('Open Emergency help');
  expect(router.push).toHaveBeenCalledWith('/emergency');
});

test('state headings are exposed as live regions for Android accessibility services', async () => {
  await render(<EmergencyScreen />);
  expect(screen.getByText('Emergency help').props.accessibilityLiveRegion).toBe('polite');
  await press('Call 911');
  expect(screen.getByText('Confirm 911 call').props.accessibilityLiveRegion).toBe('polite');
  await press('Continue to phone');
  await waitFor(() => expect(screen.getByText('Phone unavailable')).toBeOnTheScreen());
  expect(screen.getByText('Phone unavailable').props.accessibilityLiveRegion).toBe('polite');
});
