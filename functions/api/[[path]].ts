// Pages Function for every /api/* request. Hono v5 dropped its Pages adapter, so the app's own
// fetch handler is called directly.
import { app } from "../../server/app";
import type { Env } from "../../server/env";

export const onRequest: PagesFunction<Env> = (ctx) =>
  app.fetch(ctx.request, ctx.env, {
    waitUntil: ctx.waitUntil.bind(ctx),
    passThroughOnException: ctx.passThroughOnException.bind(ctx),
    props: {},
  } as unknown as ExecutionContext);
