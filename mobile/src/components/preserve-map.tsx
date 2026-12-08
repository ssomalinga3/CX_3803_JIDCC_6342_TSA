import {
  Camera,
  GeoJSONSource,
  ImageSource,
  Images,
  Layer,
  Map,
  type CameraRef,
  type MapRef,
  type ViewState,
} from '@maplibre/maplibre-react-native';
import { router, useFocusEffect } from 'expo-router';
import { useMapHeading } from '@/hooks/use-map-heading';
import { headingCone } from '@/data/heading';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TrailLegend } from '@/components/trail-legend';
import { SignalLegend } from '@/components/signal-legend';
import { FieldLegends } from '@/components/field-legends';
import { fieldLegend, fieldPaint } from '@/data/field-legend';
import { hasSignal, signalClasses } from '@/data/signal';
import { gisLayerProps, terrainLayerProps, deviceLocationLayerProps } from '@/data/map-layer-order';
import { FeatureDetailSheet } from '@/components/feature-detail-sheet';
import { OffTrailWarning } from '@/components/off-trail-warning';
import { featureDetails, pressedFeatureId } from '@/data/feature-details';
import { storyLabelField } from '@/data/feature-stories';
import { mapMarkerImages, mapMarkerStyle } from '@/data/map-markers';
import type { GisSnapshot } from '@/data/gis';
import { BATTLEFIELD_LAYER_ID, BATTLE_STORY_ID, battlefieldBounds } from '@/data/battlefield';
import { DEFAULT_BASEMAP } from '@/data/basemaps';
import { useBasemapLoad } from '@/hooks/use-basemap-load';
import { trailPresentation } from '@/data/trail-presentation';
import { terrainAssets, visibleTerrainKeys } from '@/data/terrain';
import { useMapGis } from '@/hooks/map-gis-context';
import { useMapLocation } from '@/hooks/use-map-location';
import { useLocationFollow } from '@/hooks/use-location-follow';
import { TerrainMap, type TerrainHandle, type TerrainStatus } from '@/components/terrain-map';
import { elevation, initialTerrainView, insideTerrain, terrainTrails } from '@/data/terrain-3d';
import { useOffTrail } from '@/hooks/use-off-trail';
import { MapPanel } from '@/components/map-panel';
import { MapPanelText } from '@/components/map-panel-text';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

// Initial browsing viewport only; not a survey point, GPS fix, or preserve boundary.
const PRESERVE_CENTER: [number, number] = [-84.4792, 33.7176];
const INITIAL_ZOOM = 15;
const LOCATION_ZOOM = 15.5;
const MIN_ZOOM = 2;
const MAX_ZOOM = 19;
const DEFAULT_HEADER_HEIGHT = 64;
const MAX_HEADER_FONT_SCALE = 2;
const FIELD_CONTEXT: ['==', ['get', 'feature_kind'], 'field_context'] = [
  '==',
  ['get', 'feature_kind'],
  'field_context',
];
const DASHED_FIELD_LINE: ['==', ['get', 'line_style'], 'dashed'] = [
  '==',
  ['get', 'line_style'],
  'dashed',
];
const EMPTY_GIS: GisSnapshot['collection'] = { type: 'FeatureCollection', features: [] };

export default function PreserveMap() {
  const insets = useSafeAreaInsets();
  // Native tabs already account for their height in the screen safe area.
  const dockBottom = insets.bottom;
  const { height: windowHeight, fontScale } = useWindowDimensions();
  // On iOS a live Dynamic Type change can draw scaled glyphs in the old text
  // bounds. Update the font size explicitly so layout measures the new size.
  const useNativeHeaderScaling = Platform.OS !== 'ios';
  const headerFontScale = useNativeHeaderScaling ? 1 : Math.min(fontScale, MAX_HEADER_FONT_SCALE);
  const [headerHeight, setHeaderHeight] = useState(DEFAULT_HEADER_HEIGHT);
  const headerTop = insets.top + 8;
  const headerGrowth = Math.max(0, headerHeight - DEFAULT_HEADER_HEIGHT);
  const previewHeight = Math.min(340, (windowHeight - insets.top - dockBottom) * 0.42);
  const dockHeight = useSharedValue(previewHeight);
  const dockAttributionStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: previewHeight - dockHeight.get() }],
  }));
  const dockControlsStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: previewHeight - dockHeight.get() }],
    maxHeight: Math.max(
      60,
      windowHeight - insets.top - dockBottom - 155 - headerGrowth - dockHeight.get(),
    ),
  }));
  const camera = useRef<CameraRef>(null);
  const map = useRef<MapRef>(null);
  const {
    gis,
    visibleSnapshot,
    hidden,
    applyHidden,
    basemap,
    chooseBasemap,
    mapMode,
    chooseMapMode,
  } = useMapGis();
  const is3d = mapMode === '3d';
  const [nativeBasemap, setNativeBasemap] = useState(basemap);
  if (!is3d && nativeBasemap !== basemap) setNativeBasemap(basemap);
  const [nativeGeneration, setNativeGeneration] = useState(0);
  const [nativeRestoreView, setNativeRestoreView] = useState({
    center: PRESERVE_CENTER,
    zoom: INITIAL_ZOOM,
    bearing: 0,
    pitch: 0,
  });
  const previousMapMode = useRef(mapMode);
  const terrain = useRef<TerrainHandle>(null);
  const [terrainView, setTerrainView] = useState(initialTerrainView);
  const [terrainStatus, setTerrainStatus] = useState<TerrainStatus>('loading');
  const terrainPresentation = useMemo(() => {
    try {
      return terrainTrails(is3d ? gis.snapshot : undefined);
    } catch {
      return terrainTrails(undefined);
    }
  }, [gis.snapshot, is3d]);
  const [headingZoom, setHeadingZoom] = useState(INITIAL_ZOOM);
  const viewport = useRef<ViewState>({
    center: PRESERVE_CENTER,
    zoom: INITIAL_ZOOM,
    bearing: 0,
    pitch: 0,
    bounds: [0, 0, 0, 0],
  });
  const basemapLoad = useBasemapLoad(nativeBasemap, viewport);
  const loadState = is3d ? terrainStatus : basemapLoad.status;
  const location = useMapLocation();
  const outsideTerrain =
    is3d &&
    location.fix &&
    !insideTerrain([location.fix.coords.longitude, location.fix.coords.latitude]);
  const heading = useMapHeading(!is3d && location.status === 'ready' && !!location.fix);
  // Evaluate against all published trails, independent of which layers are displayed.
  const offTrail = useOffTrail(location.fix, location.status, gis.snapshot?.collection);
  const [settingsFailed, setSettingsFailed] = useState(false);
  const [selection, setSelection] = useState<{ snapshot: GisSnapshot; id: string }>();
  useFocusEffect(useCallback(() => () => setSelection(undefined), []));

  const ready = loadState === 'ready';
  const locationPadding = useMemo(
    // Keep camera padding stable while dragging the HUD. Reserve the initial
    // details stop even when the visitor collapses the panel.
    () => ({
      top: insets.top + 110 + headerGrowth,
      bottom: dockBottom + previewHeight + 20,
      left: 24,
      right: 84,
    }),
    [insets.top, headerGrowth, dockBottom, previewHeight],
  );
  const locationFollow = useLocationFollow(
    is3d ? terrain : camera,
    is3d ? terrain : map,
    outsideTerrain ? undefined : location.fix,
    loadState,
    locationPadding,
    LOCATION_ZOOM,
    location.status,
  );
  const snapshot = visibleSnapshot;
  const fieldKeys = useMemo(
    () => (snapshot && !is3d ? fieldLegend(snapshot) : []),
    [snapshot, is3d],
  );
  const details =
    selection && selection.snapshot === snapshot
      ? featureDetails(selection.snapshot, selection.id)
      : undefined;
  const trails = useMemo(
    () => (snapshot ? trailPresentation(snapshot.collection) : undefined),
    [snapshot],
  );
  // Features with a 3D model, or a story photo, get a round badge instead of a dot.
  const markers = useMemo(
    () => mapMarkerStyle(snapshot?.collection.features.map((feature) => feature.id) ?? []),
    [snapshot],
  );
  // Landmarks with a visitor story show its title on the map.
  const landmarkLabel = useMemo(
    () => storyLabelField(snapshot?.collection.features.map((feature) => feature.id) ?? []),
    [snapshot],
  );
  const fittedSnapshot = useRef<typeof snapshot>(undefined);
  const fittedPreviewHeight = useRef<number | undefined>(undefined);
  // Visibility changes must not refit the visitor's camera when the key shrinks.
  const originalSnapshot = gis.snapshot;
  const bounds = originalSnapshot?.bounds;
  const battleBounds = useMemo(() => battlefieldBounds(originalSnapshot), [originalSnapshot]);
  const visibilityChanged = useRef(false);
  const fittedHidden = useRef(hidden);
  const previousBasemap = useRef(basemap);
  const retryBasemap = basemapLoad.retry;
  useEffect(() => {
    if (previousMapMode.current !== mapMode) {
      visibilityChanged.current = true;
      if (mapMode === '2d') {
        const { center, zoom, bearing, pitch } = viewport.current;
        setNativeRestoreView({ center, zoom, bearing, pitch });
        setNativeGeneration((value) => value + 1);
        retryBasemap();
      }
      previousMapMode.current = mapMode;
    }
  }, [mapMode, retryBasemap]);
  useEffect(() => {
    if (is3d) return;
    if (previousBasemap.current !== basemap) {
      previousBasemap.current = basemap;
      visibilityChanged.current = true;
    }
    if (fittedHidden.current !== hidden) {
      fittedHidden.current = hidden;
      visibilityChanged.current = true;
    }
    if (fittedSnapshot.current !== originalSnapshot) visibilityChanged.current = false;
    if (
      ready &&
      bounds &&
      (fittedSnapshot.current !== originalSnapshot ||
        (!visibilityChanged.current && fittedPreviewHeight.current !== previewHeight))
    ) {
      fittedSnapshot.current = originalSnapshot;
      fittedPreviewHeight.current = previewHeight;
      if (location.fix) return;
      const [west, south, east, north] = bounds;
      if (west === east || south === north) {
        camera.current?.easeTo({
          center: [(west + east) / 2, (south + north) / 2],
          zoom: INITIAL_ZOOM,
          duration: 300,
        });
      } else {
        camera.current?.fitBounds(bounds, {
          padding: locationPadding,
          duration: 300,
        });
      }
    }
  }, [
    ready,
    bounds,
    originalSnapshot,
    previewHeight,
    locationPadding,
    location.fix,
    hidden,
    basemap,
    is3d,
  ]);
  const locationMessage = {
    off: 'Browse the map · Location off',
    requesting: 'Checking location permission…',
    searching: 'Finding your location…',
    ready: 'Your location is shown in blue',
    stale: 'Location is out of date. Waiting for a fresh GPS fix.',
    denied: 'Location permission denied. You can still browse the map.',
    blocked: 'Location access is off. Enable it in Settings to see your position.',
    'services-disabled': 'Device location services are off. You can still browse the map.',
    unavailable: 'Location unavailable. Check device location services and try again.',
  }[location.status];
  const locating = location.status === 'requesting' || location.status === 'searching';
  function openLocationSettings() {
    locationFollow.stop();
    setSettingsFailed(false);
    void Linking.openSettings().catch(() => setSettingsFailed(true));
  }
  function followLocation() {
    if (location.status === 'blocked') {
      openLocationSettings();
    } else if (location.fix) {
      void locationFollow.recenter();
    } else {
      locationFollow.followWhenReady();
      location.enable();
    }
  }
  function viewBattlefield() {
    if (!battleBounds || !camera.current) return;
    visibilityChanged.current = true;
    locationFollow.stop();
    if (hidden.has(BATTLEFIELD_LAYER_ID)) {
      const nextHidden = new Set(hidden);
      nextHidden.delete(BATTLEFIELD_LAYER_ID);
      applyHidden(nextHidden);
    }
    setSelection(undefined);
    camera.current.fitBounds(battleBounds, { padding: locationPadding, duration: 300 });
  }
  async function zoomBy(delta: number) {
    try {
      await locationFollow.zoomBy(delta, MIN_ZOOM, MAX_ZOOM);
    } catch {
      basemapLoad.failed();
    }
  }

  return (
    <View style={styles.container}>
      <View
        collapsable={false}
        style={is3d ? styles.hiddenMap : styles.map}
        pointerEvents={is3d ? 'none' : 'auto'}
        accessibilityElementsHidden={is3d}
        importantForAccessibility={is3d ? 'no-hide-descendants' : 'auto'}
      >
        <Map
          key={nativeGeneration}
          ref={map}
          testID="preserve-map"
          style={styles.map}
          mapStyle={basemapLoad.style}
          attribution
          attributionPosition={{ bottom: dockBottom + previewHeight + 8, left: 12 }}
          compassPosition={{ top: headerTop + headerHeight + 12, right: 24 }}
          onDidFinishRenderingMapFully={basemapLoad.rendered}
          onDidFailLoadingMap={basemapLoad.failed}
          onRegionWillChange={(event) => {
            if (event.nativeEvent.userInteraction) {
              visibilityChanged.current = true;
              locationFollow.stop();
            }
          }}
          onRegionIsChanging={(event) => {
            if (!is3d) setHeadingZoom(event.nativeEvent.zoom);
            if (event.nativeEvent.userInteraction) locationFollow.stop();
          }}
          onRegionDidChange={(event) => {
            if (is3d) return;
            setHeadingZoom(event.nativeEvent.zoom);
            viewport.current = event.nativeEvent;
            if (event.nativeEvent.userInteraction) visibilityChanged.current = true;
          }}
        >
          <Camera
            ref={camera}
            initialViewState={nativeRestoreView}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
          />
          <Images images={mapMarkerImages} />
          <GeoJSONSource
            id="public-gis"
            testID="public-gis-source"
            data={trails?.collection ?? EMPTY_GIS}
            onPress={(event) => {
              if (!ready || !snapshot) return;
              const id = pressedFeatureId(snapshot, event.nativeEvent.features);
              if (id) {
                event.stopPropagation();
                setSelection({ snapshot, id });
              }
            }}
          >
            <Layer
              {...gisLayerProps('gis-terrain-supplied-anchor')}
              type="fill"
              filter={['all', ['has', '__gis_order_anchor'], ['!', ['has', '__gis_order_anchor']]]}
              paint={{ 'fill-opacity': 0 }}
            />
            <Layer
              {...gisLayerProps('gis-terrain-usgs-anchor')}
              type="fill"
              filter={['all', ['has', '__gis_order_anchor'], ['!', ['has', '__gis_order_anchor']]]}
              paint={{ 'fill-opacity': 0 }}
            />
            <Layer
              {...gisLayerProps('gis-elevation-bands')}
              type="fill"
              filter={['==', ['get', 'feature_kind'], 'elevation_band']}
              paint={{
                'fill-color': [
                  'interpolate',
                  ['linear'],
                  ['get', 'elevation_min_ft_us'],
                  800,
                  '#dbe7d0',
                  900,
                  '#bac797',
                  1040,
                  '#a88966',
                ],
                'fill-opacity': 0.12,
              }}
            />
            <Layer
              {...gisLayerProps('gis-boundary-fill')}
              type="fill"
              filter={[
                'all',
                ['==', ['geometry-type'], 'Polygon'],
                [
                  'any',
                  ['==', ['get', 'feature_kind'], 'boundary'],
                  ['!', ['has', 'feature_kind']],
                ],
              ]}
              paint={{ 'fill-color': '#8754c8', 'fill-opacity': 0.04 }}
            />
            <Layer
              {...gisLayerProps('gis-natural-areas')}
              type="fill"
              filter={[
                'all',
                ['==', ['geometry-type'], 'Polygon'],
                ['==', ['get', 'feature_kind'], 'natural_area'],
              ]}
              paint={{ 'fill-color': '#65994c', 'fill-opacity': 0.16 }}
            />
            <Layer
              {...gisLayerProps('gis-elevation-lines')}
              type="line"
              filter={['==', ['get', 'feature_kind'], 'elevation_band']}
              paint={{ 'line-color': '#7b705a', 'line-opacity': 0.38, 'line-width': 0.7 }}
            />
            <Layer
              {...gisLayerProps('gis-water')}
              type="fill"
              filter={[
                'all',
                ['==', ['geometry-type'], 'Polygon'],
                ['==', ['get', 'feature_kind'], 'water'],
              ]}
              paint={{
                'fill-color': '#459fd1',
                'fill-outline-color': '#277bb2',
                'fill-opacity': 0.7,
              }}
            />
            <Layer
              {...gisLayerProps('gis-roads')}
              type="fill"
              filter={[
                'all',
                ['==', ['geometry-type'], 'Polygon'],
                ['==', ['get', 'feature_kind'], 'road'],
              ]}
              paint={{ 'fill-color': '#9b9b94', 'fill-opacity': 0.65 }}
            />
            <Layer
              {...gisLayerProps('gis-field-fill')}
              testID="gis-field-fill"
              type="fill"
              filter={[
                'all',
                FIELD_CONTEXT,
                ['==', ['geometry-type'], 'Polygon'],
                ['!', DASHED_FIELD_LINE],
              ]}
              paint={fieldPaint.area}
            />
            <Layer
              {...gisLayerProps('gis-buildings')}
              type="fill"
              filter={[
                'all',
                ['==', ['geometry-type'], 'Polygon'],
                ['==', ['get', 'feature_kind'], 'building'],
              ]}
              paint={{
                'fill-color': '#b08766',
                'fill-outline-color': '#6d503a',
                'fill-opacity': 0.75,
              }}
            />
            <Layer
              {...gisLayerProps('gis-context-lines')}
              type="line"
              filter={[
                'all',
                ['==', ['geometry-type'], 'LineString'],
                ['in', ['get', 'feature_kind'], ['literal', ['water', 'road']]],
              ]}
              paint={{
                'line-color': ['match', ['get', 'feature_kind'], 'water', '#277bb2', '#9b9b94'],
                'line-width': 2,
              }}
            />
            <Layer
              {...gisLayerProps('gis-boundary-outline')}
              type="line"
              filter={[
                'all',
                ['==', ['geometry-type'], 'Polygon'],
                [
                  'any',
                  ['==', ['get', 'feature_kind'], 'boundary'],
                  ['!', ['has', 'feature_kind']],
                ],
              ]}
              paint={{ 'line-color': '#7442b5', 'line-width': 2, 'line-dasharray': [3, 2] }}
            />
            <Layer
              {...gisLayerProps('gis-field-lines')}
              testID="gis-field-lines"
              type="line"
              filter={[
                'all',
                FIELD_CONTEXT,
                ['!=', ['geometry-type'], 'Point'],
                ['!', DASHED_FIELD_LINE],
              ]}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={fieldPaint.line}
            />
            <Layer
              {...gisLayerProps('gis-field-dashed-lines')}
              testID="gis-field-dashed-lines"
              type="line"
              filter={['all', FIELD_CONTEXT, ['!=', ['geometry-type'], 'Point'], DASHED_FIELD_LINE]}
              paint={fieldPaint.dashedLine}
            />
            <Layer
              {...gisLayerProps('gis-signal-samples')}
              testID="gis-signal-samples"
              type="circle"
              filter={[
                'all',
                ['==', ['geometry-type'], 'Point'],
                ['==', ['get', 'feature_kind'], 'signal_observation'],
              ]}
              paint={{
                'circle-color': [
                  'match',
                  ['get', 'signal_class'],
                  signalClasses[0].label,
                  signalClasses[0].color,
                  ...signalClasses.slice(1).flatMap((c) => [c.label, c.color]),
                  '#555',
                ],
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 1.5, 17, 3.5, 19, 5],
                'circle-stroke-color': '#343434',
                'circle-stroke-width': 0.7,
                'circle-opacity': 0.9,
              }}
            />
            <Layer
              {...gisLayerProps('gis-trail-casing')}
              type="line"
              filter={[
                'all',
                ['==', ['geometry-type'], 'LineString'],
                ['any', ['==', ['get', 'feature_kind'], 'trail'], ['!', ['has', 'feature_kind']]],
              ]}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': ['get', '_display_trail_casing'], 'line-width': 7 }}
            />
            <Layer
              {...gisLayerProps('gis-trails')}
              type="line"
              filter={[
                'all',
                ['==', ['geometry-type'], 'LineString'],
                ['any', ['==', ['get', 'feature_kind'], 'trail'], ['!', ['has', 'feature_kind']]],
                ['==', ['get', '_display_trail_dashed'], false],
              ]}
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': ['get', '_display_trail_color'], 'line-width': 4 }}
            />
            <Layer
              {...gisLayerProps('gis-unnamed-connections')}
              type="line"
              filter={[
                'all',
                ['==', ['geometry-type'], 'LineString'],
                ['any', ['==', ['get', 'feature_kind'], 'trail'], ['!', ['has', 'feature_kind']]],
                ['==', ['get', '_display_trail_dashed'], true],
              ]}
              layout={{ 'line-cap': 'butt', 'line-join': 'round' }}
              paint={{
                'line-color': ['get', '_display_trail_color'],
                'line-width': 4,
                'line-dasharray': [2, 2],
              }}
            />
            <Layer
              {...gisLayerProps('gis-field-points')}
              testID="gis-field-points"
              type="circle"
              filter={['all', FIELD_CONTEXT, ['==', ['geometry-type'], 'Point']]}
              paint={fieldPaint.point}
            />
            <Layer
              {...gisLayerProps('gis-landmarks')}
              type="circle"
              filter={[
                'all',
                ['==', ['geometry-type'], 'Point'],
                ['!=', ['get', 'feature_kind'], 'signal_observation'],
                ['!', FIELD_CONTEXT],
                ['!', markers.filter],
              ]}
              paint={{
                'circle-color': [
                  'match',
                  ['get', 'landmark_kind'],
                  'source_annotation',
                  '#60646c',
                  '#007aff',
                ],
                'circle-radius': 6,
                'circle-stroke-color': '#fff',
                'circle-stroke-width': 2,
              }}
            />
            <Layer
              {...gisLayerProps('gis-model-markers')}
              type="symbol"
              filter={markers.filter}
              layout={{
                'icon-image': markers.image,
                'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.6, 17, 1],
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              }}
            />
            <Layer
              {...gisLayerProps('gis-elevation-labels')}
              type="symbol"
              minzoom={17}
              filter={['==', ['get', 'feature_kind'], 'elevation_band']}
              layout={{
                'text-field': [
                  'concat',
                  ['to-string', ['get', 'elevation_min_ft_us']],
                  '–',
                  ['to-string', ['get', 'elevation_max_ft_us']],
                  ' ftUS',
                ],
                'text-font': ['Noto Sans Regular'],
                'text-size': 11,
                'text-allow-overlap': false,
              }}
              paint={{ 'text-color': '#605644', 'text-halo-color': '#fff', 'text-halo-width': 1 }}
            />
            <Layer
              {...gisLayerProps('gis-trail-names')}
              type="symbol"
              minzoom={14}
              filter={[
                'all',
                ['==', ['geometry-type'], 'LineString'],
                ['==', ['get', 'feature_kind'], 'trail'],
                ['has', 'trail_id'],
                ['==', ['typeof', ['get', 'name']], 'string'],
                ['!=', ['get', 'name'], ''],
              ]}
              layout={{
                'symbol-placement': 'line-center',
                'text-field': ['get', 'name'],
                'text-font': ['Noto Sans Regular'],
                'text-size': 13,
                'text-offset': [0, -0.8],
                'text-rotation-alignment': 'viewport',
                'text-allow-overlap': false,
              }}
              paint={{ 'text-color': '#242424', 'text-halo-color': '#fff', 'text-halo-width': 2 }}
            />
            <Layer
              {...gisLayerProps('gis-field-labels')}
              type="symbol"
              filter={['all', FIELD_CONTEXT, ['!=', ['get', 'map_label'], '']]}
              layout={{
                'text-field': ['get', 'map_label'],
                'text-font': ['Noto Sans Regular'],
                'text-size': 13,
                'text-offset': [
                  'case',
                  ['==', ['geometry-type'], 'Point'],
                  ['literal', [0, 1.2]],
                  ['literal', [0, 0]],
                ],
                'text-max-width': 12,
              }}
              paint={{ 'text-color': '#232c36', 'text-halo-color': '#fff', 'text-halo-width': 2 }}
            />
            <Layer
              {...gisLayerProps('gis-landmark-names')}
              type="symbol"
              minzoom={16}
              filter={[
                'all',
                ['==', ['geometry-type'], 'Point'],
                ['!=', ['get', 'feature_kind'], 'signal_observation'],
                ['!', FIELD_CONTEXT],
                ['==', ['typeof', ['get', 'name']], 'string'],
              ]}
              layout={{
                'text-field': landmarkLabel,
                'text-font': ['Noto Sans Regular'],
                'text-size': 12,
                // Model badges are larger than the dots, so their names sit lower.
                'text-offset': [
                  'case',
                  markers.filter,
                  ['literal', [0, 2.2]],
                  ['literal', [0, 1.2]],
                ],
                'text-anchor': 'top',
                'text-allow-overlap': false,
                'text-max-width': 12,
              }}
              paint={{ 'text-color': '#242424', 'text-halo-color': '#fff', 'text-halo-width': 2 }}
            />
          </GeoJSONSource>
          {visibleTerrainKeys(snapshot).map((key) => (
            <ImageSource
              key={key}
              id={`terrain-${key}`}
              testID={`terrain-${key}`}
              url={
                key === 'supplied'
                  ? require('../../assets/terrain/supplied-hillshade.png')
                  : require('../../assets/terrain/usgs-hillshade.png')
              }
              coordinates={
                terrainAssets[key].coordinates as [
                  [number, number],
                  [number, number],
                  [number, number],
                  [number, number],
                ]
              }
            >
              <Layer
                {...terrainLayerProps(key)}
                type="raster"
                paint={{ 'raster-opacity': 0.35, 'raster-fade-duration': 0 }}
              />
            </ImageSource>
          ))}
          {location.fix && (
            <GeoJSONSource
              id="device-location"
              data={{
                type: 'Feature',
                geometry: {
                  type: 'Point',
                  coordinates: [location.fix.coords.longitude, location.fix.coords.latitude],
                },
                properties: {},
              }}
            >
              <Layer
                {...deviceLocationLayerProps}
                type="circle"
                paint={{
                  'circle-radius': 9,
                  'circle-color': '#007aff',
                  'circle-stroke-color': '#fff',
                  'circle-stroke-width': 3,
                }}
              />
            </GeoJSONSource>
          )}
          {location.fix && heading !== undefined && (
            <GeoJSONSource
              id="device-heading"
              testID="device-heading-source"
              data={headingCone(
                location.fix.coords.longitude,
                location.fix.coords.latitude,
                heading,
                headingZoom,
              )}
            >
              <Layer
                id="device-heading-cone"
                beforeId="device-location-dot"
                type="fill"
                paint={{
                  'fill-color': '#007aff',
                  'fill-opacity': 0.35,
                  'fill-outline-color': '#fff',
                }}
              />
            </GeoJSONSource>
          )}
        </Map>
      </View>
      {is3d && (
        <TerrainMap
          ref={terrain}
          trails={terrainPresentation}
          basemap={basemap}
          fix={outsideTerrain ? undefined : location.fix}
          view={terrainView}
          onViewChange={setTerrainView}
          onStatus={setTerrainStatus}
          onGesture={locationFollow.stop}
          onReturnTo2d={() => chooseMapMode('2d')}
          onRetryTrails={gis.retry}
        />
      )}

      <Animated.Text
        allowFontScaling={useNativeHeaderScaling}
        accessibilityLabel={`Base map attribution: ${is3d ? `${elevation.attribution} · ${basemap.attribution}` : basemap.attribution}`}
        style={[
          styles.attribution,
          { bottom: dockBottom + previewHeight + 36, fontSize: 10 * headerFontScale },
          dockAttributionStyle,
        ]}
      >
        {is3d ? `${elevation.attribution} · ${basemap.attribution}` : basemap.attribution}
      </Animated.Text>
      <View pointerEvents="none" style={[styles.tabBackdrop, { height: dockBottom }]} />

      <View
        pointerEvents="box-none"
        style={[
          styles.overlay,
          { top: headerTop, left: insets.left + 16, right: insets.right + 16 },
        ]}
      >
        <View
          testID="map-header"
          pointerEvents="box-none"
          onLayout={({ nativeEvent: { layout } }) => setHeaderHeight(layout.height)}
          style={styles.headerRow}
        >
          <View style={styles.header}>
            <Text
              accessibilityRole="header"
              allowFontScaling={useNativeHeaderScaling}
              maxFontSizeMultiplier={MAX_HEADER_FONT_SCALE}
              style={[styles.title, { fontSize: 18 * headerFontScale }]}
            >
              Cascade Springs Preserve
            </Text>
            <Text
              allowFontScaling={useNativeHeaderScaling}
              maxFontSizeMultiplier={MAX_HEADER_FONT_SCALE}
              style={[styles.subtitle, { fontSize: 15 * headerFontScale }]}
            >
              {is3d ? '3D terrain and trails · True scale' : 'Explore trails and boundaries'}
            </Text>
          </View>
          <MapButton label="Choose GIS layers" onPress={() => router.push('/layers')}>
            <SymbolView
              name={{ ios: 'square.3.layers.3d', android: 'layers', web: 'layers' }}
              size={25}
              style={styles.controlIcon}
              tintColor="#1c1c1e"
              aria-hidden
            />
          </MapButton>
        </View>
        {offTrail.showWarning && !details && (
          <OffTrailWarning onClose={offTrail.dismiss} onNeverShow={offTrail.hideForever} />
        )}
      </View>

      <Animated.ScrollView
        style={[
          styles.controls,
          {
            bottom: dockBottom + previewHeight + 20,
          },
          dockControlsStyle,
        ]}
        contentContainerStyle={styles.controlContent}
        bounces={false}
      >
        {is3d && (
          <MapButton label="Tilt 3D view" disabled={!ready} onPress={() => terrain.current?.tilt()}>
            <Text style={styles.secondaryText}>Tilt</Text>
          </MapButton>
        )}
        <MapButton
          label="Follow my location"
          hint={
            location.status === 'blocked' ? 'Open Settings to enable location access.' : undefined
          }
          disabled={!ready || locating || Boolean(outsideTerrain)}
          busy={locating}
          selected={locationFollow.following}
          onPress={followLocation}
        >
          {locating ? (
            <ActivityIndicator color="#007aff" aria-hidden />
          ) : (
            <SymbolView
              name={{
                ios: locationFollow.following ? 'location.fill' : 'location',
                android: 'near_me',
                web: 'my_location',
              }}
              size={27}
              style={[
                styles.controlIcon,
                Platform.OS === 'ios' &&
                  (locationFollow.following
                    ? styles.locationIconFilled
                    : styles.locationIconOutline),
              ]}
              tintColor={locationFollow.following ? '#007aff' : '#1c1c1e'}
              aria-hidden
            />
          )}
        </MapButton>
        <MapButton
          label="Return to preserve"
          disabled={!ready}
          onPress={() => {
            locationFollow.stop();
            (is3d ? terrain.current : camera.current)?.easeTo({
              center: PRESERVE_CENTER,
              zoom: INITIAL_ZOOM,
              bearing: 0,
              pitch: 0,
              duration: 300,
            });
          }}
        >
          <SymbolView
            name={{ ios: 'map', android: 'map', web: 'map' }}
            size={25}
            tintColor="#1c1c1e"
            style={styles.controlIcon}
            aria-hidden
          />
        </MapButton>
        <MapButton label="Zoom in" disabled={!ready} onPress={() => void zoomBy(1)}>
          <SymbolView
            name={{ ios: 'plus', android: 'add', web: 'add' }}
            size={27}
            tintColor="#1c1c1e"
            style={styles.controlIcon}
            aria-hidden
          />
        </MapButton>
        <MapButton label="Zoom out" disabled={!ready} onPress={() => void zoomBy(-1)}>
          <SymbolView
            name={{ ios: 'minus', android: 'remove', web: 'remove' }}
            size={27}
            tintColor="#1c1c1e"
            style={styles.controlIcon}
            aria-hidden
          />
        </MapButton>
      </Animated.ScrollView>

      <MapPanel
        height={dockHeight}
        previewHeight={previewHeight}
        bottom={dockBottom}
        summary={
          offTrail.status === 'off-trail'
            ? 'Off trail'
            : loadState === 'unavailable'
              ? 'Map unavailable'
              : location.fix
                ? 'Location on'
                : 'Location off'
        }
      >
        {!is3d && loadState === 'loading' && (
          <View style={styles.status}>
            <ActivityIndicator accessibilityLabel="Loading map" />
            <MapPanelText style={styles.subtitle}>Loading map…</MapPanelText>
          </View>
        )}
        {!is3d && loadState === 'unavailable' && (
          <View accessibilityLiveRegion="polite" style={styles.status}>
            <MapPanelText style={styles.subtitle}>
              {basemapLoad.reason === 'provider'
                ? 'This base map isn’t available right now.'
                : 'Map unavailable. Check your connection.'}
            </MapPanelText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Use Standard map"
              onPress={() => {
                if (basemap.id === DEFAULT_BASEMAP) basemapLoad.retry();
                else chooseBasemap(DEFAULT_BASEMAP);
              }}
              style={styles.secondaryAction}
            >
              <MapPanelText style={styles.secondaryText}>Use Standard map</MapPanelText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading map"
              onPress={() => {
                visibilityChanged.current = true;
                basemapLoad.retry();
              }}
              style={styles.retry}
            >
              <MapPanelText style={styles.retryText}>Retry</MapPanelText>
            </Pressable>
          </View>
        )}
        {ready && (
          <MapPanelText style={styles.subtitle}>
            {is3d ? 'Pan or pinch · Two fingers to tilt or rotate' : 'Pan or pinch to explore'}
          </MapPanelText>
        )}
        <View accessibilityLiveRegion="polite" style={styles.gisStatus}>
          <MapPanelText style={styles.note}>
            {outsideTerrain
              ? 'Your location is outside the 3D elevation coverage. You can still browse the preserve.'
              : locationMessage}
          </MapPanelText>
          {offTrail.status === 'off-trail' && (
            <MapPanelText testID="off-trail-status" style={styles.offTrail}>
              Off trail · Please return to a marked path when it&apos;s safe
            </MapPanelText>
          )}
          {location.fix?.coords.accuracy != null && (
            <MapPanelText style={styles.note}>
              Reported accuracy: about {Math.ceil(location.fix.coords.accuracy)} m
            </MapPanelText>
          )}
          {location.status === 'blocked' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open location settings"
              style={styles.retry}
              onPress={openLocationSettings}
            >
              <MapPanelText style={styles.retryText}>Open Settings</MapPanelText>
            </Pressable>
          ) : null}
          {location.status !== 'off' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Turn off map location"
              onPress={() => {
                locationFollow.stop();
                location.disable();
              }}
              style={styles.secondaryAction}
            >
              <MapPanelText style={styles.secondaryText}>Turn off location</MapPanelText>
            </Pressable>
          )}
          {settingsFailed && (
            <MapPanelText style={styles.note}>
              Could not open Settings. Open device Settings manually.
            </MapPanelText>
          )}
        </View>
        <View accessibilityLiveRegion="polite" style={styles.gisStatus}>
          {gis.status === 'unconfigured' && (
            <MapPanelText style={styles.note}>GIS API not configured. Basemap only.</MapPanelText>
          )}
          {gis.status === 'loading' && (
            <MapPanelText style={styles.note}>Loading GIS layers…</MapPanelText>
          )}
          {(gis.status === 'error' || gis.savedAt !== undefined || gis.refreshFailed) && (
            <View style={styles.status}>
              <MapPanelText style={styles.note}>
                {gis.savedAt !== undefined
                  ? `Saved GIS data · ${new Date(gis.savedAt).toLocaleString()}`
                  : gis.refreshFailed
                    ? 'GIS refresh failed. Showing previously loaded layers.'
                    : 'GIS layers unavailable. Basemap browsing still works.'}
              </MapPanelText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry GIS layers"
                onPress={gis.retry}
                style={styles.retry}
              >
                <MapPanelText style={styles.retryText}>Retry layers</MapPanelText>
              </Pressable>
            </View>
          )}
          {gis.status === 'empty' && (
            <MapPanelText style={styles.note}>No public GIS features available.</MapPanelText>
          )}
          {is3d && (
            <>
              <MapPanelText style={styles.gisTitle}>
                3D terrain · {terrainPresentation.collection.features.length} trail sections
              </MapPanelText>
              <MapPanelText style={styles.note}>
                Elevation {Math.floor(elevation.rangeMetres[0])}–
                {Math.ceil(elevation.rangeMetres[1])} m · USGS 3DEP
              </MapPanelText>
              <TrailLegend entries={terrainPresentation.legend} />
            </>
          )}
          {!is3d && snapshot && (
            <>
              <MapPanelText style={styles.gisTitle}>
                Public GIS · {snapshot.layers.length}{' '}
                {snapshot.layers.length === 1 ? 'layer' : 'layers'} ·{' '}
                {snapshot.collection.features.length}{' '}
                {snapshot.collection.features.length === 1 ? 'feature' : 'features'}
              </MapPanelText>
              <MapPanelText style={styles.note}>
                {[
                  snapshot.collection.features.some(
                    (f) =>
                      f.properties.feature_kind === 'boundary' ||
                      (!f.properties.feature_kind && f.geometry.type.includes('Polygon')),
                  )
                    ? 'Purple boundary'
                    : null,
                  snapshot.collection.features.some(
                    (f) =>
                      f.geometry.type.includes('Point') &&
                      f.properties.feature_kind !== 'signal_observation' &&
                      f.properties.feature_kind !== 'field_context',
                  )
                    ? 'Blue landmarks / gray annotations'
                    : null,
                  snapshot.collection.features.some((f) => f.properties.feature_kind === 'water')
                    ? 'Blue water'
                    : null,
                  snapshot.collection.features.some(
                    (f) => f.properties.feature_kind === 'natural_area',
                  )
                    ? 'Green areas'
                    : null,
                  snapshot.collection.features.some((f) => f.properties.feature_kind === 'road')
                    ? 'Gray roads'
                    : null,
                  snapshot.collection.features.some((f) => f.properties.feature_kind === 'building')
                    ? 'Brown buildings'
                    : null,
                  snapshot.collection.features.some(
                    (f) => f.properties.feature_kind === 'elevation_band',
                  )
                    ? 'Elevation bands · 20 ftUS'
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </MapPanelText>
              {snapshot.layers.length === 0 && originalSnapshot!.layers.length > 0 && (
                <MapPanelText style={styles.note}>
                  All GIS layers are hidden. Basemap browsing remains available.
                </MapPanelText>
              )}
              {trails && <TrailLegend entries={trails.legend} />}
              {hasSignal(snapshot) && <SignalLegend />}
              <FieldLegends groups={fieldKeys} />
              {snapshot.layers
                .filter(
                  (layer) =>
                    layer.layerType === 'field_context' &&
                    !fieldKeys.some(({ id }) => id === layer.layerId),
                )
                .map((layer) => (
                  <MapPanelText key={layer.layerId} style={styles.note}>
                    {layer.name}
                  </MapPanelText>
                ))}
            </>
          )}
        </View>
      </MapPanel>
      {!is3d && details && (
        <FeatureDetailSheet
          details={details}
          onClose={() => setSelection(undefined)}
          onViewBattlefield={
            ready && battleBounds && selection?.id === BATTLE_STORY_ID ? viewBattlefield : undefined
          }
        />
      )}
    </View>
  );
}

function MapButton({
  label,
  disabled = false,
  selected,
  busy,
  hint,
  onPress,
  children,
}: {
  label: string;
  disabled?: boolean;
  selected?: boolean;
  busy?: boolean;
  hint?: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled, selected, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        selected && styles.selectedButton,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f2f2f7', overflow: 'hidden' },
  map: { flex: 1 },
  // Keep the native viewport intact while the WebView covers it. A zero-sized
  // native surface invalidates tile loading and can lose the restored basemap.
  hiddenMap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: 0 },
  attribution: {
    position: 'absolute',
    left: 12,
    right: 80,
    backgroundColor: '#ffffffed',
    borderRadius: 4,
    padding: 3,
    color: '#242424',
  },
  overlay: { position: 'absolute', alignItems: 'flex-start', gap: 12 },
  headerRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  header: {
    flex: 1,
    maxWidth: 400,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 4,
    boxShadow: '0px 2px 8px rgba(0,0,0,0.1)',
  },
  title: { fontWeight: '700', color: '#000' },
  subtitle: { color: '#3a3a3c' },
  controls: { position: 'absolute', right: 12, width: 60 },
  controlContent: { gap: 8, padding: 4 },
  button: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 1px 4px rgba(0,0,0,0.12)',
  },
  // Android SymbolView renders Text inside its fixed-size box. Center the glyph
  // layout as well as the box instead of aligning the font line to its top edge.
  controlIcon: { alignItems: 'center', justifyContent: 'center' },
  // The SF arrows carry more visual weight toward their upper-right tip.
  // Values are points; keep the spinner and the 52-point hit target centered.
  locationIconOutline: { transform: [{ translateY: 1 }] },
  locationIconFilled: { transform: [{ translateX: -1 }, { translateY: 2 }] },
  selectedButton: { backgroundColor: '#d7edff' },
  dimmed: { opacity: 0.5 },
  tabBackdrop: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  note: { fontSize: 13, lineHeight: 19, color: '#60646c' },
  gisStatus: { gap: 4 },
  offTrail: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: '#2f6b2f' },
  gisTitle: { fontSize: 15, fontWeight: '600', color: '#1c1c1e' },
  retry: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    backgroundColor: '#007aff',
    borderRadius: 12,
  },
  retryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  secondaryAction: { minHeight: 44, justifyContent: 'center' },
  secondaryText: { color: '#007aff', fontSize: 16 },
});
