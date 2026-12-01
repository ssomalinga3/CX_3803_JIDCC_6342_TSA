import nodemailer from 'nodemailer';
import {
  escapeHtml,
  formatAcceptedAt,
  renderReportEmail,
  reportCategoryName,
} from '../src/modules/reports/report-email.js';

const work = {
  observationId: '7d4c2f1e-0b9a-4c8d-9e6f-1a2b3c4d5e6f',
  categoryId: 'dev-environmental',
  note: 'Fallen tree across the boardwalk',
  acceptedAt: new Date('2026-11-30T20:04:00Z'),
};

it('maps category IDs to readable names and keeps unknown IDs visible', () => {
  expect(reportCategoryName('dev-environmental')).toBe('Environmental observation (development)');
  expect(reportCategoryName('future-category')).toBe('future-category');
});

it('formats acceptance time in the preserve time zone, including daylight time', () => {
  expect(formatAcceptedAt(new Date('2026-11-30T20:04:00Z'))).toBe(
    'November 30, 2026 at 3:04 PM EST',
  );
  expect(formatAcceptedAt(new Date('2026-07-04T13:30:00Z'))).toBe('July 4, 2026 at 9:30 AM EDT');
});

it('shows the same report content in the plain-text and HTML parts', () => {
  const email = renderReportEmail(work);
  for (const value of [
    'A visitor sent this private report to you.',
    'Environmental observation (development)',
    'November 30, 2026 at 3:04 PM EST',
    'Fallen tree across the boardwalk',
    work.observationId,
  ]) {
    expect(email.text).toContain(value);
    expect(email.html).toContain(value);
  }
  expect(email.text).not.toContain('dev-environmental');
  expect(email.html).not.toContain('dev-environmental');
  expect(email.subject).toBe('Cascade Springs observation');
});

it('renders hostile note content as literal text', () => {
  const note = `<script>alert("x")</script> <b>bold</b> & 'quoted'\n<img src=https://tracker.example/p.gif>`;
  const email = renderReportEmail({ ...work, note });
  expect(email.html).not.toMatch(/<script|<b>|<img/i);
  expect(email.html).toContain(
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &lt;b&gt;bold&lt;/b&gt; &amp; &#39;quoted&#39;<br>&lt;img src=https://tracker.example/p.gif&gt;',
  );
  expect(email.text).toContain(note);
  expect(escapeHtml('&amp;')).toBe('&amp;amp;');
});

it('escapes category IDs and report references it cannot map', () => {
  const email = renderReportEmail({
    ...work,
    categoryId: '<i>x</i>',
    observationId: '"><svg onload=1>',
  });
  expect(email.html).not.toMatch(/<i>|<svg/);
  expect(email.html).toContain('&lt;i&gt;x&lt;/i&gt;');
  expect(email.html).toContain('&quot;&gt;&lt;svg onload=1&gt;');
});

it('says when there is no note', () => {
  for (const note of [null, '', '   ']) {
    const email = renderReportEmail({ ...work, note });
    expect(email.text).toContain('Note:\n(No note)');
    expect(email.html).toContain('No note');
  }
});

it('loads no remote resources and carries no coordinates', () => {
  const { html } = renderReportEmail(work);
  expect(html).not.toMatch(/<img|<link|<script|url\(|src=|https?:\/\//i);
  expect(html).not.toMatch(/latitude|longitude|coordinates/i);
  expect(html).toContain('max-width:600px');
});

it('is sent as multipart/alternative with text and HTML parts', async () => {
  const transport = nodemailer.createTransport({ streamTransport: true, buffer: true });
  const info = await transport.sendMail({
    from: 'reports@example.test',
    to: 'private@example.test',
    ...renderReportEmail(work),
  });
  const raw = (info.message as Buffer).toString('utf8');
  expect(raw).toMatch(/Content-Type: multipart\/alternative/i);
  expect(raw).toMatch(/Content-Type: text\/plain; charset=utf-8/i);
  expect(raw).toMatch(/Content-Type: text\/html; charset=utf-8/i);
});
