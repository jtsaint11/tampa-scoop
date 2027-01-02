# The Tampa Scoop main site

Static site for [https://thetampascoop.com](https://thetampascoop.com), recovered from the live Cloudflare Pages project `tampa-scoop-signup`.

- `public/` is the Pages output directory (`destination_dir` on that project).
- `functions/` proxies `/directory/*` and `/events/*`, handles `/api/subscribe`, and serves the 404 page.

This project is currently deployed with Direct Upload, not from GitHub. After merging SEO changes, deploy with Wrangler from this folder so guides, `robots.txt`, and the directory proxy go live:

```bash
npx wrangler pages deploy public --project-name tampa-scoop-signup
```

Keep the existing Pages environment variables `BEEHIIV_API_KEY` and `TURNSTILE_SECRET`. Do not commit those values.
