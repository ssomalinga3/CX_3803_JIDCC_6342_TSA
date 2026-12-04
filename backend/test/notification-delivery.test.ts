import {
  deliverNext,
  describeDispatch,
  dispatchDue,
  type DeliveryOutcome,
  type NotificationWork,
} from '../src/modules/reports/notification-delivery.js';
import { jest } from '@jest/globals';

const work: NotificationWork = {
  notificationId: 'notification',
  observationId: 'observation',
  attemptId: 'attempt',
  recipient: 'private@example.test',
  categoryId: 'dev-environmental',
  note: 'private note',
  capturedAt: new Date(),
  acceptedAt: new Date(),
  location: { reason: 'not_shared' },
  attempts: 1,
  photoKeys: [],
};

it('dispatches only claimed work and stores delivery separately from acceptance', async () => {
  const repository = {
    claim: jest.fn(async (): Promise<NotificationWork | undefined> => work),
    complete: jest.fn(async () => {}),
  };
  const adapter = { send: jest.fn(async () => 'delivered' as const) };
  await expect(deliverNext(repository, adapter)).resolves.toBe('delivered');
  expect(adapter.send).toHaveBeenCalledWith(work);
  expect(repository.complete).toHaveBeenCalledWith(work, 'delivered');
  repository.claim.mockResolvedValue(undefined);
  await expect(deliverNext(repository, adapter)).resolves.toBe('empty');
  expect(adapter.send).toHaveBeenCalledTimes(1);
});

it('holds ambiguous provider failures for reconciliation', async () => {
  const repository = { claim: jest.fn(async () => work), complete: jest.fn(async () => {}) };
  await expect(
    deliverNext(repository, {
      send: async () => {
        throw new Error('private provider text');
      },
    }),
  ).resolves.toBe('uncertain');
  expect(repository.complete).toHaveBeenCalledWith(work, 'uncertain');
});

describe('dispatchDue', () => {
  function queue(size: number) {
    let remaining = size;
    return {
      claim: jest.fn(async (): Promise<NotificationWork | undefined> =>
        remaining-- > 0 ? work : undefined,
      ),
      complete: jest.fn(async () => {}),
    };
  }
  function adapter(...outcomes: DeliveryOutcome[]) {
    return { send: jest.fn(async () => outcomes.shift() ?? ('delivered' as const)) };
  }

  it('sends until the queue is empty and counts outcomes', async () => {
    const summary = await dispatchDue(queue(3), adapter('delivered', 'retry', 'failed'), 10);
    expect(summary).toEqual({ counts: { delivered: 1, retry: 1, failed: 1 }, stopped: 'empty' });
    expect(describeDispatch(summary)).toBe(
      'Report email dispatch: delivered=1 retry=1 failed=1 (stopped: empty)',
    );
  });

  it('stops at the per-run limit without claiming more work', async () => {
    const repository = queue(5);
    await expect(dispatchDue(repository, adapter(), 2)).resolves.toEqual({
      counts: { delivered: 2 },
      stopped: 'limit',
    });
    expect(repository.claim).toHaveBeenCalledTimes(2);
  });

  it('leaves remaining notifications unclaimed when the background deadline expires', async () => {
    const controller = new AbortController();
    const repository = queue(2);
    const send = jest.fn(async () => {
      controller.abort();
      return 'delivered' as const;
    });
    await expect(dispatchDue(repository, { send }, 10, controller.signal)).resolves.toEqual({
      counts: { delivered: 1 },
      stopped: 'deadline',
    });
    expect(repository.claim).toHaveBeenCalledTimes(1);
  });

  it('stops the run when the provider refuses the sender', async () => {
    const repository = queue(5);
    const send = adapter('delivered', 'unavailable');
    await expect(dispatchDue(repository, send, 10)).resolves.toEqual({
      counts: { delivered: 1, unavailable: 1 },
      stopped: 'unavailable',
    });
    expect(send.send).toHaveBeenCalledTimes(2);
  });

  it('describes an empty run without private details', async () => {
    expect(describeDispatch(await dispatchDue(queue(0), adapter(), 10))).toBe(
      'Report email dispatch: nothing due (stopped: empty)',
    );
  });
});
