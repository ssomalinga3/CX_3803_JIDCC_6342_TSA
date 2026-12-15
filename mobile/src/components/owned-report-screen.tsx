import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadReportHistory } from '@/data/report-history-storage';
import {
  acceptedReportHistory,
  loadOwnedReport,
  loadReportPhoto,
  type OwnedReportDetail,
  type ReportHistoryEntry,
} from '@/data/report-history';
import { useReportDraft } from '@/hooks/report-draft-context';
import { useTheme } from '@/hooks/use-theme';
import { EmergencyEntry } from '@/components/emergency-entry';
import { ReportFailure, SUBMISSION_UUID } from '@/data/reporting';
import { historyStyles as styles } from './report-history-screen';

const deliveryLabels = {
  pending: 'Waiting to send',
  sending: 'Sending',
  delivered: 'Accepted by email provider',
  uncertain: 'Delivery could not be confirmed',
  failed: 'Delivery failed',
};

export function PrivateReportPhoto({
  entry,
  position,
}: {
  entry: ReportHistoryEntry;
  position: number;
}) {
  const [revision, setRevision] = useState(0);
  return (
    <ReportPhotoGrant
      key={`${entry.apiUrl}-${entry.receipt.observation_id}-${position}-${revision}`}
      entry={entry}
      position={position}
      reload={() => setRevision((n) => n + 1)}
    />
  );
}

function ReportPhotoGrant({
  entry,
  position,
  reload,
}: {
  entry: ReportHistoryEntry;
  position: number;
  reload: () => void;
}) {
  const [url, setUrl] = useState<string>(),
    [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let visible = true;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const timeout = setTimeout(() => controller.abort(), 15_000);
    void loadReportPhoto(entry, position, controller.signal)
      .then((download) => {
        if (!visible || controller.signal.aborted) return;
        setUrl(download.url);
        expiry = setTimeout(
          () => {
            setUrl(undefined);
            setError('Photo access expired. Reload to view it again.');
          },
          Math.max(0, Date.parse(download.expires_at) - Date.now()),
        );
      })
      .catch(() => {
        if (visible && !controller.signal.aborted)
          setError('Photo unavailable. Reconnect or reload to try again.');
      })
      .finally(() => {
        clearTimeout(timeout);
        if (visible && controller.signal.aborted) setError('Photo could not be loaded. Try again.');
      });
    return () => {
      visible = false;
      controller.abort();
      clearTimeout(timeout);
      clearTimeout(expiry);
    };
  }, [entry, position]);
  return (
    <View style={{ gap: 8 }}>
      {url ? (
        <Image
          source={{ uri: url }}
          accessibilityLabel={`Report photo ${position + 1}`}
          cachePolicy="none"
          contentFit="contain"
          style={local.photo}
          onError={() => {
            setUrl(undefined);
            setError('Photo could not be loaded. Reload to try again.');
          }}
        />
      ) : !error ? (
        <ActivityIndicator accessibilityLabel={`Loading report photo ${position + 1}`} />
      ) : null}
      {!!error && (
        <>
          <Text style={styles.description}>{error}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Reload photo ${position + 1}`}
            onPress={reload}
            style={styles.back}
          >
            <Text style={styles.link}>Reload photo {position + 1}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

export function OwnedReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useTheme(),
    insets = useSafeAreaInsets(),
    draft = useReportDraft();
  const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '';
  const [entry, setEntry] = useState<ReportHistoryEntry>(),
    [detail, setDetail] = useState<OwnedReportDetail>();
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  const [active, setActive] = useState(
    AppState.currentState === 'active' || AppState.currentState === null,
  );
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => listener.remove();
  }, []);
  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      let visible = true;
      const timeout = setTimeout(() => controller.abort(), 15_000);
      setEntry(undefined);
      setDetail(undefined);
      setError('');
      setLoading(true);
      if (!active) {
        setLoading(false);
        return () => {
          controller.abort();
          clearTimeout(timeout);
        };
      }
      void (async () => {
        if (typeof id !== 'string' || !SUBMISSION_UUID.test(id))
          throw new ReportFailure('OWNERSHIP', 'This report is not saved on this device.');
        const saved = await loadReportHistory(apiUrl);
        let selected = saved.find((item) => item.receipt.observation_id === id);
        if (!selected && draft.receipt?.observation_id === id)
          selected =
            draft.historyEntry ??
            acceptedReportHistory(apiUrl, draft.receipt, draft.prepared, draft.options);
        if (!selected)
          throw new ReportFailure('OWNERSHIP', 'This report is not saved on this device.');
        if (!visible) return;
        setEntry(selected);
        const report = await loadOwnedReport(selected, controller.signal);
        if (visible && !controller.signal.aborted) setDetail(report);
      })()
        .catch((failure) => {
          if (visible)
            setError(
              failure instanceof ReportFailure
                ? failure.message
                : 'This report could not be loaded. Try again.',
            );
        })
        .finally(() => {
          clearTimeout(timeout);
          if (visible) {
            setLoading(false);
            if (controller.signal.aborted)
              setError('The report could not be refreshed. Try again when connected.');
          }
        });
      return () => {
        visible = false;
        controller.abort();
        clearTimeout(timeout);
        setDetail(undefined);
      };
      // The retained receipt is only a fallback for an interrupted local history write.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [apiUrl, id, revision, active]),
  );
  const current = entry?.receipt.observation_id === id ? entry : undefined;
  const live = detail?.observation_id === id ? detail : undefined;
  const report = current?.report;
  const location = live?.location ?? report?.location;
  const reason = live?.location_unavailable_reason ?? report?.location_unavailable_reason;
  const locationText = location
    ? `${location.coordinates[1].toFixed(5)}, ${location.coordinates[0].toFixed(5)}`
    : reason === 'permission_denied'
      ? 'Location permission denied · no coordinates included'
      : reason === 'unavailable'
        ? 'Location unavailable · no coordinates included'
        : 'Location not shared';
  const text = { color: colors.text },
    secondary = { color: colors.textSecondary };
  const card = [
    styles.card,
    { backgroundColor: colors.background, borderColor: colors.backgroundSelected },
  ];
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={[styles.header, { backgroundColor: colors.background }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Submitted reports"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace('/submitted-reports')
          }
          style={styles.back}
        >
          <Text style={styles.link}>‹ Submitted reports</Text>
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, text]}>
          Report details
        </Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <EmergencyEntry />
        {loading && <ActivityIndicator accessibilityLabel="Refreshing report details" />}
        {!!error && (
          <View style={card}>
            <Text accessibilityRole="alert" style={[styles.description, secondary]}>
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh report"
              onPress={() => setRevision((n) => n + 1)}
              style={styles.back}
            >
              <Text style={styles.link}>Try again</Text>
            </Pressable>
          </View>
        )}
        {current && (
          <>
            <View style={card}>
              <View style={styles.row}>
                <Text accessibilityRole="header" style={[styles.heading, text, styles.flex]}>
                  {live?.category_name ??
                    current.categoryName ??
                    report?.category_id ??
                    'Observation'}
                </Text>
                <Text style={[styles.badge, styles.accepted]}>Accepted</Text>
              </View>
              {!!(live?.note ?? report?.note) && (
                <Text style={[styles.body, text]}>{live?.note ?? report?.note}</Text>
              )}
              <Text style={[styles.description, secondary]}>
                Captured{' '}
                {live?.captured_at || report?.captured_at
                  ? new Date(live?.captured_at ?? report!.captured_at).toLocaleString()
                  : 'Time unavailable in the saved receipt'}
              </Text>
              <Text style={[styles.description, secondary]}>
                Accepted {new Date(current.receipt.accepted_at).toLocaleString()}
              </Text>
              <Text selectable style={[styles.caption, secondary]}>
                Report {current.receipt.observation_id}
              </Text>
              {!live && (
                <Text style={[styles.description, secondary]}>
                  Saved on this device. Connect to refresh delivery and photos.
                </Text>
              )}
            </View>
            <View style={card}>
              <Text accessibilityRole="header" style={[styles.heading, text]}>
                Location
              </Text>
              <Text style={[styles.body, text]}>{locationText}</Text>
            </View>
            <View style={card}>
              <Text accessibilityRole="header" style={[styles.heading, text]}>
                Recipients and email
              </Text>
              {(live?.recipients ?? report?.custom_recipients ?? []).map((recipient) => (
                <Text key={recipient} style={[styles.description, secondary]}>
                  {recipient}
                  {live?.notifications.find((item) => item.recipient === recipient)
                    ? ` · ${deliveryLabels[live.notifications.find((item) => item.recipient === recipient)!.state]}`
                    : ''}
                </Text>
              ))}
              <Text style={[styles.description, secondary]}>
                Acceptance confirms your report is stored. Email delivery is separate; provider
                acceptance does not confirm arrival in an inbox.
              </Text>
            </View>
            <View style={card}>
              <Text accessibilityRole="header" style={[styles.heading, text]}>
                Photos
              </Text>
              {live && active ? (
                live.photos.map((photo) => (
                  <PrivateReportPhoto
                    key={`${current.receipt.observation_id}-${photo.position}-${revision}`}
                    entry={current}
                    position={photo.position}
                  />
                ))
              ) : (
                <Text style={[styles.description, secondary]}>
                  Connect to load your report photos securely.
                </Text>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}
const local = StyleSheet.create({ photo: { width: '100%', height: 240, borderRadius: 10 } });
