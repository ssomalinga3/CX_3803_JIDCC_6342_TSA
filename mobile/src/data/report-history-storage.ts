import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { parseReportHistoryEntry, type ReportHistoryEntry } from './report-history';
import { ReportFailure } from './reporting';

const KEY = 'report-history-encryption.v1';
const LIMIT = 4 * 1024 * 1024;
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const folder = () => new Directory(Paths.document, 'private-report-history-v1');
const slots = () => [new File(folder(), 'a.bin'), new File(folder(), 'b.bin')];
type Snapshot = { version: 1; generation: number; entries: ReportHistoryEntry[] };
let queue: Promise<unknown> = Promise.resolve();
const failure = () =>
  new ReportFailure(
    'HISTORY',
    'Report history could not be saved or recovered. Your active report is retained; try again.',
  );
function serialized<T>(action: () => Promise<T>): Promise<T> {
  const result = queue.then(action, action);
  queue = result.catch(() => {});
  return result;
}
async function key(create: boolean) {
  let encoded = await SecureStore.getItemAsync(KEY, options);
  if (!encoded) {
    if (!create) throw failure();
    encoded = await (await AESEncryptionKey.generate()).encoded('hex');
    await SecureStore.setItemAsync(KEY, encoded, options);
    if ((await SecureStore.getItemAsync(KEY, options)) !== encoded) throw failure();
  }
  return AESEncryptionKey.import(encoded, 'hex');
}
async function snapshots(encryptionKey: Awaited<ReturnType<typeof key>>) {
  const copies: { file: File; value: Snapshot }[] = [];
  for (const file of slots()) {
    if (!file.exists || file.size > LIMIT + 32) continue;
    try {
      const bytes = await aesDecryptAsync(
        AESSealedData.fromCombined(await file.bytes()),
        encryptionKey,
      );
      const value: Snapshot = JSON.parse(new TextDecoder().decode(bytes));
      if (
        value.version !== 1 ||
        !Number.isSafeInteger(value.generation) ||
        !Array.isArray(value.entries) ||
        value.entries.length > 10_000
      )
        continue;
      value.entries = value.entries.map(parseReportHistoryEntry);
      const ids = value.entries.map(
        (entry) => `${entry.apiUrl}\0${entry.receipt.client_submission_id}`,
      );
      if (new Set(ids).size !== ids.length) continue;
      copies.push({ file, value });
    } catch {
      /* A torn replacement must not erase the preceding authenticated copy. */
    }
  }
  return copies.sort((a, b) => b.value.generation - a.value.generation);
}

export function loadReportHistory(apiUrl: string): Promise<ReportHistoryEntry[]> {
  return serialized(async () => {
    if (!slots().some((file) => file.exists)) return [];
    try {
      const [current] = await snapshots(await key(false));
      if (!current) throw failure();
      return current.value.entries
        .filter((entry) => entry.apiUrl === apiUrl)
        .sort((a, b) => Date.parse(b.receipt.accepted_at) - Date.parse(a.receipt.accepted_at));
    } catch {
      throw failure();
    }
  });
}

/** Atomic, idempotent receipt retention. Secrets remain in their existing SecureStore keys. */
export function rememberReport(value: ReportHistoryEntry): Promise<void> {
  return serialized(async () => {
    try {
      const entry = parseReportHistoryEntry(value);
      folder().create({ idempotent: true, intermediates: true });
      const existing = slots().some((file) => file.exists);
      const encryptionKey = await key(!existing);
      const [current] = await snapshots(encryptionKey);
      if (existing && !current) throw failure();
      const entries = current?.value.entries ?? [];
      const index = entries.findIndex(
        (item) =>
          item.apiUrl === entry.apiUrl &&
          item.receipt.client_submission_id === entry.receipt.client_submission_id,
      );
      if (index >= 0) {
        const previous = entries[index]!;
        if (
          previous.receipt.observation_id !== entry.receipt.observation_id ||
          previous.receipt.accepted_at !== entry.receipt.accepted_at
        )
          throw failure();
        const merged = { ...previous, ...entry };
        if (JSON.stringify(previous) === JSON.stringify(merged)) return;
        entries[index] = merged;
      } else entries.push(entry);
      const snapshot: Snapshot = {
        version: 1,
        generation: Math.max(Date.now(), (current?.value.generation ?? 0) + 1),
        entries,
      };
      const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
      // Never silently evict an older report if local storage is full.
      if (bytes.length > LIMIT || entries.length > 10_000) throw failure();
      const temporary = new File(folder(), 'next.bin');
      if (temporary.exists) temporary.delete();
      temporary.write(await (await aesEncryptAsync(bytes, encryptionKey)).combined());
      await aesDecryptAsync(AESSealedData.fromCombined(await temporary.bytes()), encryptionKey);
      const target = slots().find((file) => file.uri !== current?.file.uri)!;
      if (target.exists) target.delete();
      temporary.move(target);
    } catch {
      throw failure();
    }
  });
}
