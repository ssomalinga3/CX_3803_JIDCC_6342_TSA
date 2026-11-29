import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';

import { FeatureDetailSheet } from '@/components/feature-detail-sheet';
import { ModelViewer } from '@/components/model-viewer';
import { featureDetails } from '@/data/feature-details';
import { featureModel, type FeatureModel } from '@/data/feature-models';
import { assembleGisSnapshot } from '@/data/gis';
import { modelDocument, parseModelViewerMessage } from '@/data/model-viewer-html';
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
  expect(webview.props.source.html).toContain('const glbBase64="Z2xURg=="');
  expect(webview.props.allowFileAccess).toBe(false);
  expect(webview.props.onShouldStartLoadWithRequest({ url: 'https://example.com' })).toBe(false);

  // Messages from another page or session are ignored.
  await fireEvent(webview, 'message', {
    nativeEvent: { data: JSON.stringify({ version: 1, session: 'other', type: 'loaded' }) },
  });
  expect(screen.getByTestId('model-viewer-poster')).toBeOnTheScreen();

  await message({ type: 'loaded' });
  expect(screen.queryByTestId('model-viewer-poster')).toBeNull();
  expect(screen.getByText('Drag to orbit · pinch to zoom')).toBeOnTheScreen();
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

test('the page is offline-only and validates its messages', () => {
  const html = modelDocument({ glbBase64: 'AAAA', session: 's1', viewDirection: [0, 0, 1] });
  expect(html).toContain("default-src 'none'");
  // No real network origins: only XML namespaces and the inert, never-fetched
  // placeholder base for three's unused Draco decoder paths.
  expect(html).not.toMatch(/https?:\/\/(?!www\.w3\.org|model\.cascade\.invalid\/renderer\/)/);
  // Embedded data cannot close the script element.
  expect(
    modelDocument({ glbBase64: '</script>', session: 's', viewDirection: [0, 0, 1] }),
  ).not.toContain('glbBase64="</script>');
  expect(parseModelViewerMessage('{"version":1,"session":"s1","type":"loaded"}', 's1')).toEqual({
    type: 'loaded',
  });
  expect(
    parseModelViewerMessage('{"version":1,"session":"s1","type":"drag","active":1}', 's1'),
  ).toBe(undefined);
  expect(
    parseModelViewerMessage('{"version":1,"session":"s1","type":"error","code":"x"}', 's1'),
  ).toBe(undefined);
  expect(parseModelViewerMessage('not json', 's1')).toBeUndefined();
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
