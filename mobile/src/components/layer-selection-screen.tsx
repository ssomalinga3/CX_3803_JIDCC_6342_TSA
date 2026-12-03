import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { basemapProviderDescriptions, basemaps } from '@/data/basemaps';
import type { GisSnapshot } from '@/data/gis';
import { terrainKeys, type TerrainKey } from '@/data/terrain';
import { featureText } from '@/data/feature-details';
import { hiddenForPreset, isCustomized, layerPresets } from '@/data/layer-presets';
import { useMapGis } from '@/hooks/map-gis-context';
import { useTheme } from '@/hooks/use-theme';
import { OFFLINE_STYLE } from '@/data/offline-basemap';
import { OfflineBasemapControls } from '@/components/offline-basemap-controls';

function returnToMap() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
const descriptions: Record<string, string> = {
  trail: 'Trail routes and named sections.',
  boundary: 'Area outlines and boundaries.',
  landmark: 'Map symbols and retained source annotations.',
  water: 'Streams and water footprints from the supplied map.',
  natural_area: 'Natural-area footprints from the supplied map.',
  road: 'Road footprints from the supplied map.',
  building: 'Building footprints from the supplied map.',
  terrain: 'Elevation bands and shaded relief.',
  cell_signal: 'Recovered signal classes from the supplied screenshot.',
};

export function LayerSelectionScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { gis, hidden, terrainSource, preset, applyChoices, mapMode, chooseMapMode } = useMapGis();
  const snapshot = gis.snapshot;
  const optionsDisabled = mapMode === '3d';
  const layers = snapshot?.layers ?? [];
  const customized = isCustomized(layers, preset, hidden);
  const terrainLayers = layers.filter((layer) =>
    terrainKeys.some((key) => layer.layerId === `cascade-terrain-${key}`),
  );
  const otherLayers = layers.filter((layer) => !terrainLayers.includes(layer));
  const elevationEnabled = terrainLayers.some((layer) => !hidden.has(layer.layerId));
  const choiceCount = otherLayers.length + (terrainLayers.length ? 1 : 0);
  const selectedCount =
    otherLayers.filter((layer) => !hidden.has(layer.layerId)).length + (elevationEnabled ? 1 : 0);
  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.backgroundElement, paddingTop: insets.top },
      ]}
    >
      <View style={[styles.header, { backgroundColor: theme.background }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done choosing GIS layers"
          onPress={returnToMap}
          style={styles.action}
        >
          <Text style={styles.actionText}>Done</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          Choose GIS Layers
        </Text>
        <Text style={[styles.description, { color: theme.textSecondary }]}>
          Changes appear on your map immediately.
        </Text>
        <BasemapChoice disabled={false} />
        {/* Keep the same native parent when opacity changes. Android Fabric
            otherwise reparents offscreen choices while the bottom mode control
            is being pressed, which can race ScrollView child attachment. */}
        <View
          collapsable={false}
          style={[styles.options, optionsDisabled && styles.disabledOptions]}
        >
          {OFFLINE_STYLE && (Platform.OS === 'android' || Platform.OS === 'ios') && (
            <OfflineBasemapControls mapStyle={OFFLINE_STYLE} disabled={optionsDisabled} />
          )}
          {snapshot && layers.length > 0 && (
            <View style={[styles.card, { backgroundColor: theme.background }]}>
              <Text accessibilityRole="header" style={[styles.name, { color: theme.text }]}>
                Layer presets
              </Text>
              <Text style={[styles.description, { color: theme.textSecondary }]}>
                Choose a starting set, then adjust any layer.
              </Text>
              <View style={styles.presetRow}>
                {layerPresets.map((option) => {
                  const selected = preset === option.id && !customized;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="radio"
                      accessibilityLabel={`Use ${option.label} preset`}
                      accessibilityState={{ checked: selected, disabled: optionsDisabled }}
                      disabled={optionsDisabled}
                      accessibilityHint="Updates your map immediately"
                      onPress={() => applyChoices(option.id, hiddenForPreset(layers, option.id))}
                      style={[
                        styles.presetOption,
                        { borderColor: selected ? '#007aff' : theme.backgroundElement },
                      ]}
                    >
                      <RadioIndicator checked={selected} />
                      <Text style={[styles.presetLabel, { color: theme.text }]}>
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.description, { color: theme.textSecondary }]}
              >
                {customized
                  ? `Customized from ${layerPresets.find((p) => p.id === preset)!.label}`
                  : layerPresets.find((p) => p.id === preset)!.description}
              </Text>
            </View>
          )}
          {gis.status === 'loading' && (
            <ActivityIndicator accessibilityLabel="Loading GIS layer choices" />
          )}
          {gis.status === 'unconfigured' && (
            <Text style={{ color: theme.textSecondary }}>
              GIS layers are not configured. You can still browse the basemap.
            </Text>
          )}
          {gis.status === 'error' && (
            <View style={styles.status}>
              <Text style={{ color: theme.textSecondary }}>
                GIS layers unavailable. Check your connection.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry GIS layer choices"
                disabled={optionsDisabled}
                onPress={gis.retry}
                style={styles.action}
              >
                <Text style={styles.actionText}>Retry</Text>
              </Pressable>
            </View>
          )}
          {snapshot && (
            <Text accessibilityLiveRegion="polite" style={{ color: theme.textSecondary }}>
              {selectedCount} of {choiceCount} layers selected
            </Text>
          )}
          {snapshot && layers.length === 0 && (
            <Text style={{ color: theme.textSecondary }}>No public GIS layers available.</Text>
          )}
          {otherLayers.map((layer) => {
            const name = featureText(layer.name, 200) || 'GIS layer';
            const pillar = ['Human', 'Social', 'Environmental', 'Economic'].includes(
              layer.pillar ?? '',
            )
              ? layer.pillar
              : null;
            return (
              <View
                key={layer.layerId}
                style={[styles.card, { backgroundColor: theme.background }]}
              >
                <View style={styles.row}>
                  <Text style={[styles.name, { color: theme.text }]}>{name}</Text>
                  <Switch
                    style={{ minHeight: 44 }}
                    accessibilityLabel={`Show ${name}`}
                    accessibilityHint="Updates your map immediately"
                    value={!hidden.has(layer.layerId)}
                    disabled={optionsDisabled}
                    accessibilityState={{ disabled: optionsDisabled }}
                    onValueChange={(enabled) => {
                      const next = new Set(hidden);
                      if (enabled) next.delete(layer.layerId);
                      else next.add(layer.layerId);
                      applyChoices(preset, next);
                    }}
                  />
                </View>
                <Text style={[styles.description, { color: theme.textSecondary }]}>
                  {layer.layerType === 'field_context'
                    ? featureText(layer.description, 500)
                    : Object.hasOwn(descriptions, layer.layerType)
                      ? descriptions[layer.layerType]
                      : 'Features available in this layer.'}
                </Text>
                {(layer.layerType === 'terrain' || layer.layerType === 'field_context') && (
                  <Text style={[styles.description, { color: theme.textSecondary }]}>
                    {featureText(layer.source, 300)}
                  </Text>
                )}
                {pillar && (
                  <Text
                    style={[
                      styles.badge,
                      { color: theme.text, backgroundColor: theme.backgroundElement },
                    ]}
                  >
                    {pillar}
                  </Text>
                )}
              </View>
            );
          })}
          {snapshot && terrainLayers.length > 0 && (
            <ElevationChoice
              layers={terrainLayers}
              hidden={hidden}
              source={terrainSource}
              disabled={optionsDisabled}
              onChange={(next, source) => applyChoices(preset, next, source)}
            />
          )}
        </View>
        <View style={[styles.card, { backgroundColor: theme.background }]}>
          <Text accessibilityRole="header" style={[styles.name, { color: theme.text }]}>
            Map view
          </Text>
          <View style={styles.presetRow}>
            {(['2d', '3d'] as const).map((mode) => (
              <Pressable
                key={mode}
                accessibilityRole="radio"
                accessibilityLabel={mode === '2d' ? 'Use 2D map' : 'Use 3D terrain map'}
                accessibilityState={{ checked: mapMode === mode }}
                accessibilityHint="Replaces the map immediately and keeps your location preference"
                onPress={() => chooseMapMode(mode)}
                style={[
                  styles.presetOption,
                  { borderColor: mapMode === mode ? '#007aff' : theme.backgroundElement },
                ]}
              >
                <RadioIndicator checked={mapMode === mode} />
                <Text style={[styles.presetLabel, { color: theme.text }]}>
                  {mode === '2d' ? '2D map' : '3D terrain'}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.description, { color: theme.textSecondary }]}>
            3D shows your base map on USGS terrain, preserve trails and your location when enabled.
            Other GIS layer choices apply to 2D.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function BasemapChoice({ disabled }: { disabled: boolean }) {
  const theme = useTheme();
  const { basemap, chooseBasemap } = useMapGis();
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={[styles.card, { backgroundColor: theme.background }]}>
      <Text accessibilityRole="header" style={[styles.name, { color: theme.text }]}>
        Base map
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose base map"
        accessibilityValue={{ text: `${basemap.provider} · ${basemap.name}` }}
        accessibilityState={{ expanded, disabled }}
        disabled={disabled}
        onPress={() => setExpanded(!expanded)}
        style={[styles.sourceButton, { borderColor: theme.textSecondary }]}
      >
        <Text style={[styles.sourceLabel, { color: theme.text }]}>
          {basemap.provider} · {basemap.name}
        </Text>
        <SymbolView
          name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          size={18}
          weight="semibold"
          tintColor={theme.text}
          style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}
          aria-hidden
        />
      </Pressable>
      {expanded && (
        <View style={styles.sourceOptions}>
          {[...new Set(basemaps.map((entry) => entry.provider))].map((provider) => (
            <View key={provider} style={styles.sourceOptions}>
              <Text accessibilityRole="header" style={[styles.name, { color: theme.text }]}>
                {provider}
              </Text>
              <Text style={[styles.description, { color: theme.textSecondary }]}>
                {basemapProviderDescriptions[provider]}
              </Text>
              {basemaps
                .filter((entry) => entry.provider === provider)
                .map((entry) => (
                  <Pressable
                    key={entry.id}
                    accessibilityRole="radio"
                    accessibilityLabel={`Use ${entry.provider} ${entry.name} base map`}
                    accessibilityHint={`${entry.description} Updates your map immediately.`}
                    accessibilityState={{ checked: basemap.id === entry.id, disabled }}
                    disabled={disabled}
                    onPress={() => chooseBasemap(entry.id)}
                    style={[styles.sourceOption, { backgroundColor: theme.backgroundElement }]}
                  >
                    <View style={styles.sourceHeading}>
                      <RadioIndicator checked={basemap.id === entry.id} />
                      <Text style={[styles.sourceLabel, { color: theme.text }]}>{entry.name}</Text>
                    </View>
                    <Text style={[styles.description, { color: theme.textSecondary }]}>
                      {entry.description}
                    </Text>
                  </Pressable>
                ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const terrainLabels: Record<TerrainKey, string> = { usgs: 'USGS 3DEP', supplied: 'Supplied DTM' };
const terrainLimits: Record<TerrainKey, string> = {
  usgs: 'National public elevation, resampled for display. Source resolution and acquisition dates vary.',
  supplied: 'Supplied park grid. Horizontal datum is unknown; 2015 is inferred from its filename.',
};

function ElevationChoice({
  layers,
  hidden,
  source,
  onChange,
  disabled,
}: {
  layers: GisSnapshot['layers'];
  hidden: ReadonlySet<string>;
  source: TerrainKey;
  onChange: (hidden: ReadonlySet<string>, source: TerrainKey) => void;
  disabled: boolean;
}) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const options = (['usgs', 'supplied'] as const).filter((key) =>
    layers.some((layer) => layer.layerId === `cascade-terrain-${key}`),
  );
  const enabled = layers.some((layer) => !hidden.has(layer.layerId));
  function choose(enabled: boolean, selected: TerrainKey) {
    const next = new Set(hidden);
    for (const layer of layers) next.add(layer.layerId);
    if (enabled) next.delete(`cascade-terrain-${selected}`);
    onChange(next, selected);
  }
  return (
    <View style={[styles.card, { backgroundColor: theme.background }]}>
      <View style={styles.row}>
        <Text style={[styles.name, { color: theme.text }]}>Elevation</Text>
        <Switch
          style={{ minHeight: 44 }}
          accessibilityLabel="Show Elevation"
          accessibilityHint="Updates your map immediately"
          value={enabled}
          disabled={disabled}
          accessibilityState={{ disabled }}
          onValueChange={(value) => choose(value, source)}
        />
      </View>
      <Text style={[styles.description, { color: theme.textSecondary }]}>
        Elevation bands and shaded relief.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose elevation source"
        accessibilityValue={{ text: terrainLabels[source] }}
        accessibilityState={{ expanded, disabled }}
        disabled={disabled}
        onPress={() => setExpanded(!expanded)}
        style={[styles.sourceButton, { borderColor: theme.textSecondary }]}
      >
        <Text style={[styles.sourceLabel, { color: theme.text }]}>
          Source: {terrainLabels[source]}
        </Text>
        <SymbolView
          name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          size={18}
          weight="semibold"
          tintColor={theme.text}
          style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}
          aria-hidden
        />
      </Pressable>
      {expanded && (
        <View style={styles.sourceOptions}>
          {options.map((key) => (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={`Use ${terrainLabels[key]} elevation`}
              accessibilityHint={terrainLimits[key]}
              accessibilityState={{ checked: source === key, disabled }}
              disabled={disabled}
              onPress={() => choose(enabled, key)}
              style={[styles.sourceOption, { backgroundColor: theme.backgroundElement }]}
            >
              <View style={styles.sourceHeading}>
                <RadioIndicator checked={source === key} />
                <Text style={[styles.sourceLabel, { color: theme.text }]}>
                  {terrainLabels[key]}
                </Text>
              </View>
              <Text style={[styles.description, { color: theme.textSecondary }]}>
                {terrainLimits[key]}
              </Text>
            </Pressable>
          ))}
          <Text style={[styles.sourceLabel, { color: theme.text }]}>Why they look similar</Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>
            Both map the same hills. In our sample, 90% of height differences were within about 13
            inches, much smaller than the 20-foot bands. Similar colors and shading are expected.
            Shared survey data is possible but unconfirmed.
          </Text>
        </View>
      )}
    </View>
  );
}

function RadioIndicator({ checked }: { checked: boolean }) {
  const theme = useTheme();
  return (
    <View
      aria-hidden
      style={[styles.radio, { borderColor: checked ? '#007aff' : theme.textSecondary }]}
    >
      {checked && <View style={styles.radioDot} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16 },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  actionText: { color: '#007aff', fontSize: 17, fontWeight: '600' },
  content: { padding: 20, gap: 16 },
  options: { gap: 16 },
  disabledOptions: { opacity: 0.45 },
  title: { fontSize: 28, fontWeight: '700' },
  description: { fontSize: 16, lineHeight: 23 },
  card: { padding: 18, borderRadius: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  name: { fontSize: 17, fontWeight: '600', flex: 1 },
  badge: {
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: 'flex-start',
    borderRadius: 10,
  },
  status: { gap: 12 },
  presetRow: { flexDirection: 'row', gap: 6 },
  presetOption: {
    flex: 1,
    minHeight: 64,
    borderWidth: 2,
    borderRadius: 10,
    paddingHorizontal: 3,
    paddingVertical: 8,
    flexDirection: 'column',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetLabel: { fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'center' },
  radio: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#007aff' },
  sourceButton: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sourceLabel: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  sourceHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sourceOptions: { gap: 12 },
  sourceOption: { minHeight: 44, padding: 12, borderRadius: 10, gap: 6 },
});
