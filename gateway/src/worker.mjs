import { DurableObject } from "cloudflare:workers";
import { forward, OriginSelection } from "./routing.mjs";

function origins(env) {
  return { azure: env.AZURE_ORIGIN, render: env.RENDER_ORIGIN };
}

export class BackendHealth extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.selection = new OriginSelection(origins(env), fetch, Date.now, (health) =>
      ctx.storage.put("origin-health", health)
    );
    ctx.blockConcurrencyWhile(async () => {
      const health = await ctx.storage.get("origin-health");
      if (health) this.selection.health = health;
    });
  }

  async fetch() {
    return Response.json(await this.selection.select());
  }
}

export default {
  fetch(request, env) {
    return forward(request, origins(env), async () => {
      const health = env.BACKEND_HEALTH.getByName("production");
      try {
        const response = await health.fetch("https://health.internal");
        return response.ok ? await response.json() : null;
      } catch {
        return null;
      }
    });
  },
};
