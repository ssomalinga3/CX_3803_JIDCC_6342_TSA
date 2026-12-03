import { featureDetails } from '@/data/feature-details';
import {
  featureStories,
  featureStory,
  READ_MORE_LABEL,
  storyLabelField,
} from '@/data/feature-stories';
import type { GisSnapshot } from '@/data/gis';
import poiMedia from '@/data/poi-media.json';

const { readFileSync, existsSync } = jest.requireActual<{
  readFileSync: (path: string, encoding: string) => string;
  existsSync: (path: string) => boolean;
}>('node:fs');
const pdfMap = JSON.parse(readFileSync('../data/cascade-springs-gis/pdf-map.geojson', 'utf8'));
type SourceFeature = GisSnapshot['collection']['features'][number];
const sourceFeatures: SourceFeature[] = pdfMap.features;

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
    expect(entry.source.url).toMatch(/^https:\/\/cascadespringsnature\.org\/wp-content\/uploads\//);
    expect(entry.source.page).toMatch(/^https:\/\/cascadespringsnature\.org\//);
    expect(entry.source.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(entry.credit).toMatch(/Cascade Springs Nature (Conservancy|Preserve)/);
    // Archive paths are relative; the archive itself stays outside the repository.
    expect(entry.source.archivePath).toMatch(/^site\//);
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
  expect(pairs.size).toBe(4);
  expect([...pairs.values()].join(' ')).not.toMatch(/My Maps annotation/);
  expect(storyLabelField([`${layer.layerId}/csnp-pdf-poi-quarry`])).toEqual(['get', 'name']);
});
