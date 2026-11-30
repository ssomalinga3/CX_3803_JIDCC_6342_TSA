import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';

import { FeatureDetailSheet } from '@/components/feature-detail-sheet';
import { ModelViewer } from '@/components/model-viewer';
import { featureDetails } from '@/data/feature-details';
import {
  featureModel,
  modelMarkerImages,
  modelMarkerStyle,
  type FeatureModel,
} from '@/data/feature-models';
import { assembleGisSnapshot } from '@/data/gis';
import {
  MODEL_CHUNK_CHARS,
  modelChunkScripts,
  modelDocument,
  parseModelViewerMessage,
} from '@/data/model-viewer-html';
import { layer } from './fixtures/gis';

const { mockInjectJavaScript } = jest.requireMock('react-native-webview');
const { readFileSync } = jest.requireActual<{
  readFileSync: (path: string, encoding: string) => string;
}>('fs');

const mockDownload = jest.fn();
jest.mock('expo-asset', () => ({
  Asset: { fromModule: () => ({ downloadAsync: mockDownload }) },
}));
jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation(() => ({ base64: async () => 'Z2xURg==' })),
}));

const model: FeatureModel = {
  label: 'Test model',
  glb: 1,
  poster: { uri: 'poster' },
  posterAspectRatio: 1.25,
  viewDirection: [0.5, 0.3, 0.8],
  marker: 1,
};

beforeEach(() => {
  mockDownload.mockReset().mockResolvedValue({ localUri: 'file:///model.glb' });
  mockInjectJavaScript.mockClear();
});

async function message(data: object) {
  const webview = await screen.findByTestId('model-viewer-webview');
  const html: string = webview.props.source.html;
  const session = JSON.parse(html.match(/const session=("[^"]+")/)![1]);
  await fireEvent(webview, 'message', {
    nativeEvent: { data: JSON.stringify({ version: 1, session, ...data }) },
  });
}

test('shows the poster until the baked model draws, then hands over to the 3D view', async () => {
  await render(<ModelViewer model={model} />);
  expect(screen.getByTestId('model-viewer-poster')).toBeOnTheScreen();
  expect(screen.getByText('Loading 3D model…')).toBeOnTheScreen();
  const webview = await screen.findByTestId('model-viewer-webview');
  // The GLB is injected after the page is ready, never inlined: Android's
  // WebView loads multi-megabyte inline HTML as an empty page.
  expect(webview.props.source.html).not.toContain('Z2xURg==');
  expect(webview.props.allowFileAccess).toBe(false);
  expect(webview.props.onShouldStartLoadWithRequest({ url: 'https://example.com' })).toBe(false);

  // Messages from another page or session are ignored.
  await fireEvent(webview, 'message', {
    nativeEvent: { data: JSON.stringify({ version: 1, session: 'other', type: 'loaded' }) },
  });
  expect(screen.getByTestId('model-viewer-poster')).toBeOnTheScreen();

  await message({ type: 'ready' });
  expect(mockInjectJavaScript.mock.calls).toEqual([
    ['window.modelChunk&&window.modelChunk("model","Z2xURg==",true);true;'],
  ]);
  await message({ type: 'loaded' });
  expect(screen.queryByTestId('model-viewer-poster')).toBeNull();
  expect(screen.queryByText('Loading 3D model…')).toBeNull();
  // No instructions over the model; screen readers get them as the hint.
  expect(screen.queryByText(/Drag to orbit/)).toBeNull();
});

test('a model with water gets its water GLB after the model, never inlined', async () => {
  await render(<ModelViewer model={{ ...model, water: { glb: 2, duration: 44, startTime: 6 } }} />);
  const webview = await screen.findByTestId('model-viewer-webview');
  expect(webview.props.source.html).toContain('const water={"duration":44,"startTime":6}');
  await message({ type: 'ready' });
  expect(mockInjectJavaScript.mock.calls.map(([js]: [string]) => js)).toEqual([
    'window.modelChunk&&window.modelChunk("model","Z2xURg==",true);true;',
    'window.modelChunk&&window.modelChunk("water","Z2xURg==",true);true;',
  ]);
});

test('falls back to the poster with Retry when WebGL or the model fails', async () => {
  await render(<ModelViewer model={model} />);
  await message({ type: 'error', code: 'webgl' });
  expect(screen.getByTestId('model-viewer-poster')).toBeOnTheScreen();
  expect(screen.queryByTestId('model-viewer-webview')).toBeNull();
  expect(screen.getByText('3D view unavailable')).toBeOnTheScreen();

  await userEvent.setup().press(screen.getByRole('button', { name: 'Retry 3D view' }));
  expect(await screen.findByTestId('model-viewer-webview')).toBeOnTheScreen();
  expect(mockDownload).toHaveBeenCalledTimes(2);
});

test('an unreadable model asset shows the fallback instead of loading forever', async () => {
  mockDownload.mockResolvedValue({ localUri: null });
  await render(<ModelViewer model={model} />);
  expect(await screen.findByText('3D view unavailable')).toBeOnTheScreen();
});

test('touching or dragging the model locks the sheet scroll; screen readers can rotate it', async () => {
  const dragging = jest.fn();
  await render(<ModelViewer model={model} onDraggingChange={dragging} />);
  const stage = screen.getByTestId('model-viewer');
  await fireEvent(stage, 'touchStart');
  await fireEvent(stage, 'touchEnd');
  await message({ type: 'drag', active: true });
  await message({ type: 'drag', active: false });
  expect(dragging.mock.calls).toEqual([[true], [false], [true], [false]]);

  expect(stage.props.accessibilityRole).toBe('adjustable');
  await fireEvent(stage, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  await fireEvent(stage, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(mockInjectJavaScript.mock.calls.map(([js]: [string]) => js)).toEqual([
    'window.rotateModel&&window.rotateModel(30);true;',
    'window.rotateModel&&window.rotateModel(-30);true;',
  ]);
});

test('the page renders at most once per screen refresh while orbiting', async () => {
  // Run the real viewer script against minimal three.js fakes and a manual
  // requestAnimationFrame queue. A scheduling bug once queued two frames per
  // frame, so renders multiplied every refresh and the view stuttered.
  const html = modelDocument({ session: 's', viewDirection: [0, 0, 1] });
  const viewer = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  let renders = 0;
  let queue: (() => void)[] = [];
  const listeners: Record<string, (() => void)[]> = {};
  let moving = true;
  class Controls {
    target = { copy: () => {} };
    addEventListener(type: string, fn: () => void) {
      (listeners[type] ??= []).push(fn);
    }
    update() {
      if (moving) for (const fn of listeners.change ?? []) fn();
      return moving;
    }
  }
  const stub = class {
    [key: string]: unknown;
  };
  const THREE = {
    WebGLRenderer: class {
      domElement = { addEventListener: () => {} };
      setPixelRatio() {}
      setSize() {}
      setClearColor() {}
      render() {
        renders++;
      }
      dispose() {}
      forceContextLoss() {}
    },
    Scene: stub,
    PMREMGenerator: class {
      fromScene() {
        return { texture: {} };
      }
      dispose() {}
    },
    PerspectiveCamera: class {
      updateProjectionMatrix() {}
    },
    NoToneMapping: 0,
    SRGBColorSpace: 'srgb',
  };
  const win = {
    ModelRenderer: {
      THREE,
      OrbitControls: Controls,
      RoomEnvironment: stub,
      DRACOLoader: class {
        setDecoderPath() {}
      },
      GLTFLoader: class {
        setDRACOLoader() {
          return this;
        }
        parse(buffer: ArrayBuffer) {
          parsed.push(new Uint8Array(buffer));
        }
      },
    },
    addEventListener: () => {},
    devicePixelRatio: 3,
  } as Record<string, unknown>;
  const parsed: Uint8Array[] = [];
  new Function(
    'window',
    'document',
    'innerWidth',
    'innerHeight',
    'addEventListener',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'atob',
    'matchMedia',
    viewer,
  )(
    win,
    { body: { appendChild: () => {} }, addEventListener: () => {}, hidden: false },
    400,
    300,
    () => {},
    (fn: () => void) => queue.push(fn),
    () => {},
    atob,
    () => ({ matches: false }),
  );

  // GLB chunks injected after 'ready' reassemble into the original bytes.
  const bytes = Uint8Array.from({ length: 1000 }, (_, i) => (i * 7) % 256);
  const base64 = btoa(String.fromCharCode(...bytes));
  const chunk = win.modelChunk as (name: string, part: string, done: boolean) => void;
  chunk('model', base64.slice(0, 400), false);
  chunk('model', base64.slice(400), true);
  chunk('model', 'AAAA', true); // late or repeated data is ignored
  await Promise.resolve();
  expect(parsed).toEqual([bytes]);

  for (const fn of listeners.start ?? []) fn(); // a finger lands and starts orbiting
  for (let refresh = 0; refresh < 10; refresh++) {
    const due = queue;
    queue = [];
    const before = renders;
    for (const fn of due) fn();
    expect(renders - before).toBeLessThanOrEqual(1);
    expect(queue.length).toBeLessThanOrEqual(1);
  }
  moving = false; // released: damping settles, then drawing stops entirely
  for (let refresh = 0; refresh < 10; refresh++) {
    const due = queue;
    queue = [];
    for (const fn of due) fn();
  }
  expect(queue).toHaveLength(0);
});

test('injected chunks are whole base64 quanta and only the last one finishes', () => {
  const base64 = 'A'.repeat(MODEL_CHUNK_CHARS * 2 + 8);
  const scripts = modelChunkScripts('model', base64);
  expect(scripts).toHaveLength(3);
  expect(MODEL_CHUNK_CHARS % 4).toBe(0);
  expect(scripts.map((js) => js.endsWith('true);true;'))).toEqual([false, false, true]);
  expect(scripts.join('').match(/A/g)).toHaveLength(base64.length);
  expect(modelChunkScripts('model', '')).toEqual([
    'window.modelChunk&&window.modelChunk("model","",true);true;',
  ]);
});

test('the page is offline-only and validates its messages', () => {
  const html = modelDocument({ session: 's1', viewDirection: [0, 0, 1] });
  expect(html).toContain("default-src 'none'");
  // No real network origins: only XML namespaces and the inert, never-fetched
  // placeholder base for three's unused Draco decoder paths.
  expect(html).not.toMatch(/https?:\/\/(?!www\.w3\.org|model\.cascade\.invalid\/renderer\/)/);
  expect(parseModelViewerMessage('{"version":1,"session":"s1","type":"loaded"}', 's1')).toEqual({
    type: 'loaded',
  });
  expect(parseModelViewerMessage('{"version":1,"session":"s1","type":"ready"}', 's1')).toEqual({
    type: 'ready',
  });
  expect(
    parseModelViewerMessage('{"version":1,"session":"s1","type":"drag","active":1}', 's1'),
  ).toBe(undefined);
  expect(
    parseModelViewerMessage('{"version":1,"session":"s1","type":"error","code":"x"}', 's1'),
  ).toBe(undefined);
  expect(parseModelViewerMessage('not json', 's1')).toBeUndefined();
});

test('reflections come from the baked scene lights when the bake provides them', () => {
  const environment = {
    lights: [
      {
        position: [0, 4, 0],
        direction: [0, -1, 0],
        up: [0, 0, 1],
        size: [2, 2],
        disk: false,
        radiance: [1, 0.9, 0.8],
      },
    ],
    sky: [0.01, 0.01, 0.01],
  };
  const lit = modelDocument({ session: 's', viewDirection: [0, 0, 1], environment });
  expect(lit).toContain(`const environment=${JSON.stringify(environment)}`);
  const studio = modelDocument({ session: 's', viewDirection: [0, 0, 1] });
  expect(studio).toContain('const environment=null');
  expect(studio).toContain('const framing=null');
  // The opening view is framed like the poster, measured when it was rendered.
  const boiler = featureModel('layer/csnp-pdf-poi-boilerhouse')!;
  expect(boiler.posterFraming!.fill).toHaveLength(2);
  expect(boiler.posterFraming!.center).toHaveLength(2);
  expect(
    featureModel('layer/csnp-pdf-poi-boilerhouse')!.environment!.lights.length,
  ).toBeGreaterThan(0);
});

test('the boilerhouse landmark from the PDF map opens with its 3D model; others do not', async () => {
  const pdf = JSON.parse(readFileSync('../data/cascade-springs-gis/pdf-map.geojson', 'utf8'));
  const boiler = pdf.features.find((f: { id: string }) => f.id === 'csnp-pdf-poi-boilerhouse');
  const other = pdf.features.find((f: { id: string }) => f.id === 'csnp-pdf-poi-quarry');
  // Built like the app's snapshot, whose IDs are `${layerId}/${sourceFeatureId}`.
  const snapshot = assembleGisSnapshot(
    [layer],
    [{ type: 'FeatureCollection', features: [boiler, other] }],
  );
  const boilerId = `${layer.layerId}/csnp-pdf-poi-boilerhouse`;
  const details = featureDetails(snapshot, boilerId)!;
  expect(details.title).toBe('Boilerhouse and Greenhouse Ruins');
  expect(details.model).toBe(featureModel(boilerId));
  expect(details.model!.viewDirection).toHaveLength(3);
  expect(featureDetails(snapshot, `${layer.layerId}/csnp-pdf-poi-quarry`)!.model).toBeUndefined();
  expect(featureModel('csnp-pdf-poi-boilerhouse-annex')).toBeUndefined();

  await render(<FeatureDetailSheet details={details} onClose={jest.fn()} />);
  expect(screen.getByTestId('model-viewer')).toBeOnTheScreen();
  expect(await screen.findByTestId('model-viewer-webview')).toBeOnTheScreen();
});

test('features with a 3D model get a badge on the map instead of a plain dot', () => {
  const boilerId = `${layer.layerId}/csnp-pdf-poi-boilerhouse`;
  const quarryId = `${layer.layerId}/csnp-pdf-poi-quarry`;
  const style = modelMarkerStyle([quarryId, boilerId]);
  expect(style.ids).toEqual([boilerId]);
  expect(style.filter).toEqual(['in', ['id'], ['literal', [boilerId]]]);
  expect(style.image).toEqual([
    'match',
    ['id'],
    boilerId,
    'model-marker:csnp-pdf-poi-boilerhouse',
    '',
  ]);
  expect(modelMarkerImages['model-marker:csnp-pdf-poi-boilerhouse']).toBe(
    featureModel(boilerId)!.marker,
  );
  expect(modelMarkerStyle([quarryId])).toMatchObject({ ids: [], image: '' });
});

test('the spring nearer the boilerhouse opens with the springhouse model; the other spring does not', async () => {
  const pdf = JSON.parse(readFileSync('../data/cascade-springs-gis/pdf-map.geojson', 'utf8'));
  const ids = ['cascade-map-a5fbda05ca7ec64e', 'csnp-pdf-poi-wildlife-frog-pond'];
  const snapshot = assembleGisSnapshot(
    [layer],
    [
      {
        type: 'FeatureCollection',
        features: pdf.features.filter((f: { id: string }) => ids.includes(f.id)),
      },
    ],
  );
  const springId = `${layer.layerId}/cascade-map-a5fbda05ca7ec64e`;
  const details = featureDetails(snapshot, springId)!;
  expect(details.model).toBe(featureModel(springId));
  expect(details.model!.label).toMatch(/springhouse/);
  expect(details.model!.environment!.lights.length).toBeGreaterThan(0);
  expect(details.model).not.toBe(featureModel(`${layer.layerId}/csnp-pdf-poi-boilerhouse`));
  expect(
    featureDetails(snapshot, `${layer.layerId}/csnp-pdf-poi-wildlife-frog-pond`)!.model,
  ).toBeUndefined();

  await render(<FeatureDetailSheet details={details} onClose={jest.fn()} />);
  expect(await screen.findByTestId('model-viewer-webview')).toBeOnTheScreen();
});

test('the springhouse gets its own map badge', () => {
  const springId = `${layer.layerId}/cascade-map-a5fbda05ca7ec64e`;
  const boilerId = `${layer.layerId}/csnp-pdf-poi-boilerhouse`;
  const style = modelMarkerStyle([boilerId, springId]);
  expect(style.ids).toEqual([boilerId, springId]);
  expect(style.image).toEqual([
    'match',
    ['id'],
    boilerId,
    'model-marker:csnp-pdf-poi-boilerhouse',
    springId,
    'model-marker:cascade-map-a5fbda05ca7ec64e',
    '',
  ]);
  expect(modelMarkerImages['model-marker:cascade-map-a5fbda05ca7ec64e']).toBe(
    featureModel(springId)!.marker,
  );
});
