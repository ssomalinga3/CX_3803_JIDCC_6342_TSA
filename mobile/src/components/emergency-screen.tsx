Warning: prettier was declared with const; use let for reassignable variables.
Warning: ts was declared with const; use let for reassignable variables.
Warning: estree was declared with const; use let for reassignable variables.
Warning: input was declared with const; use let for reassignable variables.
Warning: formatted was declared with const; use let for reassignable variables.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMapLocation } from '@/hooks/use-map-location';
import { emergencyCoordinates, emergencyLocationMessages } from '@/data/emergency';
import { openEmergencyPhone } from '@/data/emergency-phone';

type Step = 'hub' | 'exact' | 'confirm' | 'handoff';
const palette = {
  background: '#f2f2f7',
  surface: '#fff',
  border: '#e5e5ea',
  text: '#000',
  secondary: '#3c3c43',
  blue: '#007aff',
  warning: '#ff9500',
  error: '#ff3b30',
  errorSurface: '#ff3b301f',
};

export function EmergencyScreen() {
  const insets = useSafeAreaInsets();
  const location = useMapLocation();
  const { disable } = location;
  const [step, setStep] = useState<Step>('hub');
  const [phone, setPhone] = useState<'idle' | 'opening' | 'opened' | 'unavailable'>('idle');
  const [settingsError, setSettingsError] = useState(false);
  const [, tick] = useState(0);
  const active = useRef(true),
    opening = useRef(false),
    operation = useRef(0);
  const go = useCallback((next: Step) => {
    operation.current += 1;
    opening.current = false;
    setStep(next);
  }, []);
  const coordinates = emergencyCoordinates(location.status, location.fix);
  const locating = location.status === 'requesting' || location.status === 'searching';
  useEffect(() => {
    if (location.status !== 'ready') return;
    const timer = setInterval(() => tick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [location.status]);
  useFocusEffect(
    useCallback(() => {
      active.current = true;
      return () => {
        disable();
        active.current = false;
        operation.current += 1;
        opening.current = false;
        go('hub');
        setPhone('idle');
      };
    }, [go, disable]),
  );
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        if (step === 'hub') return false;
        go('hub');
        return true;
      });
      return () => listener.remove();
    }, [step, go]),
  );

  function confirmCall() {
    setPhone('idle');
    go('confirm');
  }
  async function continueToPhone() {
    if (opening.current || step !== 'confirm') return;
    opening.current = true;
    const generation = ++operation.current;
    setPhone('opening');
    const result = await openEmergencyPhone();
    if (active.current && generation === operation.current) {
      setPhone(result);
      setStep('handoff');
      opening.current = false;
    }
  }
  function card(title: string, children: ReactNode) {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          {title}
        </Text>
        {children}
      </View>
    );
  }
  const title =
    step === 'hub'
      ? 'Emergency help'
      : step === 'exact'
        ? coordinates || locating
          ? 'Exact location'
          : 'Location unavailable'
        : step === 'confirm'
          ? 'Confirm 911 call'
          : 'Phone handoff';
  const locationDetails = (
    <>
      {coordinates ? (
        <>
          <Text selectable style={step === 'exact' ? styles.coordinates : styles.value}>
            {coordinates.text}
          </Text>
          <Text style={styles.footnote}>{coordinates.accuracy}</Text>
          <Text style={styles.footnote}>
            Updated {coordinates.ageSeconds} seconds ago ·{' '}
            {new Date(coordinates.timestamp).toLocaleTimeString()}
          </Text>
        </>
      ) : (
        <Text style={styles.body}>{emergencyLocationMessages[location.status]}</Text>
      )}
      <Text style={styles.footnote}>
        Coordinates stay on this device. Nothing is sent by this screen.
      </Text>
    </>
  );

  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={step === 'hub' ? 'Back to Map' : 'Back to Emergency help'}
          onPress={() => (step === 'hub' ? router.replace('/') : go('hub'))}
          style={styles.back}
        >
          <Text style={styles.link}>{step === 'hub' ? '‹ Map' : '‹ Emergency'}</Text>
        </Pressable>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.title}>
          {title}
        </Text>
        {step === 'hub' && (
          <>
            <View style={styles.warning}>
              <Text style={styles.body}>
                Opening this screen did not contact emergency services.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Call 911"
              onPress={confirmCall}
              style={({ pressed }) => [styles.call, pressed && styles.pressed]}
            >
              <Text style={styles.title}>Call 911</Text>
              <Text style={styles.body}>Primary emergency action</Text>
            </Pressable>
            {card('Your current location', locationDetails)}
            <View style={styles.spacer} />
            <EmergencyButton label="View exact location" onPress={() => go('exact')} secondary />
          </>
        )}
        {step === 'exact' && (
          <>
            {!coordinates && !locating && location.status !== 'off' && (
              <View style={styles.failure}>
                <Text
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  style={styles.heading}
                >
                  Unable to determine current location
                </Text>
                <Text style={styles.body}>
                  No location data was sent. GPS availability is separate from internet
                  connectivity.
                </Text>
              </View>
            )}
            {card('Coordinates', locationDetails)}
            <View style={styles.spacer} />
            <EmergencyButton
              label={
                locating
                  ? 'Finding location…'
                  : coordinates
                    ? 'Refresh location'
                    : 'Use my location'
              }
              onPress={location.enable}
              disabled={locating}
              busy={locating}
            />
            {(location.status === 'blocked' || location.status === 'services-disabled') && (
              <EmergencyButton
                label="Open Settings"
                secondary
                onPress={() => {
                  setSettingsError(false);
                  void Linking.openSettings().catch(() => setSettingsError(true));
                }}
              />
            )}
            {settingsError && (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.body}>
                Settings could not be opened. Open your device settings manually.
              </Text>
            )}
            {location.status !== 'off' && (
              <EmergencyButton label="Turn location off" onPress={location.disable} secondary />
            )}
            <EmergencyButton label="Call 911" onPress={confirmCall} secondary />
          </>
        )}
        {step === 'confirm' && (
          <>
            <View style={styles.warning}>
              <Text
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                style={styles.title}
              >
                Continue to your phone?
              </Text>
              <Text style={styles.body}>
                Continue to the phone to call 911. This screen has not placed a call.
              </Text>
              {coordinates && (
                <Text selectable style={styles.body}>
                  Coordinates to read aloud: {coordinates.text}. {coordinates.accuracy}.
                </Text>
              )}
              <Text style={styles.body}>
                You can call without location permission or a GPS fix.
              </Text>
            </View>
            <View style={styles.spacer} />
            <EmergencyButton
              label="Continue to phone"
              onPress={() => {
                void continueToPhone();
              }}
              disabled={phone === 'opening'}
              busy={phone === 'opening'}
            />
            <EmergencyButton
              label="Cancel"
              onPress={() => go('hub')}
              secondary
              disabled={phone === 'opening'}
            />
          </>
        )}
        {step === 'handoff' && (
          <>
            {card(
              '911',
              <>
                <Text
                  accessibilityRole="header"
                  accessibilityLiveRegion="polite"
                  style={styles.value}
                >
                  {phone === 'opened' ? 'Phone handoff requested' : 'Phone unavailable'}
                </Text>
                <Text
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  style={styles.body}
                >
                  {phone === 'opened'
                    ? 'The phone was opened. This app cannot confirm whether a call connected.'
                    : 'This device could not open an emergency call. Simulators and browsers cannot place calls from this app. Use a phone to dial 911.'}
                </Text>
                <Text style={styles.body}>
                  Call availability depends on your phone and network. This app does not send your
                  location or dispatch help.
                </Text>
              </>,
            )}
            <View style={styles.spacer} />
            <EmergencyButton label="Return to Emergency help" onPress={() => go('hub')} />
            <EmergencyButton label="Back to Map" onPress={() => router.replace('/')} secondary />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function EmergencyButton({
  label,
  onPress,
  secondary = false,
  disabled = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  content: { padding: 16, gap: 20, flexGrow: 1 },
  spacer: { flexGrow: 1 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { fontSize: 17, color: palette.blue },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', color: palette.text, flexShrink: 1 },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '600', color: palette.text },
  body: { fontSize: 15, lineHeight: 20, color: palette.text },
  value: { fontSize: 20, lineHeight: 26, fontWeight: '600', color: palette.text },
  coordinates: { fontSize: 28, lineHeight: 36, fontWeight: '700', color: palette.text },
  footnote: { fontSize: 13, lineHeight: 18, color: palette.secondary },
  warning: { padding: 16, gap: 8, backgroundColor: palette.warning, borderRadius: 14 },
  call: {
    padding: 16,
    minHeight: 92,
    backgroundColor: palette.warning,
    borderRadius: 14,
    alignItems: 'center',
    gap: 8,
  },
  card: {
    padding: 16,
    gap: 8,
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 14,
  },
  failure: {
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: palette.error,
    backgroundColor: palette.errorSurface,
    borderRadius: 14,
  },
  button: {
    minHeight: 50,
    padding: 14,
    borderRadius: 14,
    backgroundColor: palette.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButton: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.blue },
  buttonText: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    color: palette.surface,
    textAlign: 'center',
  },
  secondaryButtonText: { color: palette.blue },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.6 },
});
