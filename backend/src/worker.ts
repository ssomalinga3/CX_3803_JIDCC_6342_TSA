import { env } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import { createApp } from './app.js';
import { checkDatabase } from './db/readiness.js';
import { createLayersRepository } from './modules/gis/layers.repo.js';
import { developmentReporting } from './modules/reports/development-reporting.js';
import { runScheduledDelivery } from './modules/reports/scheduled-delivery.js';

const app = createApp({
  layers: createLayersRepository(() => env.HYPERDRIVE.connectionString),
  checkReadiness: () => checkDatabase(env.HYPERDRIVE.connectionString),
  reporting: developmentReporting(
    env as unknown as Record<string, unknown>,
    () => env.HYPERDRIVE.connectionString,
  ),
});
app.listen(3000);

const http = httpServerHandler({ port: 3000 });

export default {
  fetch: (request, bindings, context) => http.fetch!(request, bindings, context),
  // Cron trigger (production only): send due report notifications through SES.
  scheduled(_controller, _bindings, context) {
    context.waitUntil(
      runScheduledDelivery(
        env as unknown as Record<string, unknown>,
        () => env.HYPERDRIVE.connectionString,
      ).then((line) => console.log(line)),
    );
  },
} satisfies ExportedHandler<CloudflareBindings>;
