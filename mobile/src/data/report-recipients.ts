/** Client-approved email shortcuts. Selection never adds an implicit recipient. */
export const REPORT_RECIPIENTS = [
  {
    id: 'dpr',
    name: 'DPR — Department of Parks and Recreation',
    email: 'Parkscustomerservice@atlantaga.gov',
  },
  {
    id: 'csnc',
    name: 'CSNC — Cascade Springs Nature Conservancy',
    email: 'info@cascadespringsnature.org',
  },
] as const;

// Derive the shortcut from the durable addresses, including older saved drafts.
export function selectedReportRecipient(recipients: readonly string[]) {
  return recipients.length === 1
    ? REPORT_RECIPIENTS.find((item) => item.email === recipients[0])
    : undefined;
}
