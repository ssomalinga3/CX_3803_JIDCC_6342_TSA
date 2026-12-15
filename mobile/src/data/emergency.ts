import type { LocationObject } from 'expo-location';
import { LOCATION_FRESHNESS_MS, type LocationStatus } from '@/hooks/use-map-location';

/** Display-only freshness; never infer an address, safe route or dispatch location. */
export function emergencyCoordinates(
  status: LocationStatus,
  fix?: LocationObject,
  now = Date.now(),
) {
  if (status !== 'ready' || !fix) return undefined;
  const { latitude, longitude, accuracy } = fix.coords;
  const age = now - fix.timestamp;
  if (
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    !Number.isFinite(age) ||
    age < -5000 ||
    age >= LOCATION_FRESHNESS_MS ||
    (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0))
  )
    return undefined;
  return {
    text: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
    accuracy:
      accuracy === null ? 'Accuracy unavailable' : `Reported accuracy ±${Math.ceil(accuracy)} m`,
    timestamp: fix.timestamp,
    ageSeconds: Math.floor(Math.max(0, age) / 1000),
  };
}

export const emergencyLocationMessages: Record<LocationStatus, string> = {
  off: 'Location is off. You can call without enabling location.',
  requesting: 'Checking location permission…',
  searching: 'Waiting for a current GPS fix…',
  ready: 'A current location fix is not available.',
  stale: 'The last location fix has expired. No current coordinates are shown.',
  denied: 'Location permission was denied. Calling remains available.',
  blocked: 'Location permission is blocked. You can allow it in Settings.',
  'services-disabled': 'Device location services are off. You can enable them in Settings.',
  unavailable: 'GPS could not determine your location. You can retry or call without it.',
};
