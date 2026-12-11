# Backend routing

Azure App Service is the preferred origin and the existing Render service is the standby. Both run the Express backend and use the same production database configuration and JWT signing secret. Vercel serves the frontend.

1. Set the Azure app's production settings from the secure source used for Render. Match `JWT_SECRET`, the Supabase and Neon settings, and any enabled storage, email, OAuth, and TURN integrations. Deploy the backend through the `mcpaconstruction` GitHub Actions workflow and ensure Render runs the same revision.
2. Confirm that `/api/ready` returns `200` and `{"ready":true}` from each provider. Provision the Worker on the existing Cloudflare account with `npx wrangler deploy --config gateway/wrangler.toml` and test `/api/health` through its assigned HTTPS hostname. The `X-MCPA-Backend` response header identifies the origin.
3. Set `BACKEND_GATEWAY_URL` to the verified Worker origin in the Vercel frontend project and redeploy. Verify the public health route, authenticated requests, and a new Socket.IO connection. Removing this setting and redeploying restores the frontend's previous direct routing.

The routing Worker checks Azure when traffic arrives and the current health result is at least five seconds old. An established Azure route switches after two failed probes and returns after two successful probes. Render is checked only when needed. A sleeping Render service can take about a minute to start. New Socket.IO connections follow the active route. Existing Engine.IO polling sessions stay with their original host and reconnect when that host drops their connection.

Run the isolated routing tests with `node --test gateway/test/routing.test.mjs`. Exercise outage and recovery on a staging deployment using controlled origins.
