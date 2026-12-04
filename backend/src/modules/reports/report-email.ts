import type { NotificationWork } from './notification-delivery.js';
import { DEVELOPMENT_REPORT_CATEGORIES } from './report-input.js';

/** The preserve is in Atlanta, so recipients read report times in Eastern Time. */
export const REPORT_EMAIL_TIME_ZONE = 'America/New_York';

export type ReportEmail = { subject: string; text: string; html: string };
type EmailContent = Pick<
  NotificationWork,
  'observationId' | 'categoryId' | 'note' | 'capturedAt' | 'acceptedAt' | 'location'
>;

const categoryNames: ReadonlyMap<string, string> = new Map(
  DEVELOPMENT_REPORT_CATEGORIES.map((category) => [category.category_id, category.name]),
);

/** A human-readable category; an unrecognized ID is shown as-is rather than dropped. */
export function reportCategoryName(categoryId: string): string {
  return categoryNames.get(categoryId) ?? categoryId;
}

/** For example "November 30, 2026 at 3:04 PM EST". */
export function formatReportTime(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: REPORT_EMAIL_TIME_ZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}

/** Escapes text for HTML element content and quoted attribute values. */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const colors = {
  page: '#f2f2f7',
  card: '#ffffff',
  text: '#1c1c1e',
  secondary: '#60646c',
  border: '#e0e1e6',
  brand: '#007aff',
};
const font = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function row(label: string, value: string, wrap = ''): string {
  return `<tr>
<td style="padding:0 0 4px 0;font-family:${font};font-size:13px;line-height:18px;color:${colors.secondary};" class="secondary">${label}</td>
</tr>
<tr>
<td style="padding:0 0 20px 0;font-family:${font};font-size:17px;line-height:24px;color:${colors.text};${wrap}" class="text">${value}</td>
</tr>`;
}

export function reportPhotoContentId(index: number): string {
  return `report-photo-${index + 1}@cascade-springs`;
}

const locationReasons = {
  permission_denied: 'Location permission denied',
  unavailable: 'Location unavailable',
  not_shared: 'Location not shared',
};

/**
 * Renders the private report notification as plain text and a matching HTML part.
 * Every user-supplied value is escaped; the HTML loads no remote images, fonts or
 * tracking resources.
 */
export function renderReportEmail(work: EmailContent, photoCount = 0): ReportEmail {
  const { location } = work;
  const locationText =
    'reason' in location
      ? locationReasons[location.reason]
      : `Latitude ${location.latitude}, longitude ${location.longitude}`;
  const details = [
    ['Category', reportCategoryName(work.categoryId)],
    ['Captured', formatReportTime(work.capturedAt)],
    ['Accepted', formatReportTime(work.acceptedAt)],
    ['GPS location', locationText],
  ] as const;
  const note = work.note?.trim() ? work.note : null;
  const intro = 'A visitor sent this private report to you.';

  const text = [
    'Cascade Springs — private visitor report',
    '',
    intro,
    '',
    ...details.map(([label, value]) => `${label}: ${value}`),
    '',
    'Note:',
    note ?? '(No note)',
    '',
    ...(photoCount
      ? [`${photoCount} report ${photoCount === 1 ? 'photo is' : 'photos are'} attached.`, '']
      : []),
    `Report reference: ${work.observationId}`,
  ].join('\n');

  const noteHtml = note
    ? escapeHtml(note).replace(/\r\n|\r|\n/g, '<br>')
    : `<span style="color:${colors.secondary};" class="secondary">No note</span>`;
  const photosHtml = Array.from(
    { length: photoCount },
    (_, index) => `<tr>
<td style="padding:0 0 16px 0;"><img src="cid:${reportPhotoContentId(index)}" alt="Report photo ${index + 1}" width="550" style="display:block;width:100%;max-width:550px;height:auto;border:0;"></td>
</tr>`,
  ).join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Cascade Springs private visitor report</title>
<style>
@media (prefers-color-scheme: dark) {
  .page { background-color: #000000 !important; }
  .card { background-color: #1c1c1e !important; border-color: #2e3135 !important; }
  .text { color: #ffffff !important; }
  .secondary { color: #b0b4ba !important; }
  .rule { border-color: #2e3135 !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background-color:${colors.page};" class="page">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${colors.page};" class="page">
<tr>
<td align="center" style="padding:24px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr>
<td style="padding:0 4px 16px 4px;font-family:${font};font-size:15px;line-height:20px;font-weight:600;color:${colors.brand};">Cascade Springs</td>
</tr>
<tr>
<td style="background-color:${colors.card};border:1px solid ${colors.border};border-radius:12px;padding:24px;" class="card">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td style="padding:0 0 8px 0;font-family:${font};font-size:22px;line-height:28px;font-weight:600;color:${colors.text};" class="text">Private visitor report</td>
</tr>
<tr>
<td style="padding:0 0 20px 0;font-family:${font};font-size:15px;line-height:20px;color:${colors.secondary};" class="secondary">${escapeHtml(intro)}</td>
</tr>
${details.map(([label, value]) => row(label, escapeHtml(value))).join('\n')}
${row('Note', noteHtml, 'word-break:break-word;overflow-wrap:anywhere;')}
${photosHtml}
<tr>
<td style="padding:16px 0 0 0;border-top:1px solid ${colors.border};font-family:${font};font-size:12px;line-height:16px;color:${colors.secondary};" class="secondary rule">Report reference: ${escapeHtml(work.observationId)}</td>
</tr>
</table>
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

  return { subject: 'Cascade Springs observation', text, html };
}
