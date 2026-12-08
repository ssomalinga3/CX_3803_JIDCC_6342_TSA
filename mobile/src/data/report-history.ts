import type {
  CustomReportMetadata,
  OwnedReportDetail,
  ReportPhotoDownload,
} from '../../../backend/src/modules/reports/report-contract';
import {
  normalizeReportRecipient,
  parseReportReceipt,
  reportEndpoint,
  ReportFailure,
  SUBMISSION_UUID,
  type PreparedReport,
  type ReportOptions,
  type ReportReceipt,
} from './reporting';
import { readGuestReportSecret } from './report-device';

export type ReportHistoryEntry = {
  apiUrl: string;
  receipt: ReportReceipt;
  report?: CustomReportMetadata;
  categoryName?: string;
  photoCount?: number;
};
export type { OwnedReportDetail, ReportPhotoDownload };
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const time = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 19) === v.slice(0, 19);
const failure = () =>
  new ReportFailure(
    'HISTORY',
    'Saved report history could not be read or saved. Keep this report and try again.',
  );

function metadata(value: unknown): CustomReportMetadata {
  if (
    !object(value) ||
    Object.keys(value).some(
      (key) =>
        ![
          'client_submission_id',
          'category_id',
          'captured_at',
          'location',
          'location_unavailable_reason',
          'delivery_mode',
          'custom_recipients',
          'note',
        ].includes(key),
    ) ||
    typeof value.client_submission_id !== 'string' ||
    !SUBMISSION_UUID.test(value.client_submission_id) ||
    typeof value.category_id !== 'string' ||
    !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(value.category_id) ||
    !time(value.captured_at) ||
    value.delivery_mode !== 'custom' ||
    !Array.isArray(value.custom_recipients) ||
    value.custom_recipients.length < 1 ||
    value.custom_recipients.length > 20 ||
    value.custom_recipients.some(
      (v) => typeof v !== 'string' || normalizeReportRecipient(v) !== v,
    ) ||
    new Set(value.custom_recipients).size !== value.custom_recipients.length ||
    (value.note !== undefined &&
      (typeof value.note !== 'string' || value.note.length > 2000 || value.note.includes('\0')))
  )
    throw failure();
  if (value.location === null) {
    if (
      !['not_shared', 'permission_denied', 'unavailable'].includes(
        String(value.location_unavailable_reason),
      )
    )
      throw failure();
  } else {
    const point = value.location;
    if (
      !object(point) ||
      point.type !== 'Point' ||
      !Array.isArray(point.coordinates) ||
      point.coordinates.length !== 2 ||
      !point.coordinates.every((v) => typeof v === 'number' && Number.isFinite(v)) ||
      Math.abs(Number(point.coordinates[0])) > 180 ||
      Math.abs(Number(point.coordinates[1])) > 90 ||
      value.location_unavailable_reason !== undefined
    )
      throw failure();
  }
  return JSON.parse(JSON.stringify(value)) as CustomReportMetadata;
}

/** Rebuild from an allowlist; credentials and temporary photo URLs never enter this index. */
export function parseReportHistoryEntry(value: unknown): ReportHistoryEntry {
  if (
    !object(value) ||
    Object.keys(value).some(
      (key) => !['apiUrl', 'receipt', 'report', 'categoryName', 'photoCount'].includes(key),
    ) ||
    typeof value.apiUrl !== 'string' ||
    !object(value.receipt) ||
    typeof value.receipt.client_submission_id !== 'string'
  )
    throw failure();
  reportEndpoint(value.apiUrl, 'observations');
  const receipt = parseReportReceipt(value.receipt, value.receipt.client_submission_id);
  const report = value.report === undefined ? undefined : metadata(value.report);
  if (
    (report && report.client_submission_id !== receipt.client_submission_id) ||
    (value.categoryName !== undefined &&
      (typeof value.categoryName !== 'string' ||
        !value.categoryName.trim() ||
        value.categoryName.length > 120)) ||
    (value.photoCount !== undefined &&
      (!Number.isInteger(value.photoCount) ||
        Number(value.photoCount) < 1 ||
        Number(value.photoCount) > 3))
  )
    throw failure();
  return {
    apiUrl: value.apiUrl,
    receipt,
    ...(report ? { report } : {}),
    ...(typeof value.categoryName === 'string' ? { categoryName: value.categoryName } : {}),
    ...(typeof value.photoCount === 'number' ? { photoCount: value.photoCount } : {}),
  };
}

export function acceptedReportHistory(
  apiUrl: string,
  receipt: ReportReceipt,
  prepared?: PreparedReport,
  options?: ReportOptions,
): ReportHistoryEntry {
  return parseReportHistoryEntry({
    apiUrl,
    receipt,
    ...(prepared
      ? {
          report: prepared.metadata,
          photoCount: prepared.photos.length,
          categoryName:
            options?.categories.find((c) => c.category_id === prepared.metadata.category_id)
              ?.name ?? prepared.metadata.category_id,
        }
      : {}),
  });
}

export function parseOwnedReportDetail(value: unknown, expected: ReportReceipt): OwnedReportDetail {
  if (
    !object(value) ||
    value.observation_id !== expected.observation_id ||
    value.client_submission_id !== expected.client_submission_id ||
    value.status !== 'accepted' ||
    value.accepted_at !== expected.accepted_at ||
    typeof value.category_name !== 'string' ||
    !value.category_name.trim() ||
    value.category_name.length > 120 ||
    !Array.isArray(value.photos) ||
    value.photos.length < 1 ||
    value.photos.length > 3 ||
    value.photos.some((p, index) => !object(p) || p.position !== index) ||
    !Array.isArray(value.notifications) ||
    value.notifications.length > 20
  )
    throw failure();
  const report = metadata({
    client_submission_id: value.client_submission_id,
    category_id: value.category_id,
    captured_at: value.captured_at,
    location: value.location,
    ...(value.location === null
      ? { location_unavailable_reason: value.location_unavailable_reason }
      : {}),
    delivery_mode: 'custom',
    custom_recipients: value.recipients,
    ...(value.note === null ? {} : { note: value.note }),
  });
  const destinations = new Set<string>();
  for (const item of value.notifications) {
    if (
      !object(item) ||
      typeof item.recipient !== 'string' ||
      !report.custom_recipients.includes(item.recipient) ||
      destinations.has(item.recipient) ||
      !['pending', 'sending', 'delivered', 'uncertain', 'failed'].includes(String(item.state))
    )
      throw failure();
    destinations.add(item.recipient);
  }
  return {
    observation_id: expected.observation_id,
    client_submission_id: expected.client_submission_id,
    status: 'accepted',
    category_id: report.category_id,
    category_name: value.category_name,
    captured_at: report.captured_at,
    accepted_at: expected.accepted_at,
    note: report.note ?? null,
    location: report.location,
    location_unavailable_reason: report.location_unavailable_reason ?? null,
    recipients: report.custom_recipients,
    notifications: value.notifications as OwnedReportDetail['notifications'],
    photos: value.photos as OwnedReportDetail['photos'],
  };
}

async function authorizedGet(entry: ReportHistoryEntry, suffix: string, signal: AbortSignal) {
  const secret = await readGuestReportSecret(entry.receipt.client_submission_id);
  const url = `${reportEndpoint(entry.apiUrl, 'observations')}/${entry.receipt.observation_id}${suffix}`;
  let response: Response;
  try {
    response = await fetch(url, {
      signal,
      redirect: 'error',
      headers: { Authorization: `Bearer ${secret}`, Accept: 'application/json' },
    });
  } catch {
    throw new ReportFailure(
      'CONNECTION',
      'The report could not be refreshed. Your saved details are still available.',
    );
  }
  if (response.status === 401 || response.status === 404)
    throw new ReportFailure(
      'OWNERSHIP',
      'This report is unavailable with this device’s ownership key. It may have been removed from the server.',
    );
  if (!response.ok)
    throw new ReportFailure(
      'CONNECTION',
      'The report could not be refreshed. Try again when connected.',
    );
  const text = await response.text();
  if (text.length > 64 * 1024) throw failure();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw failure();
  }
}

export async function loadOwnedReport(entry: ReportHistoryEntry, signal: AbortSignal) {
  return parseOwnedReportDetail(await authorizedGet(entry, '', signal), entry.receipt);
}

export async function loadReportPhoto(
  entry: ReportHistoryEntry,
  position: number,
  signal: AbortSignal,
): Promise<ReportPhotoDownload> {
  if (!Number.isInteger(position) || position < 0 || position > 2) throw failure();
  const result = await authorizedGet(entry, `/photos/${position}`, signal);
  if (!object(result) || typeof result.url !== 'string' || !time(result.expires_at))
    throw failure();
  const url = new URL(result.url);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    !url.hostname.endsWith('.amazonaws.com') ||
    Date.parse(result.expires_at) <= Date.now() ||
    Date.parse(result.expires_at) > Date.now() + 65_000
  )
    throw failure();
  return { url: result.url, expires_at: result.expires_at };
}
