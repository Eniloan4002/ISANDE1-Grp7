# Public `/apply` Portal Security Controls (ICI2-109 & ICI2-110)

This document summarizes the upload hardening, per-IP rate limiting, and CAPTCHA provider architecture protecting the public prospective-student enrollment portal (`/apply` → `POST /api/public/enrollment/submissions`).

---

## 1. Hardened File Uploads (ICI2-109)

- **Magic-byte content validation:** Uploaded bytes are inspected directly for genuine PDF (`%PDF-`), PNG (`89 50 4E 47 0D 0A 1A 0A`), or JPEG (`FF D8 FF` + valid marker) signatures. Renamed or disguised payloads (e.g., `.exe` renamed `.pdf`, HTML/JS renamed `.jpg`, or PNG bytes renamed `.pdf`) are rejected with `400 Bad Request`.
- **Plain filename hygiene:** Filenames containing paths (`/`, `\`, `..`) or control characters are rejected.
- **Per-file and per-request limits:** Enforced explicitly via `ici.public-upload.max-file-bytes` (default `2 MB`), `ici.public-upload.max-request-bytes` (default `5 MB`), and `ici.public-upload.max-files` (`4`), returning `413 Payload Too Large` on violation.
- **Malware scanning (`UploadMalwareScanner`):**
  - `builtin` (default): blocks EICAR test signatures, PDF `/JavaScript`, `/JS`, `/Launch` actions, and embedded `<script` / `<?php` payloads.
  - `clamav` (production on-premise option): streams every upload to a local `clamd` daemon over the ClamAV `INSTREAM` protocol (`127.0.0.1:3310`) and fails closed (`503`) if `clamd` is unavailable.
- **Private storage outside the public web path:** Files are stored under randomized UUID keys in PostgreSQL (`portal_requirement_attachments`) and optionally mirrored to an external private directory (`ici.public-upload.storage-dir`) using only the UUID filename. Files are never reachable by direct URL and are served only through the authenticated, campus-scoped Registrar endpoint `GET /api/applications/{applicationId}/requirements/{code}/attachment` with `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and `Cache-Control: no-store`.

---

## 2. Per-IP Rate Limiting (ICI2-110)

- `PublicSubmissionRateLimiter` enforces a sliding-window burst cap per client IP on `POST /api/public/enrollment/submissions` (default: **5 requests per 60 seconds per IP**).
- Exceeded bursts return **`429 Too Many Requests`** (`application/problem+json`) with a standard **`Retry-After`** header indicating how many seconds to wait.
- `ici.public-apply.rate-limit.trust-forwarded-for` defaults to `false` so attackers cannot spoof `X-Forwarded-For` headers directly against the Spring Boot service. Enable it only when running behind a trusted on-premise reverse proxy (e.g., Nginx) that strips and rewrites `X-Forwarded-For`.

---

## 3. CAPTCHA Provider Choice & Cost Analysis (On-Premise Production)

### Chosen Default: Self-Hosted HMAC-Signed Challenge (`provider: self-hosted`)

| Criterion | Self-Hosted HMAC Challenge (Default) | Cloudflare Turnstile (Optional Mode) | Google reCAPTCHA v2/v3 |
| --- | --- | --- | --- |
| **Recurring Cost** | **PHP 0 / \$0 forever** | \$0/month (Free tier up to 1M assessments/month) | Free up to 10k assessments/month (Enterprise paid above) |
| **Works on On-Premise Server / Campus LAN Outage** | **Yes — 100% local, zero internet dependency** | No — requires outbound HTTPS to Cloudflare | No — requires outbound HTTPS to Google |
| **Data Privacy Act (RA 10173)** | **Zero external telemetry** leaves ICI's server | Sends visitor IP & browser metadata to Cloudflare | Sends visitor IP & browser telemetry to Google |
| **Replay & Tamper Protection** | HMAC-SHA256 signed token, 5-min TTL, single-use nonce | Server-side `siteverify` single-use token | Server-side `siteverify` single-use token |

**Recommendation for ICI Local 2.0:**
1. **Use `self-hosted` (the built-in default) on the on-premise Iligan server.** It costs **\$0**, requires no third-party accounts or API keys, remains operational during campus ISP interruptions, and keeps applicant metadata strictly on-premise for RA 10173 compliance.
2. **Optional internet-facing upgrade:** If ICI exposes `/apply` directly to the public internet and later needs invisible bot-scoring, operators can switch `PUBLIC_APPLY_CAPTCHA_PROVIDER=turnstile` with `PUBLIC_APPLY_TURNSTILE_SITE_KEY` and `PUBLIC_APPLY_TURNSTILE_SECRET_KEY` (Cloudflare Turnstile Free tier — **\$0/month**) without changing application code.
