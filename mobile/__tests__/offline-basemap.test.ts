import {
  OfflineManager,
  type OfflinePack,
  type OfflinePackStatus,
} from '@maplibre/maplibre-react-native';

import {
  basemapStatus,
  downloadBasemap,
  offlineStyleUrl,
  removeBasemap,
} from '@/data/offline-basemap';

jest.mock('@maplibre/maplibre-react-native', () => ({
  OfflineManager: {
    getPacks: jest.fn(),
    createPack: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    deletePack: jest.fn(),
  },
}));

const style = 'https://maps.example.test/preserve.json';
const manager = jest.mocked(OfflineManager);
const state = (value: OfflinePackStatus['state']) => ({
  id: 'saved',
  state: value,
  percentage: 0,
  completedResourceCount: 0,
  completedResourceSize: 0,
  completedTileCount: 0,
  completedTileSize: 0,
  requiredResourceCount: 0,
});

function pack(value: OfflinePackStatus['state'], mapStyle = style): OfflinePack {
  return {
    id: 'saved',
    bounds: [-84.497, 33.702, -84.463, 33.734],
    metadata: { region: 'cascade-springs-v1', mapStyle },
    status: jest.fn().mockResolvedValue(state(value)),
    resume: jest.fn().mockResolvedValue(undefined),
    pause: jest.fn().mockResolvedValue(undefined),
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  manager.getPacks.mockResolvedValue([]);
});

it('enables downloads only for explicitly configured HTTPS styles without embedded credentials', () => {
  expect(offlineStyleUrl(style)).toBe(style);
  for (const invalid of [
    undefined,
    'not a URL',
    'http://maps.example.test/style.json',
    'https://tiles.openfreemap.org/styles/liberty',
    'https://maps.example.test/style.json?token=test',
    'https://user:secret@maps.example.test/style.json',
  ]) {
    expect(offlineStyleUrl(invalid)).toBeUndefined();
  }
});

it('starts a single bounded pack for concurrent download requests', async () => {
  manager.createPack.mockResolvedValue(pack('active'));
  const statuses = await Promise.all([downloadBasemap(style), downloadBasemap(style)]);
  expect(statuses).toEqual([state('active'), state('active')]);
  expect(manager.createPack).toHaveBeenCalledTimes(1);
  expect(manager.createPack).toHaveBeenCalledWith(
    expect.objectContaining({
      mapStyle: style,
      bounds: [-84.497, 33.702, -84.463, 33.734],
      minZoom: 13,
      maxZoom: 16,
    }),
    expect.any(Function),
    expect.any(Function),
  );
});

it('recognizes an already downloaded pack and ignores packs from other styles', async () => {
  manager.getPacks.mockResolvedValue([
    pack('active', 'https://other.example.test/style'),
    pack('complete'),
  ]);
  await expect(basemapStatus(style)).resolves.toEqual(state('complete'));
  await expect(downloadBasemap(style)).resolves.toEqual(state('complete'));
  expect(manager.createPack).not.toHaveBeenCalled();
  await removeBasemap(style);
  expect(manager.deletePack).toHaveBeenCalledWith('saved');
});

it('keeps concurrent starts for different styles independent', async () => {
  const otherStyle = 'https://maps.example.test/other.json';
  manager.createPack.mockImplementation(async ({ mapStyle }) => {
    const created = pack('active', mapStyle);
    jest.mocked(created.status).mockResolvedValue({ ...state('active'), id: mapStyle });
    return created;
  });
  const [first, second] = await Promise.all([downloadBasemap(style), downloadBasemap(otherStyle)]);
  expect(first.id).toBe(style);
  expect(second.id).toBe(otherStyle);
  expect(manager.createPack).toHaveBeenCalledTimes(2);
});

it('allows a failed style to be retried without affecting another style', async () => {
  const otherStyle = 'https://maps.example.test/other.json';
  manager.createPack.mockImplementation(async ({ mapStyle }) => {
    if (mapStyle === style) throw new Error('Unavailable');
    return pack('active', mapStyle);
  });
  const results = await Promise.allSettled([downloadBasemap(style), downloadBasemap(otherStyle)]);
  expect(results.map(({ status }) => status)).toEqual(['rejected', 'fulfilled']);
  manager.createPack.mockResolvedValue(pack('active'));
  await expect(downloadBasemap(style)).resolves.toEqual(state('active'));
  expect(manager.createPack).toHaveBeenCalledTimes(3);
});

it('resumes an interrupted download in the original pack', async () => {
  const existing = pack('inactive');
  manager.getPacks.mockResolvedValue([existing]);
  jest
    .mocked(existing.status)
    .mockResolvedValueOnce(state('inactive'))
    .mockResolvedValueOnce(state('active'));
  await expect(downloadBasemap(style)).resolves.toEqual(state('active'));
  expect(existing.resume).toHaveBeenCalledTimes(1);
  expect(manager.createPack).not.toHaveBeenCalled();
});

it('removes a pack even when removal is requested before creation finishes', async () => {
  const packs: OfflinePack[] = [];
  let completeCreation!: () => void;
  let creationStarted!: () => void;
  const gate = new Promise<void>((resolve) => {
    completeCreation = resolve;
  });
  const entered = new Promise<void>((resolve) => {
    creationStarted = resolve;
  });
  manager.getPacks.mockImplementation(async () => [...packs]);
  manager.createPack.mockImplementation(async () => {
    creationStarted();
    await gate;
    const created = pack('active');
    packs.push(created);
    return created;
  });
  manager.deletePack.mockImplementation(async (id) => {
    packs.splice(
      packs.findIndex((entry) => entry.id === id),
      1,
    );
  });
  const downloading = downloadBasemap(style);
  await entered;
  const removing = removeBasemap(style);
  completeCreation();
  await Promise.all([downloading, removing]);
  expect(manager.deletePack).toHaveBeenCalledWith('saved');
  expect(manager.removeListener).toHaveBeenCalledWith('saved');
  await expect(basemapStatus(style)).resolves.toBeUndefined();
});

it('starts a new pack after a pending removal instead of reusing the deleted pack', async () => {
  const existing = pack('complete');
  let finishDeletion!: () => void;
  let deletionStarted!: () => void;
  const gate = new Promise<void>((resolve) => {
    finishDeletion = resolve;
  });
  const entered = new Promise<void>((resolve) => {
    deletionStarted = resolve;
  });
  let packs = [existing];
  manager.getPacks.mockImplementation(async () => [...packs]);
  manager.deletePack.mockImplementation(async () => {
    deletionStarted();
    await gate;
    packs = [];
  });
  manager.createPack.mockResolvedValue(pack('active'));
  const removing = removeBasemap(style);
  await entered;
  const downloading = downloadBasemap(style);
  finishDeletion();
  const [, status] = await Promise.all([removing, downloading]);
  expect(status.state).toBe('active');
  expect(manager.createPack).toHaveBeenCalledTimes(1);
});

it('can retry removal after a native deletion failure', async () => {
  manager.getPacks.mockResolvedValue([pack('complete')]);
  manager.deletePack.mockRejectedValueOnce(new Error('Storage unavailable'));
  await expect(removeBasemap(style)).rejects.toThrow('Storage unavailable');
  expect(manager.removeListener).not.toHaveBeenCalled();
  await expect(removeBasemap(style)).resolves.toBeUndefined();
  expect(manager.deletePack).toHaveBeenCalledTimes(2);
  expect(manager.removeListener).toHaveBeenCalledTimes(1);
});
