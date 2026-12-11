const CHECK_INTERVAL_MS = 5_000;
const CHECK_THRESHOLD = 2;

export class OriginSelection {
  constructor(origins, fetchOrigin = fetch, now = Date.now, save = async () => {}) {
    this.origins = origins;
    this.fetchOrigin = fetchOrigin;
    this.now = now;
    this.save = save;
    this.health = {
      azureUsable: null,
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      active: null,
      nextCheck: 0,
    };
    this.inFlight = null;
  }

  async probe(origin) {
    try {
      const response = await this.fetchOrigin(new URL("/api/ready", origin), {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        return false;
      }
      return (await response.json()).ready === true;
    } catch {
      return false;
    }
  }

  async check() {
    const health = this.health;
    const azureReady = await this.probe(this.origins.azure);
    if (azureReady) {
      health.consecutiveFailures = 0;
      health.consecutiveSuccesses = Math.min(CHECK_THRESHOLD, health.consecutiveSuccesses + 1);
      if (health.azureUsable === null || health.consecutiveSuccesses >= CHECK_THRESHOLD) {
        health.azureUsable = true;
      }
    } else {
      health.consecutiveSuccesses = 0;
      health.consecutiveFailures = Math.min(CHECK_THRESHOLD, health.consecutiveFailures + 1);
      if (health.azureUsable === null || health.consecutiveFailures >= CHECK_THRESHOLD) {
        health.azureUsable = false;
      }
    }

    if (health.azureUsable) {
      health.active = "azure";
    } else {
      health.active = (await this.probe(this.origins.render)) ? "render" : null;
    }
    health.nextCheck = this.now() + CHECK_INTERVAL_MS;
    await this.save(health);
  }

  async select() {
    if (!this.inFlight && this.now() >= this.health.nextCheck) {
      this.inFlight = this.check().finally(() => { this.inFlight = null; });
    }
    if (this.inFlight) await this.inFlight;
    return this.health.active;
  }
}

export async function forward(request, origins, selectOrigin, fetchOrigin = fetch) {
  const requestUrl = new URL(request.url);
  const isSignaling = requestUrl.pathname === "/socket.io/";
  if (
    !isSignaling &&
    requestUrl.pathname !== "/ws/accounts" &&
    !/^\/(api|uploads|assets)\//.test(requestUrl.pathname)
  ) {
    return new Response("Not found", { status: 404 });
  }

  // Keep an existing Engine.IO session on the provider that issued its ID.
  const sessionHost = isSignaling && /^(azure|render)-[a-f0-9-]+$/.exec(
    requestUrl.searchParams.get("sid") ?? ""
  )?.[1];
  const provider = sessionHost || await selectOrigin();
  if (!provider) {
    return Response.json({ message: "Backend is temporarily unavailable." }, {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "5" },
    });
  }

  const targetUrl = new URL(origins[provider]);
  targetUrl.pathname = requestUrl.pathname;
  targetUrl.search = requestUrl.search;
  const upstream = new Request(targetUrl, request);
  upstream.headers.delete("host");
  let response;
  try {
    // A submitted request may already have made changes. Send it only once.
    response = await fetchOrigin(upstream, { redirect: "manual", cache: "no-store" });
  } catch {
    return Response.json({ message: "Backend connection was interrupted." }, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (response.status === 101) return response;
  const routedResponse = new Response(response.body, response);
  routedResponse.headers.set("X-MCPA-Backend", provider);
  return routedResponse;
}
