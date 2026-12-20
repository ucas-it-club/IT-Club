# Committee sign-in links

The production Worker serves four additional entry points after the domain owner connects them.

| Committee | Host |
| --- | --- |
| Events | events.ucasit.club |
| Media | media.ucasit.club |
| Communications | communications.ucasit.club |
| Partnerships | partnerships.ucasit.club |

Each host redirects its root to /admin and /en to /en/admin on the same host. A signed-in user's role determines access regardless of the hostname. Sessions can differ between origins.

## Deployment

The domain owner uses Hostinger for ucasit.club. Verify the authoritative nameservers and current hosting before changing any records. If Hostinger manages DNS, coordinate the required hostname and certificate setup with the hosting provider in hPanel. The Cloudflare steps below apply only when the zone and production Worker share a Cloudflare account. Do not replace existing nameservers or apex records for this change.

1. Deploy the tested Worker revision. Check the current production Worker for ucasit.club before adding domains.
2. In Cloudflare Workers & Pages, open the production Worker, then Settings → Domains & Routes → Add → Custom Domain. Add each hostname above individually. Check for existing DNS records or services before changing a hostname.
3. After certificate activation, verify each HTTPS root and English entry with a signed-out browser. Confirm the hostname stays unchanged and the login page appears.
4. Check a restricted account on two different committee hosts. It should see the same allowed sections on both. Verify the public homepage and preview URLs still open normally.
