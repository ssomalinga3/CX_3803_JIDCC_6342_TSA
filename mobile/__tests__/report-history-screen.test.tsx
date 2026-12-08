import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ReportHistoryScreen } from '@/components/report-history-screen';
import { OwnedReportScreen, PrivateReportPhoto } from '@/components/owned-report-screen';
import { useReportDraft } from '@/hooks/report-draft-context';
import { loadReportHistory } from '@/data/report-history-storage';
import {
  loadOwnedReport,
  loadReportPhoto,
  type ReportHistoryEntry,
  type OwnedReportDetail,
} from '@/data/report-history';
import { ReportFailure } from '@/data/reporting';

jest.mock('@/hooks/report-draft-context', () => ({ useReportDraft: jest.fn() }));
jest.mock('@/data/report-history-storage', () => ({ loadReportHistory: jest.fn() }));
jest.mock('@/data/report-history', () => ({
  ...jest.requireActual('@/data/report-history'),
  loadOwnedReport: jest.fn(),
  loadReportPhoto: jest.fn(),
}));
const entry: ReportHistoryEntry = {
  apiUrl: 'https://api.example.test/api/v1',
  receipt: {
    client_submission_id: '616d1c6c-3780-4eb2-a45d-1d6781990a90',
    observation_id: '616d1c6c-3780-4eb2-a45d-1d6781990a91',
    status: 'accepted',
    accepted_at: '2026-12-07T12:01:00.000Z',
  },
  categoryName: 'Environmental observation',
  photoCount: 1,
  report: {
    client_submission_id: '616d1c6c-3780-4eb2-a45d-1d6781990a90',
    category_id: 'dev-environmental',
    captured_at: '2026-12-07T12:00:00.000Z',
    location: null,
    location_unavailable_reason: 'not_shared',
    delivery_mode: 'custom',
    custom_recipients: ['synthetic@example.test'],
    note: 'Synthetic history note',
  },
};
const detail: OwnedReportDetail = {
  observation_id: entry.receipt.observation_id,
  client_submission_id: entry.receipt.client_submission_id,
  status: 'accepted',
  category_id: 'dev-environmental',
  category_name: 'Environmental observation',
  captured_at: entry.report!.captured_at,
  accepted_at: entry.receipt.accepted_at,
  note: entry.report!.note!,
  location: null,
  location_unavailable_reason: 'not_shared',
  recipients: ['synthetic@example.test'],
  notifications: [{ recipient: 'synthetic@example.test', state: 'pending' }],
  photos: [{ position: 0 }],
};
const baseDraft = {
  fields: { categoryId: '', note: '', recipients: [], photos: [], location: null },
  locked: false,
  autoRetry: false,
  step: 'route',
};
beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_API_URL = entry.apiUrl;
  Object.defineProperty(AppState, 'currentState', {
    value: 'active',
    writable: true,
    configurable: true,
  });
  jest
    .mocked(useReportDraft)
    .mockReturnValue(baseDraft as unknown as ReturnType<typeof useReportDraft>);
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.receipt.observation_id });
  jest.mocked(loadReportHistory).mockReset().mockResolvedValue([entry]);
  jest.mocked(loadOwnedReport).mockReset().mockResolvedValue(detail);
  jest
    .mocked(loadReportPhoto)
    .mockReset()
    .mockImplementation(async () => ({
      url: 'https://bucket.s3.us-east-2.amazonaws.com/test?signature=synthetic',
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    }));
});
afterEach(() => jest.useRealTimers());

test('lists the saved receipt without fetching or sending any report and opens its detail route', async () => {
  await render(<ReportHistoryScreen />);
  await screen.findByText('Synthetic history note');
  expect(screen.getByText('Accepted')).toBeOnTheScreen();
  expect(loadOwnedReport).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Open report Synthetic history note' }));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/my-reports/[id]',
    params: { id: entry.receipt.observation_id },
  });
});

test('shows empty history and an editable draft separately from accepted or delivered reports', async () => {
  jest.mocked(loadReportHistory).mockResolvedValue([]);
  await render(<ReportHistoryScreen />);
  expect(await screen.findByText('No reports yet')).toBeOnTheScreen();
});

test('shows a submitted draft as waiting and never duplicates an already archived receipt', async () => {
  jest.mocked(useReportDraft).mockReturnValue({
    ...baseDraft,
    fields: {
      ...baseDraft.fields,
      categoryId: 'dev-environmental',
      note: 'Pending synthetic note',
    },
    locked: true,
    autoRetry: true,
    step: 'error',
  } as unknown as ReturnType<typeof useReportDraft>);
  const view = await render(<ReportHistoryScreen />);
  expect(await screen.findByText('Waiting to send')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Continue waiting to send report' })).toBeOnTheScreen();
  jest.mocked(useReportDraft).mockReturnValue({
    ...baseDraft,
    receipt: entry.receipt,
    historyEntry: entry,
  } as unknown as ReturnType<typeof useReportDraft>);
  await view.rerender(<ReportHistoryScreen />);
  expect(
    screen.getAllByRole('button', { name: 'Open report Synthetic history note' }),
  ).toHaveLength(1);
});

test('keeps locally saved details visible when offline and does not claim email delivery', async () => {
  jest
    .mocked(loadOwnedReport)
    .mockRejectedValue(new ReportFailure('CONNECTION', 'Could not refresh while offline.'));
  await render(<OwnedReportScreen />);
  await screen.findByText('Could not refresh while offline.');
  expect(screen.getByText('Synthetic history note')).toBeOnTheScreen();
  expect(screen.getByText('Location not shared')).toBeOnTheScreen();
  expect(screen.getByText(/Saved on this device/)).toBeOnTheScreen();
  expect(loadReportPhoto).not.toHaveBeenCalled();
});

test('loads only a locally retained report and displays authorized photo access without disk caching', async () => {
  await render(<OwnedReportScreen />);
  await screen.findByLabelText('Report photo 1');
  expect(loadOwnedReport).toHaveBeenCalledWith(entry, expect.any(AbortSignal));
  expect(screen.getByLabelText('Report photo 1')).toHaveProp('cachePolicy', 'none');
  expect(screen.getByText('synthetic@example.test · Waiting to send')).toBeOnTheScreen();
});

test('rejects an unknown local report without requesting server details or photos', async () => {
  jest.mocked(loadReportHistory).mockResolvedValue([]);
  await render(<OwnedReportScreen />);
  await screen.findByText('This report is not saved on this device.');
  expect(loadOwnedReport).not.toHaveBeenCalled();
  expect(loadReportPhoto).not.toHaveBeenCalled();
});

test('expires photo grants and obtains a fresh grant only after an explicit reload', async () => {
  jest.useFakeTimers();
  const view = await render(<PrivateReportPhoto entry={entry} position={0} />);
  await screen.findByLabelText('Report photo 1');
  await act(() => jest.advanceTimersByTimeAsync(60_001));
  expect(screen.queryByLabelText('Report photo 1')).not.toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Reload photo 1' }));
  await screen.findByLabelText('Report photo 1');
  expect(loadReportPhoto).toHaveBeenCalledTimes(2);
  const signal = jest.mocked(loadReportPhoto).mock.calls[1][2];
  await view.unmount();
  await waitFor(() => expect(signal.aborted).toBe(true));
});
