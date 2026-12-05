export type ReportEmailJob = { uploadAttemptId: string };

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function enqueueReportEmail(
  queue: Pick<Queue<ReportEmailJob>, 'send'>,
  uploadAttemptId: string,
) {
  // The upload attempt is locked while publishing. Bound that wait even if the binding stalls.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Report email queue timed out')), 5000);
    });
    await Promise.race([queue.send({ uploadAttemptId }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function consumeReportEmail(
  messages: readonly Pick<Message<unknown>, 'body' | 'ack' | 'retry'>[],
  deliver: (
    uploadAttemptId: string,
  ) => Promise<{ log: string; retryAfterSeconds?: number } | undefined>,
) {
  for (const message of messages) {
    const job = message.body;
    if (
      !job ||
      typeof job !== 'object' ||
      !('uploadAttemptId' in job) ||
      typeof job.uploadAttemptId !== 'string' ||
      !UUID.test(job.uploadAttemptId)
    ) {
      console.warn('Invalid report email queue message discarded.');
      message.ack();
      continue;
    }

    try {
      const result = await deliver(job.uploadAttemptId);
      if (result) console.log(result.log);
      if (result?.retryAfterSeconds === undefined) message.ack();
      else message.retry({ delaySeconds: result.retryAfterSeconds });
    } catch {
      // Database or transport errors may contain connection details or report content.
      console.warn('Report email dispatch could not complete; retry scheduled.');
      message.retry({ delaySeconds: 60 });
    }
  }
}
