import { StyleSheet, View } from 'react-native';

import { MapPanelText } from '@/components/map-panel-text';
import { Colors, Spacing } from '@/constants/theme';
import { fieldPaint, type FieldLegendGroup, type FieldSymbol } from '@/data/field-legend';

export function FieldLegends({ groups }: { groups: FieldLegendGroup[] }) {
  if (groups.length === 0) return null;
  return (
    <View style={styles.groups}>
      {groups.map(({ id, name, entries, note }) => (
        <View key={id} style={styles.group}>
          <MapPanelText accessibilityRole="header" style={styles.heading}>
            {name}
          </MapPanelText>
          {entries.map(({ label, symbols }) => (
            <View key={label} style={symbols.length === 1 ? styles.row : styles.paletteRow}>
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={styles.palette}
              >
                {symbols.map((symbol) => (
                  <Swatch key={JSON.stringify(symbol)} symbol={symbol} />
                ))}
              </View>
              <MapPanelText style={styles.label}>{label}</MapPanelText>
            </View>
          ))}
          {note && <MapPanelText style={styles.note}>{note}</MapPanelText>}
        </View>
      ))}
    </View>
  );
}

function Swatch({ symbol }: { symbol: FieldSymbol }) {
  const { type, color } = symbol;
  if (type === 'area') {
    return (
      <View testID="field-area-swatch" style={[styles.area, { borderColor: color }]}>
        <View
          style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: symbol.opacity }]}
        />
      </View>
    );
  }
  if (type === 'point') {
    const diameter =
      (fieldPaint.point['circle-radius'] + fieldPaint.point['circle-stroke-width']) * 2;
    return (
      <View
        testID="field-point-swatch"
        style={{
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          backgroundColor: color,
          borderColor: fieldPaint.point['circle-stroke-color'],
          borderWidth: fieldPaint.point['circle-stroke-width'],
        }}
      />
    );
  }
  const width = fieldPaint.line['line-width'];
  if (type === 'dashedLine') {
    const [dash, gap] = fieldPaint.dashedLine['line-dasharray'];
    const segment = { width: dash * width, height: width, backgroundColor: color };
    return (
      <View testID="field-dashed-line-swatch" style={[styles.dashes, { gap: gap * width }]}>
        <View style={segment} />
        <View style={segment} />
      </View>
    );
  }
  return (
    <View
      testID="field-line-swatch"
      style={{ width: 20, height: width, borderRadius: width / 2, backgroundColor: color }}
    />
  );
}

const styles = StyleSheet.create({
  groups: { gap: Spacing.two, paddingVertical: Spacing.one },
  group: {
    gap: Spacing.one,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.light.backgroundSelected,
    paddingTop: Spacing.two,
  },
  heading: { fontSize: 14, fontWeight: '600', color: Colors.light.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  paletteRow: { gap: Spacing.one },
  palette: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    minWidth: 20,
    alignSelf: 'flex-start',
    minHeight: 20,
  },
  label: { flexShrink: 1, fontSize: 13, color: Colors.light.text },
  note: { fontSize: 13, color: Colors.light.textSecondary },
  area: { width: 18, height: 12, borderWidth: 1 },
  dashes: { flexDirection: 'row' },
});
