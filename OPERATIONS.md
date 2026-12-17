# Running Creepstry

Use Node.js 24. No package installation is required. Run `node --test` then `node server.mjs` and open http://localhost:4173. Use localhost consistently because Steam returns to the configured origin. To configure credentials copy .env.example to .env and run `node --env-file=.env server.mjs`.

## Hosting

Run one persistent Node process behind an HTTPS reverse proxy. Forward /api/ unchanged. Set HOST to the required bind interface, PORT to the internal port, API_ORIGIN to the external API origin without a trailing slash and SITE_URL to the full Pages URL including its trailing slash. Use sibling HTTPS hosts on the same registered domain for SameSite cookies. Sessions live in process memory for up to 24 hours and end on restart. Apply per-client rate limits at the proxy. The in-process limiter counts the proxy address if all traffic comes from one proxy.

Set STEAM_KEY only in the backend environment for Valve profile and match history checks. Without this key Steam OpenID still works, but an empty OpenDota response cannot confirm privacy. OPENDOTA_KEY is optional. Do not expose either key to Pages. Avoid logging OpenID query strings or upstream requests containing keys.

Set the repository variable API_ORIGIN to the public HTTPS backend origin. Select GitHub Actions for Pages and run the manual Pages workflow. Only public/ is deployed. Configure the custom domain separately. The app uses hash routing.

Verify login on the target domain, callback and logout with a Steam account. Check public and private history responses. Confirm that cookies are Secure and HttpOnly on HTTPS. Test API throttling before opening access to a large audience.
