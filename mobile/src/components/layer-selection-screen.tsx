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
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { openExternalPage } from '@/components/feature-story';
import { OfflineBasemapControls } from '@/components/offline-basemap-controls';
import { EmergencyEntry } from '@/components/emergency-entry';
import { basemapProviderDescriptions, basemaps } from '@/data/basemaps';
import { featureText } from '@/data/feature-details';
import type { GisSnapshot } from '@/data/gis';
import { hiddenForPreset, isCustomized, layerPresets } from '@/data/layer-presets';
import { OFFLINE_STYLE } from '@/data/offline-basemap';
import { terrainKeys, type TerrainKey } from '@/data/terrain';
import { useMapGis } from '@/hooks/map-gis-context';
import { useTheme } from '@/hooks/use-theme';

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

const commonTypes = ['trail', 'boundary', 'landmark'];
const minimumTarget = Platform.OS === 'android' ? 48 : 44;
const accent = '#0066cc';

export function LayerSelectionScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const stackChoices = (width - insets.left - insets.right - 32) / fontScale < 300;
  const [moreLayersExpanded, setMoreLayersExpanded] = useState(false);
  const { gis, hidden, terrainSource, preset, applyChoices, mapMode, chooseMapMode } = useMapGis();
  const snapshot = gis.snapshot;
  const optionsDisabled = mapMode === '3d';
  const layers = snapshot?.layers ?? [];
  const activePreset = layerPresets.find((option) => option.id === preset)!;
  const customized = isCustomized(layers, preset, hidden);
  const terrainLayers = layers.filter((layer) =>
    terrainKeys.some((key) => layer.layerId === `cascade-terrain-${key}`),
  );
  const otherLayers = layers.filter((layer) => !terrainLayers.includes(layer));
  const commonLayers = commonTypes.flatMap((type) =>
    otherLayers.filter((layer) => layer.layerType === type),
  );
  const moreLayers = otherLayers.filter((layer) => !commonTypes.includes(layer.layerType));
  const elevationEnabled = terrainLayers.some((layer) => !hidden.has(layer.layerId));
  const choiceCount = otherLayers.length + (terrainLayers.length ? 1 : 0);
  const selectedCount =
    otherLayers.filter((layer) => !hidden.has(layer.layerId)).length + (elevationEnabled ? 1 : 0);
  const moreSelected = moreLayers.filter((layer) => !hidden.has(layer.layerId)).length;

  function renderLayer(layer: GisSnapshot['layers'][number]) {
    const name = featureText(layer.name, 200) || 'GIS layer';
    const hasSource = layer.layerType === 'terrain' || layer.layerType === 'field_context';
    const description =
      layer.layerType === 'field_context'
        ? featureText(layer.description, 500)
        : Object.hasOwn(descriptions, layer.layerType)
          ? descriptions[layer.layerType]
          : 'Features available in this layer.';
    const pillar = ['Human', 'Social', 'Environmental', 'Economic'].includes(layer.pillar ?? '')
      ? layer.pillar
      : null;
    return (
      <LayerRow
        key={layer.layerId}
        name={name}
        description={description}
        source={hasSource ? featureText(layer.source, 500) : undefined}
        pillar={pillar}
        enabled={!hidden.has(layer.layerId)}
        disabled={optionsDisabled}
        onChange={(enabled) => {
          const next = new Set(hidden);
          if (enabled) next.delete(layer.layerId);
          else next.add(layer.layerId);
          applyChoices(preset, next);
        }}
      />
    );
  }

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.backgroundElement,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <View style={[styles.header, { backgroundColor: theme.background }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          Choose GIS Layers
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done choosing GIS layers"
          onPress={returnToMap}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>Done</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
        <EmergencyEntry />
        <Text style={[styles.description, { color: theme.textSecondary }]}>
          Changes appear on your map immediately.
        </Text>
        <View collapsable={false} style={styles.section}>
          <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
            Map appearance
          </Text>
          <View style={[styles.surface, { backgroundColor: theme.background }]}>
            <BasemapChoice />
            <View style={styles.mapView}>
              <Text accessibilityRole="header" style={[styles.name, { color: theme.text }]}>
                Map view
              </Text>
              <View style={[styles.choiceRow, stackChoices && styles.stackedChoices]}>
                {(['2d', '3d'] as const).map((mode) => (
                  <RadioChoice
                    key={mode}
                    label={mode === '2d' ? '2D map' : '3D terrain'}
                    accessibilityLabel={mode === '2d' ? 'Use 2D map' : 'Use 3D terrain map'}
                    hint="Replaces the map immediately and keeps your location preference"
                    checked={mapMode === mode}
                    onPress={() => chooseMapMode(mode)}
                  />
                ))}
              </View>
              <Text style={[styles.description, { color: theme.textSecondary }]}>
                3D shows your base map on USGS terrain, preserve trails and your location when
                enabled. Other GIS layer choices apply to 2D.
              </Text>
            </View>
          </View>
          {OFFLINE_STYLE && (Platform.OS === 'android' || Platform.OS === 'ios') && (
            <OfflineBasemapControls mapStyle={OFFLINE_STYLE} disabled={optionsDisabled} />
          )}
        </View>
        {layers.length > 0 && (
          <View collapsable={false} style={styles.section}>
            <View style={styles.sectionHeading}>
              <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
                Presets
              </Text>
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.description, { color: theme.textSecondary }]}
              >
                {customized
                  ? `Customized from ${activePreset.label}`
                  : `${activePreset.label} active`}
              </Text>
            </View>
            <View style={[styles.choiceRow, stackChoices && styles.stackedChoices]}>
              {layerPresets.map((option) => (
                <RadioChoice
                  key={option.id}
                  label={option.label}
                  accessibilityLabel={`Use ${option.label} preset`}
                  hint={`${option.description} Updates your map immediately.`}
                  checked={preset === option.id && !customized}
                  disabled={optionsDisabled}
                  onPress={() => applyChoices(option.id, hiddenForPreset(layers, option.id))}
                />
              ))}
            </View>
            <Text style={[styles.description, { color: theme.textSecondary }]}>
              {customized
                ? 'Choose a starting set, then adjust any layer.'
                : activePreset.description}
            </Text>
          </View>
        )}
        {/* Stable native wrappers avoid reparenting rows when 3D disables their controls. */}
        <View collapsable={false} style={styles.section}>
          <View style={styles.sectionHeading}>
            <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
              Layers
            </Text>
            {snapshot && (
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.description, { color: theme.textSecondary }]}
              >
                {selectedCount} of {choiceCount} layers selected
              </Text>
            )}
          </View>
          {gis.status === 'loading' && (
            <View style={styles.loading}>
              <ActivityIndicator aria-hidden />
              <Text accessibilityLiveRegion="polite" style={{ color: theme.textSecondary }}>
                Loading GIS layer choices
              </Text>
            </View>
          )}
          {gis.status === 'unconfigured' && (
            <Text style={{ color: theme.textSecondary }}>
              GIS layers are not configured. You can still browse the basemap.
            </Text>
          )}
          {(gis.status === 'error' || gis.refreshFailed) && (
            <View style={styles.status}>
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.description, { color: theme.textSecondary }]}
              >
                {gis.refreshFailed
                  ? 'Showing previously loaded GIS layers. Check your connection to refresh.'
                  : 'GIS layers unavailable. Check your connection.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry GIS layer choices"
                accessibilityState={{ disabled: optionsDisabled }}
                disabled={optionsDisabled}
                onPress={gis.retry}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              >
                <Text
                  style={[styles.actionText, optionsDisabled && { color: theme.textSecondary }]}
                >
                  Retry
                </Text>
              </Pressable>
            </View>
          )}
          {snapshot && layers.length === 0 && (
            <Text style={{ color: theme.textSecondary }}>No public GIS layers available.</Text>
          )}
          {layers.length > 0 && (
            <View style={[styles.surface, { backgroundColor: theme.background }]}>
              {commonLayers.map(renderLayer)}
              {terrainLayers.length > 0 && (
                <ElevationChoice
                  layers={terrainLayers}
                  hidden={hidden}
                  source={terrainSource}
                  disabled={optionsDisabled}
                  onChange={(next, source) => applyChoices(preset, next, source)}
                />
              )}
              {moreLayers.length > 0 && (
                <DisclosureRow
                  label="More layers"
                  value={`${moreSelected} of ${moreLayers.length} selected`}
                  expanded={moreLayersExpanded}
                  onPress={() => setMoreLayersExpanded((previous) => !previous)}
                />
              )}
              {moreLayersExpanded && moreLayers.map(renderLayer)}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function LayerRow({
  name,
  description,
  source,
  pillar,
  enabled,
  disabled,
  onChange,
}: {
  name: string;
  description: string;
  source?: string;
  pillar?: string | null;
  enabled: boolean;
  disabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: theme.backgroundElement }]}>
      <View style={styles.rowCopy}>
        <Text style={[styles.name, { color: theme.text }]}>{name}</Text>
        <Text style={[styles.description, { color: theme.textSecondary }]}>{description}</Text>
        {source ? <LayerSource source={source} layerName={name} /> : null}
        {pillar && (
          <Text
            style={[styles.badge, { color: theme.text, backgroundColor: theme.backgroundElement }]}
          >
            {pillar}
          </Text>
        )}
      </View>
      <Switch
        style={styles.switch}
        accessibilityLabel={`Show ${name}`}
        accessibilityHint="Updates your map immediately"
        value={enabled}
        disabled={disabled}
        accessibilityState={{ disabled }}
        onValueChange={onChange}
      />
    </View>
  );
}

function sourceWebsite(text: string): URL | undefined {
  if (!text.startsWith('https://')) return;
  try {
    const url = new URL(text);
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) return url;
  } catch {
    // A malformed source remains readable in the picker.
  }
}

function LayerSource({ source, layerName }: { source: string; layerName: string }) {
  const theme = useTheme();
  // Only explicit HTTPS URLs in the displayed credit can open a browser.
  // Treat HTML, app schemes and URLs with embedded credentials as plain text.
  const parts = source.split(/(https:\/\/[^\s<>"·]+)/gi);
  return parts.map((part, index) => {
    const text = part.trim().replace(/^·\s*|\s*·$/g, '');
    if (!text) return null;
    const url = sourceWebsite(text);
    if (!url) {
      return (
        <Text key={index} style={[styles.description, { color: theme.textSecondary }]}>
          {text}
        </Text>
      );
    }
    return (
      <Pressable
        key={index}
        accessibilityRole="link"
        accessibilityLabel={`Source for ${layerName}: ${url.hostname}`}
        accessibilityHint="Opens the source in a browser"
        onPress={() => void openExternalPage(url.href)}
        style={({ pressed }) => [styles.sourceLink, pressed && styles.pressed]}
      >
        <Text style={[styles.description, styles.sourceLinkText]}>{text}</Text>
      </Pressable>
    );
  });
}

function DisclosureRow({
  label,
  value,
  accessibilityLabel = label,
  expanded,
  disabled = false,
  onPress,
}: {
  label: string;
  value: string;
  accessibilityLabel?: string;
  expanded: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const disclosureAction = expanded ? 'collapse' : 'expand';
  // Fabric supplies the expanded announcement on iOS. Supply its missing
  // collapsed value and the explicit Android state alongside the selection.
  const announceState = Platform.OS === 'android' || (Platform.OS === 'ios' && !expanded);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{
        text: announceState ? `${value}, ${expanded ? 'expanded' : 'collapsed'}` : value,
      }}
      accessibilityState={{ expanded, disabled }}
      accessibilityActions={
        Platform.OS === 'android' && !disabled ? [{ name: disclosureAction }] : undefined
      }
      onAccessibilityAction={({ nativeEvent }) => {
        if (!disabled && nativeEvent.actionName === disclosureAction) onPress();
      }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.rowCopy}>
        <Text style={[styles.name, { color: disabled ? theme.textSecondary : theme.text }]}>
          {label}
        </Text>
        <Text style={[styles.description, { color: theme.textSecondary }]}>{value}</Text>
      </View>
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
        size={18}
        weight="semibold"
        tintColor={theme.textSecondary}
        style={{ transform: [{ rotate: expanded ? '-90deg' : '90deg' }] }}
        aria-hidden
      />
    </Pressable>
  );
}

function RadioChoice({
  label,
  accessibilityLabel,
  hint,
  checked,
  disabled = false,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={hint}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: theme.background,
          borderColor: checked ? accent : theme.backgroundSelected,
        },
        pressed && styles.pressed,
      ]}
    >
      <RadioIndicator checked={checked} />
      <Text style={[styles.choiceLabel, { color: disabled ? theme.textSecondary : theme.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function BasemapChoice() {
  const theme = useTheme();
  const { basemap, chooseBasemap } = useMapGis();
  const [expanded, setExpanded] = useState(false);
  return (
    <View>
      <DisclosureRow
        label="Base map"
        accessibilityLabel="Choose base map"
        value={`${basemap.provider} · ${basemap.name}`}
        expanded={expanded}
        onPress={() => setExpanded((previous) => !previous)}
      />
      {expanded && (
        <View style={styles.sourceList}>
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
                  <SourceOption
                    key={entry.id}
                    label={entry.name}
                    accessibilityLabel={`Use ${entry.provider} ${entry.name} base map`}
                    description={entry.description}
                    hint={`${entry.description} Updates your map immediately.`}
                    checked={basemap.id === entry.id}
                    onPress={() => chooseBasemap(entry.id)}
                  />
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
    <View
      style={{ borderTopColor: theme.backgroundElement, borderTopWidth: StyleSheet.hairlineWidth }}
    >
      <LayerRow
        name="Elevation"
        description={descriptions.terrain}
        enabled={enabled}
        disabled={disabled}
        onChange={(value) => choose(value, source)}
      />
      <DisclosureRow
        label="Elevation source"
        accessibilityLabel="Choose elevation source"
        value={terrainLabels[source]}
        expanded={expanded}
        disabled={disabled}
        onPress={() => setExpanded((previous) => !previous)}
      />
      {expanded && (
        <View style={styles.sourceList}>
          {options.map((key) => (
            <SourceOption
              key={key}
              label={terrainLabels[key]}
              accessibilityLabel={`Use ${terrainLabels[key]} elevation`}
              description={terrainLimits[key]}
              hint={terrainLimits[key]}
              checked={source === key}
              disabled={disabled}
              onPress={() => choose(enabled, key)}
            />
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

function SourceOption({
  label,
  accessibilityLabel,
  description,
  hint,
  checked,
  disabled = false,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  description: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={hint}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.sourceOption,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.sourceHeading}>
        <RadioIndicator checked={checked} />
        <Text style={[styles.sourceLabel, { color: theme.text }]}>{label}</Text>
      </View>
      <Text style={[styles.description, { color: theme.textSecondary }]}>{description}</Text>
    </Pressable>
  );
}

function RadioIndicator({ checked }: { checked: boolean }) {
  const theme = useTheme();
  return (
    <View
      aria-hidden
      style={[styles.radio, { borderColor: checked ? accent : theme.textSecondary }]}
    >
      {checked && <View style={styles.radioDot} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  action: {
    minHeight: minimumTarget,
    minWidth: minimumTarget,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  actionText: { color: accent, fontSize: 17, fontWeight: '600' },
  pressed: { opacity: 0.65 },
  content: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
  section: { gap: 6 },
  sectionHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 8,
    rowGap: 2,
  },
  title: { flex: 1, fontSize: 22, fontWeight: '700' },
  heading: { fontSize: 18, fontWeight: '700' },
  name: { fontSize: 16, fontWeight: '600' },
  description: { fontSize: 13, flexShrink: 1 },
  surface: { borderRadius: 14, overflow: 'hidden' },
  row: {
    minHeight: minimumTarget,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  rowCopy: { flex: 1, gap: 2 },
  switch: { minHeight: minimumTarget, minWidth: minimumTarget },
  sourceLink: { minHeight: minimumTarget, minWidth: minimumTarget, justifyContent: 'center' },
  sourceLinkText: { color: accent, textDecorationLine: 'underline' },
  badge: {
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: 8,
  },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  choiceRow: { flexDirection: 'row', gap: 8 },
  stackedChoices: { flexDirection: 'column' },
  choice: {
    flexGrow: 1,
    minHeight: minimumTarget,
    minWidth: minimumTarget,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 6,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceLabel: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  radio: {
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: accent },
  mapView: { padding: 12, gap: 6 },
  sourceLabel: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  sourceHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sourceOptions: { gap: 8 },
  sourceList: { gap: 12, padding: 12 },
  sourceOption: { minHeight: minimumTarget, padding: 10, borderRadius: 10, gap: 4 },
});
