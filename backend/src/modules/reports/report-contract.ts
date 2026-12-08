/** Network-only types. This module must remain independent of Node, database and image runtimes. */
export type CustomReportMetadata = {
  client_submission_id: string;
  category_id: string;
  captured_at: string;
  location: { type: 'Point'; coordinates: [number, number] } | null;
  location_unavailable_reason?: 'permission_denied' | 'unavailable' | 'not_shared';
  delivery_mode: 'custom';
  custom_recipients: string[];
  note?: string;
};

export type ReportNotificationState = 'pending' | 'sending' | 'delivered' | 'uncertain' | 'failed';

/** Owner-authorized response only. Never include ownership digests or storage keys. */
export type OwnedReportDetail = {
  observation_id: string;
  client_submission_id: string;
  status: 'accepted';
  category_id: string;
  category_name: string;
  captured_at: string;
  accepted_at: string;
  note: string | null;
  location: CustomReportMetadata['location'];
  location_unavailable_reason: CustomReportMetadata['location_unavailable_reason'] | null;
  recipients: string[];
  notifications: { recipient: string; state: ReportNotificationState }[];
  photos: { position: number }[];
};

export type ReportPhotoDownload = { url: string; expires_at: string };
