import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FeatureDetailSheet } from '@/components/feature-detail-sheet';
import { openExternalPage } from '@/components/feature-story';
import { featureStory } from '@/data/feature-stories';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: jest.fn() }));

beforeEach(() => {
  jest.mocked(useSafeAreaInsets).mockReturnValue({ top: 59, bottom: 34, left: 0, right: 0 });
});
afterEach(() => jest.restoreAllMocks());

test.each(['android', 'ios'] as const)(
  '%s keeps the header reachable as the top safe area changes',
  async (platform) => {
    jest.replaceProperty(Platform, 'OS', platform);
    const insets = jest.mocked(useSafeAreaInsets);
    const close = jest.fn();
    const sheet = () => (
      <FeatureDetailSheet
        details={{ title: 'Spring', description: 'Historic spring.', fields: [] }}
        onClose={close}
      />
    );
    insets.mockReturnValue({ top: 52, bottom: 24, left: 0, right: 0 });
    const view = await render(sheet());
    expect(screen.getByRole('header', { name: 'Feature details' }).parent).toHaveStyle({
      paddingTop: platform === 'android' ? 72 : 20,
    });
    insets.mockReturnValue({ top: 0, bottom: 24, left: 0, right: 0 });
    await view.rerender(sheet());
    expect(screen.getByRole('header', { name: 'Feature details' }).parent).toHaveStyle({
      paddingTop: 20,
    });
    await userEvent.setup().press(screen.getByRole('button', { name: 'Close feature details' }));
    await fireEvent(screen.getByTestId('feature-detail-sheet'), 'requestClose');
    expect(close).toHaveBeenCalledTimes(2);
  },
);

test('displays readable source text and supports Done and native dismissal', async () => {
  const close = jest.fn();
  await render(
    <FeatureDetailSheet
      details={{
        title: 'Spring',
        description: 'Historic stone spring house.',
        fields: [{ label: 'Type', value: 'landmark' }],
      }}
      onClose={close}
    />,
  );
  expect(screen.getByRole('header', { name: 'Spring' })).toBeOnTheScreen();
  expect(screen.getByText('Historic stone spring house.')).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Close feature details' }));
  expect(close).toHaveBeenCalledTimes(1);
  await fireEvent(screen.getByTestId('feature-detail-sheet'), 'requestClose');
  expect(close).toHaveBeenCalledTimes(2);
});

const mockOpenBrowser = jest.fn();
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: (...args: unknown[]) => mockOpenBrowser(...args),
  WebBrowserPresentationStyle: { AUTOMATIC: 'automatic' },
}));

const story = featureStory('cascade-map-landmarks/csnp-pdf-poi-boilerhouse')!;

test('shows a bundled story with photos, captions and credits before any link is opened', async () => {
  mockOpenBrowser.mockReset();
  const openURL = jest.spyOn(Linking, 'openURL');
  await render(
    <FeatureDetailSheet
      details={{
        title: story.title,
        description: 'unused when a story is present',
        fields: [{ label: 'Source', value: 'Supplied CSNP trail map PDF' }],
        story,
      }}
      onClose={jest.fn()}
    />,
  );
  expect(
    screen.getByRole('header', { name: 'Boilerhouse and Greenhouse Ruins' }),
  ).toBeOnTheScreen();
  expect(screen.getByText(/still holds a large steel boiler/)).toBeOnTheScreen();
  expect(screen.queryByText('unused when a story is present')).toBeNull();
  for (const heading of ['What to look for', 'History', 'Map details'])
    expect(screen.getByRole('header', { name: heading })).toBeOnTheScreen();
  const photo = screen.getByTestId('story-image-boilerhouse-shed');
  expect(photo.props.accessibilityLabel).toMatch(/weathered shed/);
  expect(screen.getByText(/^The boilerhouse shed, with its board walls/)).toBeOnTheScreen();
  expect(
    screen.getByText(/^Cascade Springs Nature Conservancy website, Explore page/),
  ).toBeOnTheScreen();
  // GIS attribution stays in the sheet.
  expect(screen.getByText('Supplied CSNP trail map PDF')).toBeOnTheScreen();
  expect(mockOpenBrowser).not.toHaveBeenCalled();
  expect(openURL).not.toHaveBeenCalled();
  openURL.mockRestore();
});

test('opens the Conservancy page and optional resources only when tapped, ending with Read more', async () => {
  mockOpenBrowser.mockReset().mockResolvedValue({ type: 'dismiss' });
  await render(
    <FeatureDetailSheet
      details={{ title: story.title, description: '', fields: [], story }}
      onClose={jest.fn()}
    />,
  );
  const links = screen.getAllByRole('link');
  expect(links.at(-1)).toHaveAccessibleName(
    'Read more on the Cascade Springs Nature Conservancy website',
  );
  expect(screen.getByRole('header', { name: 'Optional external resources' })).toBeOnTheScreen();
  expect(screen.getByText(/^Optional external resource\. Russell A\. Zaring/)).toBeOnTheScreen();
  const user = userEvent.setup();
  await user.press(links.at(-1)!);
  expect(mockOpenBrowser).toHaveBeenLastCalledWith('https://cascadespringsnature.org/about/', {
    presentationStyle: 'automatic',
  });
  await user.press(links[0]);
  expect(mockOpenBrowser).toHaveBeenLastCalledWith(story.resources[0].url, expect.anything());
  expect(mockOpenBrowser).toHaveBeenCalledTimes(2);
});

test('falls back to the system browser when the in-app browser cannot open', async () => {
  mockOpenBrowser.mockReset().mockRejectedValue(new Error('unavailable'));
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await openExternalPage('https://cascadespringsnature.org/frog-pond-spring-restoration/');
  expect(openURL).toHaveBeenCalledWith(
    'https://cascadespringsnature.org/frog-pond-spring-restoration/',
  );
  openURL.mockRestore();
});

test('features without a story keep the plain sheet with no links or images', async () => {
  await render(
    <FeatureDetailSheet
      details={{
        title: 'Quarry',
        description: 'Quarry',
        fields: [{ label: 'Type', value: 'landmark' }],
      }}
      onClose={jest.fn()}
    />,
  );
  expect(screen.getByRole('header', { name: 'Quarry' })).toBeOnTheScreen();
  expect(screen.queryAllByRole('link')).toHaveLength(0);
  expect(screen.queryByRole('header', { name: 'Map details' })).toBeNull();
});
