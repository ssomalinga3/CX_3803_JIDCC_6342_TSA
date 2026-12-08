import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { MapPanelText } from '@/components/map-panel-text';
import type { TrailLegendEntry } from '@/data/trail-presentation';

export function TrailLegend({ entries }: { entries: TrailLegendEntry[] }) {
  const [scroll, setScroll] = useState({ width: 0, content: 0, offset: 0 });
  const [titleHeight, setTitleHeight] = useState(16);
  const hasPrevious = scroll.offset > 1;
  const hasMore = scroll.content - scroll.width - scroll.offset > 1;
  if (entries.length === 0) return null;
  return (
    <View style={styles.container}>
      <MapPanelText
        pointerEvents="none"
        style={styles.title}
        onLayout={(event) => setTitleHeight(event.nativeEvent.layout.height)}
      >
        Trail colors
      </MapPanelText>
      <View style={styles.strip}>
        <ScrollView
          horizontal
          testID="trail-color-strip"
          accessibilityHint="Scroll horizontally for more trail colors"
          style={styles.list}
          contentContainerStyle={[styles.rows, { paddingTop: titleHeight + 2 }]}
          showsHorizontalScrollIndicator={false}
          onLayout={(event) => {
            const width = event.nativeEvent.layout.width;
            setScroll((value) => ({ ...value, width }));
          }}
          onContentSizeChange={(content) => setScroll((value) => ({ ...value, content }))}
          onScroll={(event) => {
            const offset = event.nativeEvent.contentOffset.x;
            setScroll((value) => ({ ...value, offset }));
          }}
          scrollEventThrottle={32}
        >
          {entries.map((entry) => (
            <View
              key={entry.id}
              accessible
              accessibilityLabel={`${entry.name}: ${entry.colorName}`}
              style={styles.row}
            >
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[styles.casing, { backgroundColor: entry.casing }]}
              >
                <View
                  style={[
                    styles.swatch,
                    { borderColor: entry.color, borderStyle: entry.dashed ? 'dashed' : 'solid' },
                  ]}
                />
              </View>
              <MapPanelText style={styles.label}>
                {entry.name.replace(/ Trails?$/, '')}
              </MapPanelText>
            </View>
          ))}
        </ScrollView>
        {hasPrevious && <ScrollCue direction="left" top={titleHeight + 2} />}
        {hasMore && <ScrollCue direction="right" top={titleHeight + 2} />}
      </View>
    </View>
  );
}

function ScrollCue({ direction, top }: { direction: 'left' | 'right'; top: number }) {
  return (
    <View
      testID={`trail-key-${direction}-cue`}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.cue, { top }, direction === 'left' ? styles.leftCue : styles.rightCue]}
    >
      <SymbolView
        name={{
          ios: direction === 'left' ? 'chevron.left' : 'chevron.right',
          android: direction === 'left' ? 'chevron_left' : 'chevron_right',
          web: direction === 'left' ? 'chevron_left' : 'chevron_right',
        }}
        size={14}
        tintColor="#8e8e93"
        style={styles.chevron}
        aria-hidden
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: 'relative' },
  title: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: '#1c1c1e',
  },
  strip: { position: 'relative' },
  list: { flexGrow: 0, minHeight: 44 },
  rows: { gap: 14, paddingHorizontal: 14, minHeight: 44, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  casing: { width: 22, height: 7, justifyContent: 'center', paddingHorizontal: 2 },
  swatch: { borderTopWidth: 3, width: 18 },
  label: { fontSize: 12, lineHeight: 16, color: '#3a3a3c' },
  cue: {
    position: 'absolute',
    bottom: 0,
    width: 14,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  leftCue: { left: 0 },
  rightCue: { right: 0 },
  chevron: { alignItems: 'center', justifyContent: 'center' },
});
