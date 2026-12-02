export type NotificationWork = {
  notificationId: string;
  observationId: string;
  attemptId: string;
  recipient: string;
  categoryId: string;
  note: string | null;
  acceptedAt: Date;
  attempts: number;
};

/**
 * `unavailable` means the provider refused the sender before any message was
 * submitted (authentication, DNS or sender rejection). The work is released
 * without consuming an attempt and the run stops.
 */
export type DeliveryOutcome = 'delivered' | 'retry' | 'failed' | 'uncertain' | 'unavailable';
export interface EmailAdapter {
  send(work: NotificationWork): Promise<DeliveryOutcome>;
}
export interface NotificationRepository {
  claim(): Promise<NotificationWork | undefined>;
  complete(work: NotificationWork, outcome: DeliveryOutcome): Promise<void>;
}

/** A provider result and the database acknowledgement may both be lost. Never blindly resend. */
export async function deliverNext(
  repository: NotificationRepository,
  adapter: EmailAdapter,
): Promise<DeliveryOutcome | 'empty'> {
  const work = await repository.claim();
  if (!work) return 'empty';
  let outcome: DeliveryOutcome;
  try {
    outcome = await adapter.send(work);
  } catch {
    outcome = 'uncertain';
  }
  await repository.complete(work, outcome);
  return outcome;
}

export type DispatchSummary = {
  counts: Partial<Record<DeliveryOutcome, number>>;
  stopped: 'empty' | 'unavailable' | 'limit';
};

/**
 * Sends due work one notification at a time until the queue is empty, the provider
 * refuses the sender (so a configuration error cannot fail queued work) or the
 * per-run limit is reached.
 */
export async function dispatchDue(
  repository: NotificationRepository,
  adapter: EmailAdapter,
  limit: number,
): Promise<DispatchSummary> {
  const counts: DispatchSummary['counts'] = {};
  for (let index = 0; index < limit; index += 1) {
    const outcome = await deliverNext(repository, adapter);
    if (outcome === 'empty') return { counts, stopped: 'empty' };
    counts[outcome] = (counts[outcome] ?? 0) + 1;
    if (outcome === 'unavailable') return { counts, stopped: 'unavailable' };
  }
  return { counts, stopped: 'limit' };
}

/** Counts only: never recipients, report content or provider error text. */
export function describeDispatch(summary: DispatchSummary): string {
  const counts = Object.entries(summary.counts)
    .map(([outcome, count]) => `${outcome}=${count}`)
    .join(' ');
  return `Report email dispatch: ${counts || 'nothing due'} (stopped: ${summary.stopped})`;
}
