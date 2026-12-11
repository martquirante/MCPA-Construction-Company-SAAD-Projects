import assert from "node:assert/strict";
import test from "node:test";
import { forward, OriginSelection } from "../src/routing.mjs";

const origins = {
  azure: "https://primary.example",
  render: "https://standby.example",
};

test("prefers Azure, waits through a transient outage, and returns after two healthy probes", async () => {
  let now = 0;
  let azureReady = true;
  let renderReady = true;
  const probes = [];
  const router = new OriginSelection(origins, async (url) => {
    const azure = url.origin === origins.azure;
    probes.push(azure ? "azure" : "render");
    return Response.json({ ready: azure ? azureReady : renderReady });
  }, () => now);

  assert.deepEqual(await Promise.all([router.select(), router.select()]), ["azure", "azure"]);
  assert.deepEqual(probes, ["azure"]);

  azureReady = false;
  now += 5_000;
  assert.equal(await router.select(), "azure");
  now += 5_000;
  assert.equal(await router.select(), "render");

  renderReady = false;
  now += 5_000;
  assert.equal(await router.select(), null);

  azureReady = true;
  now += 5_000;
  assert.equal(await router.select(), null);
  now += 5_000;
  assert.equal(await router.select(), "azure");
  assert.equal(probes.at(-1), "azure");
});

test("checks that a startup response actually belongs to a ready backend", async () => {
  const router = new OriginSelection(origins, async (url) => {
    if (url.origin === origins.azure) return new Response("<html>Starting</html>");
    return Response.json({ ready: true });
  });
  assert.equal(await router.select(), "render");
});

test("preserves the Azure recovery threshold across health coordinator restarts", async () => {
  let now = 0;
  let azureReady = false;
  let snapshot;
  const probe = async (url) => Response.json({
    ready: url.origin === origins.render || azureReady,
  });
  const createRouter = () => new OriginSelection(origins, probe, () => now, async (health) => {
    snapshot = structuredClone(health);
  });
  const original = createRouter();
  assert.equal(await original.select(), "render");

  const restarted = createRouter();
  restarted.health = snapshot;
  azureReady = true;
  now += 5_000;
  assert.equal(await restarted.select(), "render");
  now += 5_000;
  assert.equal(await restarted.select(), "azure");
});

test("forwards a request once even if communication fails after sending a write", async () => {
  const request = new Request("https://gateway.example/api/briefs?new=1", {
    method: "POST",
    body: "attachment content",
    headers: { "Content-Type": "application/octet-stream", Authorization: "Bearer test" },
  });
  let attempts = 0;
  const response = await forward(request, origins, async () => "azure", async (upstream) => {
    attempts++;
    assert.equal(upstream.url, "https://primary.example/api/briefs?new=1");
    assert.equal(upstream.headers.get("Authorization"), "Bearer test");
    assert.equal(await upstream.text(), "attachment content");
    throw new Error("Disconnected after write");
  });
  assert.equal(attempts, 1);
  assert.equal(response.status, 502);
});

test("pins an existing Socket.IO session while new connections follow the active host", async () => {
  const forwardTo = async (upstream) => new Response(upstream.url);
  const oldSession = new Request("https://gateway.example/socket.io/?sid=render-a1b2&transport=polling");
  const newSession = new Request("https://gateway.example/socket.io/?transport=polling");
  const pinned = await forward(oldSession, origins, async () => "azure", forwardTo);
  const fresh = await forward(newSession, origins, async () => "azure", forwardTo);
  assert.equal(pinned.headers.get("X-MCPA-Backend"), "render");
  assert.equal(fresh.headers.get("X-MCPA-Backend"), "azure");
  assert.match(await pinned.text(), /^https:\/\/standby.example\/socket.io\//);
});
