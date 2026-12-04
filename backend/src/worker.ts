import { env, waitUntil } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import { createApp } from './app.js';
import { checkDatabase } from './db/readiness.js';
import { createLayersRepository } from './modules/gis/layers.repo.js';
import { developmentReporting } from './modules/reports/development-reporting.js';
import { runReportDelivery } from './modules/reports/run-report-delivery.js';

const bindings = env as unknown as Record<string, unknown>;
const connectionString = () => env.HYPERDRIVE.connectionString;
let dispatchLeaseUntil = 0;

async function dispatchReports(observationId?: string) {
  // Limit attachment buffering to one message per isolate. Other reports stay in the outbox.
  const now = Date.now();
  if (dispatchLeaseUntil > now) return;
  const budgetMs = observationId ? 20_000 : 45_000;
  // Leave time to record the outcome. Expire the local lease if the runtime cancels the task.
  const leaseUntil = now + budgetMs + 10_000;
  dispatchLeaseUntil = leaseUntil;
  try {
    const signal = AbortSignal.timeout(budgetMs);
    console.log(await runReportDelivery(bindings, connectionString, { observationId, signal }));
  } finally {
    if (dispatchLeaseUntil === leaseUntil) dispatchLeaseUntil = 0;
  }
}

const app = createApp({
  layers: createLayersRepository(() => env.HYPERDRIVE.connectionString),
  checkReadiness: () => checkDatabase(env.HYPERDRIVE.connectionString),
  reporting: developmentReporting(bindings, connectionString),
  onReportAccepted: (observationId) => waitUntil(dispatchReports(observationId)),
});
app.listen(3000);

const http = httpServerHandler({ port: 3000 });

export default {
  fetch: (request, bindings, context) => http.fetch!(request, bindings, context),
  // Cron trigger (production only): send due report notifications through SES.
  scheduled(_controller, _bindings, context) {
    context.waitUntil(dispatchReports());
  },
} satisfies ExportedHandler<CloudflareBindings>;
