import { env } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import { createApp } from './app.js';
import { checkDatabase } from './db/readiness.js';
import { createLayersRepository } from './modules/gis/layers.repo.js';
import { developmentReporting } from './modules/reports/development-reporting.js';
import { consumeReportEmail, enqueueReportEmail } from './modules/reports/report-email-queue.js';
import { runReportDelivery } from './modules/reports/run-report-delivery.js';
import { resolveQueuedObservation } from './modules/reports/submissions.repo.js';

const bindings = env as unknown as Record<string, unknown>;
const connectionString = () => env.HYPERDRIVE.connectionString;
const reporting = developmentReporting(bindings, connectionString, (id) =>
  enqueueReportEmail(env.REPORT_EMAIL_QUEUE, id),
);
const app = createApp({
  layers: createLayersRepository(connectionString),
  checkReadiness: () => checkDatabase(connectionString()),
  reporting,
  reportHistory: reporting?.history,
});
app.listen(3000);

const http = httpServerHandler({ port: 3000 });

export default {
  fetch: (request, bindings, context) => http.fetch!(request, bindings, context),
  async queue(batch) {
    await consumeReportEmail(batch.messages, async (uploadAttemptId) => {
      const observationId = await resolveQueuedObservation(connectionString, uploadAttemptId);
      if (!observationId) return;
      return runReportDelivery(
        bindings,
        connectionString,
        observationId,
        AbortSignal.timeout(45_000),
      );
    });
  },
} satisfies ExportedHandler<CloudflareBindings>;
