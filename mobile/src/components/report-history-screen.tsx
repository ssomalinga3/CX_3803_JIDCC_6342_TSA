import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/use-theme';
import { useReportDraft } from '@/hooks/report-draft-context';
import { loadReportHistory } from '@/data/report-history-storage';
import { acceptedReportHistory, type ReportHistoryEntry } from '@/data/report-history';
import { ReportFailure } from '@/data/reporting';

export function ReportHistoryScreen() {
  const colors = useTheme(),
    insets = useSafeAreaInsets(),
    draft = useReportDraft();
  const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '';
  const [entries, setEntries] = useState<ReportHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const [limit, setLimit] = useState(20),
    [revision, setRevision] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError('');
      void loadReportHistory(apiUrl)
        .then((items) => {
          if (active) setEntries(items);
        })
        .catch((e) => {
          if (active)
            setError(
              e instanceof ReportFailure
                ? e.message
                : 'Report history could not be loaded. Try again.',
            );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
      // Explicit retry reloads the local index even when its server has not changed.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [apiUrl, revision]),
  );
  const history = [...entries];
  if (
    draft.receipt &&
    !history.some(
      (entry) => entry.receipt.client_submission_id === draft.receipt!.client_submission_id,
    )
  ) {
    history.unshift(
      draft.historyEntry ??
        acceptedReportHistory(apiUrl, draft.receipt, draft.prepared, draft.options),
    );
  }
  history.sort((a, b) => Date.parse(b.receipt.accepted_at) - Date.parse(a.receipt.accepted_at));
  const pending =
    !draft.receipt && (draft.fields.categoryId || draft.fields.photos.length || draft.fields.note);
  const pendingStatus = !draft.locked
    ? 'Draft'
    : draft.autoRetry || draft.step === 'sending'
      ? 'Waiting to send'
      : 'Needs attention';
  const category = draft.options?.categories.find(
    (c) => c.category_id === draft.fields.categoryId,
  )?.name;
  const text = { color: colors.text },
    secondary = { color: colors.textSecondary };
  const card = [
    styles.card,
    { backgroundColor: colors.background, borderColor: colors.backgroundSelected },
  ];
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={[styles.header, { backgroundColor: colors.background }]}>
        <Text accessibilityRole="header" style={[styles.title, text]}>
          Submitted reports
        </Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.description, secondary]}>
          Your reports and saved draft on this device.
        </Text>
        {!!pending && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Continue ${pendingStatus.toLowerCase()} report`}
            onPress={() => router.replace('/report')}
            style={card}
          >
            <View style={styles.row}>
              <Text style={[styles.heading, text, styles.flex]} numberOfLines={2}>
                {draft.fields.note || category || 'Observation'}
              </Text>
              <Text style={[styles.badge, styles.pending]}>{pendingStatus}</Text>
            </View>
            <Text style={[styles.description, secondary]}>
              {category ?? 'Saved draft'} · {draft.fields.photos.length}{' '}
              {draft.fields.photos.length === 1 ? 'photo' : 'photos'}
            </Text>
            <Text style={styles.link}>Continue report ›</Text>
          </Pressable>
        )}
        {loading && <ActivityIndicator accessibilityLabel="Loading saved reports" />}
        {!!error && (
          <View style={card}>
            <Text accessibilityRole="alert" style={[styles.description, secondary]}>
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry report history"
              onPress={() => setRevision((n) => n + 1)}
              style={styles.back}
            >
              <Text style={styles.link}>Try again</Text>
            </Pressable>
          </View>
        )}
        {!loading && !error && !history.length && !pending && (
          <View style={card}>
            <Text style={[styles.heading, text]}>No reports yet</Text>
            <Text style={[styles.description, secondary]}>
              Reports you submit from this installation will appear here.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Create a report"
              onPress={() => router.replace('/report')}
              style={styles.back}
            >
              <Text style={styles.link}>Create a report</Text>
            </Pressable>
          </View>
        )}
        {history.slice(0, limit).map((entry) => (
          <Pressable
            key={entry.receipt.client_submission_id}
            accessibilityRole="button"
            accessibilityLabel={`Open report ${entry.report?.note || entry.categoryName || 'Observation'}`}
            onPress={() =>
              router.push({
                pathname: '/my-reports/[id]',
                params: { id: entry.receipt.observation_id },
              })
            }
            style={card}
          >
            <View style={styles.row}>
              <Text style={[styles.heading, text, styles.flex]} numberOfLines={2}>
                {entry.report?.note || entry.categoryName || 'Observation'}
              </Text>
              <Text style={[styles.badge, styles.accepted]}>Accepted</Text>
            </View>
            <Text style={[styles.description, secondary]}>
              {entry.categoryName ?? entry.report?.category_id ?? 'Observation'}
            </Text>
            <Text style={[styles.caption, secondary]}>
              Accepted {new Date(entry.receipt.accepted_at).toLocaleString()}
            </Text>
            <Text style={[styles.caption, secondary]}>Report {entry.receipt.observation_id}</Text>
          </Pressable>
        ))}
        {history.length > limit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show more reports"
            onPress={() => setLimit((n) => n + 20)}
            style={card}
          >
            <Text style={styles.link}>Show more reports</Text>
          </Pressable>
        )}
        <Text style={[styles.description, secondary]}>
          No sign-in is needed. Access stays on this installation. Losing the app’s saved data or
          ownership keys can make past reports unavailable.
        </Text>
      </ScrollView>
    </View>
  );
}

export const historyStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f2f2f7' },
  header: { paddingHorizontal: 16, paddingBottom: 16 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: 20 },
  link: { color: '#007aff', fontSize: 17, lineHeight: 22 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4 },
  content: { padding: 16, gap: 16 },
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12 },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.4 },
  body: { fontSize: 17, lineHeight: 22, letterSpacing: -0.4 },
  description: { fontSize: 15, lineHeight: 20, letterSpacing: -0.2 },
  caption: { fontSize: 13, lineHeight: 18, letterSpacing: -0.1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  flex: { flex: 1 },
  badge: {
    borderRadius: 14,
    paddingVertical: 5,
    paddingHorizontal: 10,
    fontSize: 12,
    lineHeight: 16,
    overflow: 'hidden',
    color: '#151718',
  },
  accepted: { backgroundColor: '#d2ecdd' },
  pending: { backgroundColor: '#fff0d9' },
});
const styles = historyStyles;
