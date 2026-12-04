import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FeatureStoryBody, FeatureStoryLinks } from '@/components/feature-story';
import { ModelViewer } from '@/components/model-viewer';
import type { FeatureDetails } from '@/data/feature-details';
import { useTheme } from '@/hooks/use-theme';

export function FeatureDetailSheet({
  details,
  onClose,
  onViewBattlefield,
}: {
  details: FeatureDetails;
  onClose: () => void;
  onViewBattlefield?: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [orbiting, setOrbiting] = useState(false);
  return (
    <Modal
      testID="feature-detail-sheet"
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={onClose}
    >
      <View
        style={[styles.container, { backgroundColor: theme.background }]}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
      >
        <View
          // Android modals draw edge-to-edge; iOS page sheets already inset the header.
          style={[styles.header, { paddingTop: 20 + (Platform.OS === 'android' ? insets.top : 0) }]}
        >
          <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
            Feature details
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close feature details"
            onPress={onClose}
            style={styles.close}
          >
            <Text style={styles.closeText}>Done</Text>
          </Pressable>
        </View>
        <ScrollView
          scrollEnabled={!orbiting}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        >
          {details.model ? (
            // No card: the model stands on the sheet itself, above the details.
            <ModelViewer model={details.model} onDraggingChange={setOrbiting} />
          ) : null}
          {details.story ? (
            <FeatureStoryBody story={details.story} onViewBattlefield={onViewBattlefield} />
          ) : (
            <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
              <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
                {details.title}
              </Text>
              <Text style={[styles.description, { color: theme.textSecondary }]}>
                {details.description}
              </Text>
            </View>
          )}
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            {details.story ? (
              <Text
                accessibilityRole="header"
                style={[styles.sectionHeading, { color: theme.text }]}
              >
                Map details
              </Text>
            ) : null}
            {details.fields.map(({ label, value }) => (
              <View key={label} style={styles.field}>
                <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
                <Text style={[styles.value, { color: theme.textSecondary }]}>{value}</Text>
              </View>
            ))}
          </View>
          {details.story ? <FeatureStoryLinks story={details.story} /> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  heading: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  close: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#007aff', fontSize: 17, fontWeight: '600' },
  content: { padding: 20, gap: 16 },
  card: { padding: 20, borderRadius: 16, gap: 16 },
  title: { fontSize: 24, fontWeight: '700' },
  sectionHeading: { fontSize: 19, fontWeight: '700' },
  description: { fontSize: 16, lineHeight: 24 },
  field: { gap: 4 },
  label: { fontSize: 14, fontWeight: '600' },
  value: { fontSize: 16, lineHeight: 24 },
});
