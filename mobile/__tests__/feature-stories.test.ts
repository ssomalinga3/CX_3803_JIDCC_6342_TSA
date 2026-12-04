import { featureDetails } from '@/data/feature-details';
import {
  featureStories,
  featureStory,
  READ_MORE_LABEL,
  storyLabelField,
} from '@/data/feature-stories';
import type { GisSnapshot } from '@/data/gis';
import { featureModel } from '@/data/feature-models';
import { mapMarkerImages, mapMarkerStyle, photoMarkerIds } from '@/data/map-markers';
import poiMedia from '@/data/poi-media.json';

const { readFileSync, existsSync } = jest.requireActual<{
  readFileSync: (path: string, encoding: string) => string;
  existsSync: (path: string) => boolean;
}>('node:fs');
const read = (file: string) =>
  JSON.parse(readFileSync(`../data/cascade-springs-gis/${file}`, 'utf8')).features;
type SourceFeature = GisSnapshot['collection']['features'][number];
// The supplied map's landmarks plus the curated interpretive points.
const sourceFeatures: SourceFeature[] = [
  ...read('pdf-map.geojson'),
  ...read('interpretive-points.geojson'),
];

const layer = {
  layerId: 'cascade-map-landmarks',
  name: 'Landmarks',
  description: '',
  layerType: 'landmark',
  pillar: null,
  source: 'Supplied CSNP trail map PDF and My Maps annotations',
  isDemo: false,
  featuresUrl: '/api/v1/layers/cascade-map-landmarks/features',
};
// Snapshot IDs are `${layerId}/${sourceFeatureId}`, as in the loaded app.
const landmarks = sourceFeatures
  .filter((feature) => feature.properties.feature_kind === 'landmark')
  .map((feature) => ({ ...feature, id: `${layer.layerId}/${feature.id}` }));
const snapshot: GisSnapshot = {
  layers: [layer],
  collection: { type: 'FeatureCollection', features: landmarks },
  bounds: null,
  featureLayers: new Map(landmarks.map((feature) => [String(feature.id), layer])),
};
const details = (sourceId: string) => featureDetails(snapshot, `${layer.layerId}/${sourceId}`)!;

test('stories match current landmark IDs and leave marker geometry unchanged', () => {
  const ids = new Set(sourceFeatures.map((feature) => feature.id));
  expect([...featureStories.keys()].sort()).toEqual([
    'cascade-map-a5fbda05ca7ec64e',
    'csnc-interpretive-battle-of-utoy-creek',
    'csnp-pdf-poi-boilerhouse',
    'csnp-pdf-poi-waterfall',
    'csnp-pdf-poi-wildlife-frog-pond',
  ]);
  for (const id of featureStories.keys()) expect(ids.has(id)).toBe(true);
  // Matching is by the full source ID suffix, never by name or position.
  expect(featureStory('cascade-map-landmarks/x-csnp-pdf-poi-waterfall')).toBeUndefined();
  expect(featureStory('csnp-pdf-poi-waterfall')).toBeUndefined();
  const before = JSON.stringify(sourceFeatures.map((feature) => feature.geometry));
  details('csnp-pdf-poi-waterfall');
  expect(JSON.stringify(sourceFeatures.map((feature) => feature.geometry))).toBe(before);
});

test('story sheets keep source attribution, existing 3D models and the inert source text', () => {
  const springhouse = details('cascade-map-a5fbda05ca7ec64e');
  expect(springhouse.title).toBe('Springhouse');
  expect(springhouse.model?.label).toMatch(/springhouse/);
  expect(springhouse.description).toMatch(/^This small stone springhouse/);
  expect(springhouse.fields).toContainEqual({
    label: 'Source label',
    value: 'Spring (My Maps annotation)',
  });
  // The original annotation stays readable as text; its photo URL is not loaded.
  const source = springhouse.fields.find((field) => field.label === 'Source description');
  expect(source?.value).toMatch(/^View trail details and photos: http/);
  expect(source?.value).not.toMatch(/<img|googleusercontent/);
  expect(springhouse.fields).toContainEqual({ label: 'Source', value: layer.source });

  const boilerhouse = details('csnp-pdf-poi-boilerhouse');
  expect(boilerhouse.title).toBe('Boilerhouse and Greenhouse Ruins');
  expect(boilerhouse.model?.label).toMatch(/boiler/);
  expect(boilerhouse.fields.map((field) => field.label)).not.toContain('Source label');

  const falls = details('csnp-pdf-poi-waterfall');
  expect(falls.title).toBe('Cascade Falls');
  expect(falls.model).toBeUndefined();
  expect(falls.fields).toContainEqual({ label: 'Source label', value: 'Waterfall' });
  expect(falls.fields.map((field) => field.label)).toContain('My Maps annotation');
});

test('points without a reliable story keep their existing details', () => {
  const quarry = details('csnp-pdf-poi-quarry');
  expect(quarry.story).toBeUndefined();
  expect(quarry.title).toBe('Quarry');
  expect(quarry.description).toBe('Quarry');
  expect(quarry.fields.map((field) => field.label)).not.toContain('Source label');
  const bridge = details('csnp-pdf-poi-bridge');
  expect(bridge.story).toBeUndefined();
  expect(bridge.description).toBe('No description available.');
});

test('every story opens with text and a photo and ends with one Conservancy link', () => {
  for (const [id, story] of featureStories) {
    expect([id, 'text' in story.lead[0]]).toEqual([id, true]);
    expect(story.lead.some((block) => 'image' in block)).toBe(true);
    expect(story.readMore).toMatch(/^https:\/\/cascadespringsnature\.org\/[a-z0-9-/]+\/$/);
    for (const resource of story.resources) {
      expect(resource.url).toMatch(/^https:\/\//);
      expect(resource.note).toMatch(/^Optional external resource\./);
    }
    const headings = story.sections.map((section) => section.heading);
    expect(new Set(headings).size).toBe(headings.length);
  }
  expect(READ_MORE_LABEL).toBe('Read more on the Cascade Springs Nature Conservancy website');
});

test('every image is a bundled, credited copy with alt text, caption and its original URL', () => {
  const used = new Set<string>();
  for (const story of featureStories.values()) {
    const blocks = [story.lead, ...story.sections.map((section) => section.blocks)].flat();
    for (const block of blocks) {
      if (!('image' in block)) continue;
      const { image } = block;
      used.add(image.id);
      const entry = poiMedia.media.find((item) => item.id === image.id)!;
      expect(image.source).toBeDefined();
      expect(image.alt.length).toBeGreaterThan(20);
      expect(image.caption.length).toBeGreaterThan(20);
      expect(image.credit).toBe(entry.credit);
      expect(image.sourceUrl).toBe(entry.source.url);
      expect(image.aspectRatio).toBeCloseTo(entry.width / entry.height);
    }
  }
  for (const entry of poiMedia.media) {
    expect(used.has(entry.id)).toBe(true);
    expect(existsSync(`assets/poi/${entry.file}`)).toBe(true);
    expect(entry.source.sha256).toMatch(/^[0-9a-f]{64}$/);
    if ('collection' in entry.source && entry.source.collection === 'wikimedia-commons') {
      // Outside images must be public domain and say so in the credit.
      expect('license' in entry && entry.license).toMatch(/^Public domain/);
      expect(entry.credit).toMatch(/Public domain/);
      expect(entry.source.url).toMatch(/^https:\/\/upload\.wikimedia\.org\//);
      expect(entry.source.page).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    } else {
      expect(entry.source.url).toMatch(
        /^https:\/\/cascadespringsnature\.org\/wp-content\/uploads\//,
      );
      expect(entry.source.page).toMatch(/^https:\/\/cascadespringsnature\.org\//);
      expect(entry.credit).toMatch(/Cascade Springs Nature (Conservancy|Preserve)/);
      // Archive paths are relative; the archive itself stays outside the repository.
      expect(entry.source.archivePath).toMatch(/^site\//);
    }
  }
});

test('map labels use story titles for storied landmarks and source names elsewhere', () => {
  const ids = landmarks.map((feature) => String(feature.id));
  const field = storyLabelField(ids) as unknown[];
  expect(field[0]).toBe('match');
  expect(field.at(-1)).toEqual(['get', 'name']);
  const pairs = new Map<string, unknown>();
  for (let i = 2; i < field.length - 1; i += 2) pairs.set(field[i] as string, field[i + 1]);
  expect(pairs.get(`${layer.layerId}/cascade-map-a5fbda05ca7ec64e`)).toBe('Springhouse');
  expect(pairs.get(`${layer.layerId}/csnp-pdf-poi-waterfall`)).toBe('Cascade Falls');
  expect(pairs.size).toBe(5);
  expect([...pairs.values()].join(' ')).not.toMatch(/My Maps annotation/);
  expect(storyLabelField([`${layer.layerId}/csnp-pdf-poi-quarry`])).toEqual(['get', 'name']);
});

test('points with a story photo get a photo badge; 3D-model points keep their model badge', () => {
  const ids = landmarks.map((feature) => String(feature.id));
  const withPhoto = [...featureStories]
    .filter(([id, story]) =>
      [story.lead, ...story.sections.map((section) => section.blocks)]
        .flat()
        .some((block) => 'image' in block),
    )
    .map(([id]) => id)
    .filter((id) => !featureModel(`${layer.layerId}/${id}`));
  expect([...photoMarkerIds].sort()).toEqual(withPhoto.sort());
  const style = mapMarkerStyle(ids);
  const match = style.image as unknown as unknown[];
  const pairs = new Map<unknown, unknown>();
  for (let i = 2; i < match.length - 1; i += 2) pairs.set(match[i], match[i + 1]);
  const at = (id: string) => pairs.get(`${layer.layerId}/${id}`);
  expect(at('csnp-pdf-poi-waterfall')).toBe('photo-marker:csnp-pdf-poi-waterfall');
  expect(at('csnp-pdf-poi-wildlife-frog-pond')).toBe(
    'photo-marker:csnp-pdf-poi-wildlife-frog-pond',
  );
  expect(at('csnp-pdf-poi-boilerhouse')).toBe('model-marker:csnp-pdf-poi-boilerhouse');
  expect(at('cascade-map-a5fbda05ca7ec64e')).toBe('model-marker:cascade-map-a5fbda05ca7ec64e');
  expect(at('csnp-pdf-poi-quarry')).toBeUndefined();
  expect(style.ids).toHaveLength(5);
  for (const name of pairs.values()) expect(mapMarkerImages[name as string]).toBeDefined();
});

test('the Battle of Utoy Creek point is a cited interpretive point with its positioning shown', () => {
  const battle = details('csnc-interpretive-battle-of-utoy-creek');
  expect(battle.title).toBe('Battle of Utoy Creek');
  expect(battle.model).toBeUndefined();
  expect(battle.description).toMatch(/^In August 1864/);
  const positioning = battle.fields.find((field) => field.label === 'Positioning');
  const source = sourceFeatures.find(
    (feature) => feature.id === 'csnc-interpretive-battle-of-utoy-creek',
  );
  expect(positioning?.value).toBe(source?.properties.positioning);
  expect(positioning?.value).toMatch(/not a surveyed battle line or earthwork\.$/);
  expect(battle.fields.map((field) => field.label)).not.toContain('Source label');
  const images = [battle.story!.lead, ...battle.story!.sections.map((s) => s.blocks)]
    .flat()
    .flatMap((block) => ('image' in block ? [block.image.id] : []));
  expect(images).toEqual(['utoy-creek-battlefield-map', 'utoy-creek-1864-map']);
});
