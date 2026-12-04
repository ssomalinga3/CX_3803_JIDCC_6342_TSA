import {
  OfflineManager,
  type OfflinePack,
  type OfflinePackStatus,
} from '@maplibre/maplibre-react-native';

export { OFFLINE_STYLE, offlineStyleUrl } from '@/data/offline-basemap-config';

const REGION = {
  bounds: [-84.497, 33.702, -84.463, 33.734] as [number, number, number, number],
  minZoom: 13,
  maxZoom: 16,
};
const REGION_ID = 'cascade-springs-v1';

async function findPack(style: string) {
  const packs = await OfflineManager.getPacks();
  return packs.find(({ metadata }) => metadata.region === REGION_ID && metadata.mapStyle === style);
}

export async function basemapStatus(style: string): Promise<OfflinePackStatus | undefined> {
  return (await findPack(style))?.status();
}

function onError(pack: OfflinePack) {
  // A later explicit tap resumes this pack. Keep completed resources.
  void pack
    .pause()
    .catch(() => {})
    .finally(() => OfflineManager.removeListener(pack.id));
}

const starting = new Map<string, Promise<OfflinePackStatus>>();
const operations = new Map<string, Promise<unknown>>();

function serialize<T>(style: string, operation: () => Promise<T>): Promise<T> {
  const task = (operations.get(style) ?? Promise.resolve()).catch(() => {}).then(operation);
  operations.set(style, task);
  const finished = () => {
    if (operations.get(style) === task) operations.delete(style);
  };
  void task.then(finished, finished);
  return task;
}

export function downloadBasemap(style: string): Promise<OfflinePackStatus> {
  const pending = starting.get(style);
  if (pending) return pending;
  const request = serialize(style, () => start(style)).finally(() => {
    if (starting.get(style) === request) starting.delete(style);
  });
  starting.set(style, request);
  return request;
}

async function start(style: string): Promise<OfflinePackStatus> {
  const existing = await findPack(style);
  if (existing) {
    const status = await existing.status();
    if (status.state === 'complete' || status.state === 'active') return status;
    await OfflineManager.addListener(existing.id, () => {}, onError);
    try {
      await existing.resume();
    } catch (error) {
      OfflineManager.removeListener(existing.id);
      throw error;
    }
    return existing.status();
  }
  const pack = await OfflineManager.createPack(
    { ...REGION, mapStyle: style, metadata: { region: REGION_ID, mapStyle: style } },
    () => {},
    onError,
  );
  return pack.status();
}

export function removeBasemap(style: string): Promise<void> {
  // A later download must start after removal, not join the start being removed.
  starting.delete(style);
  return serialize(style, async () => {
    const pack = await findPack(style);
    if (pack) {
      await OfflineManager.deletePack(pack.id);
      OfflineManager.removeListener(pack.id);
    }
  });
}
