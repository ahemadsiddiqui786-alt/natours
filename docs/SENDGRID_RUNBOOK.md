# SendGrid Marketing Email — Setup Runbook

This runbook covers everything that must be done **in the SendGrid dashboard and at your DNS provider**, plus how it maps to the code that already exists in this repo.

Legend:
- **[YOU]** — must be done by you (dashboard / DNS / billing). The agent cannot perform these.
- **[DONE]** — already implemented in this repo.

---

## 0. Prerequisites

- A domain you control (example: `ahmad.io`) with access to its DNS zone.
- A mailbox on that domain for the "from" address (example: `hello@ahmad.io`).
- Ability to consume email replies / bounces (a real mailbox, not a black hole).

---

## 1. Create and verify the SendGrid account  **[YOU]**

1. Sign up at `https://signup.sendgrid.com`.
2. Verify your email address via the confirmation link.
3. Complete the onboarding questionnaire (company, address, sending volume). Under
   **CAN-SPAM / GDPR**, your real postal address is required and will be shown in the
   footer of marketing emails.
4. Enable **2FA** and restrict login by IP if available (Settings → Account details).
5. (Optional, needed for dedicated IP) Upgrade to a plan that includes a dedicated IP.

**Acceptance:** you can log in and see the dashboard.

---

## 2. Create an API key  **[YOU]**

Settings → API Keys → **Create API Key** → *Restricted Access*.

Enable these scopes:

| Scope | Why |
| --- | --- |
| `mail.send` | Send transactional + marketing mail |
| `marketing.read` / `marketing.write` | Contact lists, Single Sends |
| `templates.read` | Read dynamic templates |
| `asm.groups.read` / `asm.groups.write` | Unsubscribe groups |
| `tracking.read` | Read tracking settings |
| `whitelabel.read` | Read domain authentication status |

Copy the key (shown once) and store it:

```
SENDGRID_API_KEY=SG.xxxxxxxx
```

> The key is a secret. Never commit `config.env` to git (it is already gitignored here).

---

## 3. Authenticate your sending domain (SPF + DKIM)  **[YOU]**

Settings → Sender Authentication → **Authenticate Your Domain**.

1. Choose DNS host = *Other Host* (or your registrar).
2. "Do you want to brand the links for this domain?" → **Yes** (adds link branding CNAME).
3. SendGrid gives you **CNAME records**. The names/values are unique to your account; use the
   exact ones shown. The pattern is:

| Purpose | Type | Host (name) | Value | 
| --- | --- | --- | --- |
| Mail / SPF | CNAME | `em1234.ahmad.io` | `u1234.wl.sendgrid.net` |
| DKIM 1 | CNAME | `s1._domainkey.ahmad.io` | `s1.domainkey.u1234.wl.sendgrid.net` |
| DKIM 2 | CNAME | `s2._domainkey.ahmad.io` | `s2.domainkey.u1234.wl.sendgrid.net` |
| Link branding | CNAME | `url1234.ahmad.io` | `sendgrid.net` |

4. Add all three/four records at your DNS provider, then click **Verify** in SendGrid.

**Why CNAME and not a raw SPF TXT?** With CNAME-based domain authentication, the Mail CNAME
resolves to a `sendgrid.net` SPF policy that SendGrid maintains, so you get SPF **and** DKIM
without editing your root SPF record. If you prefer the manual/Advanced setup instead, add a
TXT record on the sending subdomain:

```
v=spf1 include:sendgrid.net ~all
```

> Do **not** create more than one SPF record on the same host. If your root domain already has
> an SPF record, merge with `include:sendgrid.net` rather than adding a second record.

**Acceptance:** domain shows **Verified** in Sender Authentication, `dns.valid = true` for DKIM.

---

## 4. Add a DMARC record  **[YOU]**

Add a TXT record at `_dmarc.ahmad.io` (start permissive, tighten later):

```
v=DMARC1; p=none; rua=mailto:dmarc@ahmad.io; pct=100; adkim=r; aspf=r
```

Recommendation: after 2–4 weeks of clean DMARC aggregate reports, move to `p=quarantine`
then `p=reject`. DMARC requires at least one of SPF/DKIM to align; step 3 provides DKIM.

**Acceptance:** `dig TXT _dmarc.ahmad.io` returns the policy.

---

## 5. Verified sender identity  **[YOU]**

Sender Authentication → **Verify a Single Sender** (or use the domain from step 3).

Record the resulting **sender ID** (numeric) for Marketing "Single Sends":

```
SENDGRID_FROM_EMAIL=hello@ahmad.io
SENDGRID_FROM_NAME=Ahmad Siddiqui
SENDGRID_SENDER_ID=1234567
```

**Acceptance:** the sender shows as verified.

---

## 6. Dedicated IP (optional)  **[YOU]**

Only needed for high, steady volume (typically **>100k emails/month**). A dedicated IP with
low/spiky volume hurts deliverability.

1. Buy the dedicated IP add-on, or request one via a support ticket.
2. Enable **Automated IP Warmup** (Settings → IP Warmup) — SendGrid ramps volume over ~2–4 weeks.
3. In code, pin sends to a pool with the `X-SMTPAPI` header `"ip_pool"` if you use multiple pools.

If your volume is low, **stay on the shared IP pool** — it is already warmed.

---

## 7. Unsubscribe group (ASM)  **[YOU]**

Settings → **Unsubscribe Groups** → create one, e.g. *Natours Marketing*.
Copy the numeric group id:

```
SENDGRID_UNSUBSCRIBE_GROUP_ID=12345
```

Settings → **Tracking** → **Subscription Tracking** → **ON**, and set the
"Unsubscribe landing page" and "Replace `{{{unsubscribe}}}`" options.

The newsletter send in this repo passes `suppression_group_id` for you, so SendGrid injects a
compliant, per-recipient unsubscribe link and honours opt-outs automatically.

---

## 8. Marketing lists and segmentation  **[YOU]**

Marketing → **Contacts** → create a list (e.g. *Newsletter*). Copy its id:

```
SENDGRID_MARKETING_LIST_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

Segmentation options:
- **Custom fields** (Marketing → Custom Fields): `first_name`, `last_name`, `signup_date`, `country`.
- **Segments**: saved contact queries (e.g. `country = "IN" AND signup_date > "2026-01-01"`).

**[DONE]** `utils/marketing.js` exposes `upsertContacts(contacts, listIds)` — upserts contacts
and attaches them to a list (idempotent on email), and `addContactsToList(listId, contacts)`.

---

## 9. Email templates  **[YOU]**

Two options:

- **Dynamic templates** — Design Library → create a template → add a version → copy the
  `d-xxxxxxxx` id into:
  ```
  SENDGRID_TEMPLATE_WELCOME=d-xxxxxxxx
  SENDGRID_TEMPLATE_NEWSLETTER=d-xxxxxxxx
  ```
- **Pug templates in this repo** — used directly for transactional mail and for the newsletter
  HTML body ([views/email/newsletter.pug](../views/email/newsletter.pug)). Run
  `npm run sendgrid:render` to export the HTML and preview it.

---

## 10. Tracking settings (opens, clicks, bounces, spam)  **[YOU]**

Settings → **Tracking**:

| Setting | Action |
| --- | --- |
| Click Tracking | ON |
| Open Tracking | ON |
| Subscription Tracking | ON (required for step 7) |
| Google Analytics UTM | optional |
| Event Webhook | ON — point to your endpoint |

**Bounces and spam reports are not "tracking settings" — they arrive via the Event Webhook.**
Subscribe to at least: `bounce`, `blocked`, `spamreport`, `unsubscribe`, `delivered`, `open`, `click`.
Implement an endpoint that:
- suppresses hard bounces (`bounce` with `type=blocked/bounced`),
- feeds `spamreport` into suppression,
- stores `open`/`click` events for campaign analytics.

**[DONE]** `utils/marketing.js#getTrackingSettings()` reads the current state;
`scripts/sendgrid.js check` reports it.

---

## 11. Compliance  **[YOU]**

| Regime | Requirement | How it is met |
| --- | --- | --- |
| CAN-SPAM (US) | Working unsubscribe, honoured within 10 days, valid physical postal address, no deceptive subject/from | ASM unsubscribe group (§7) + footer address in `baseEmail.pug` |
| GDPR (EU) / CASL (CA) | Explicit consent, purpose stated, easy opt-out, records of consent | Store consent timestamp/source at signup; unsubscribe link in every marketing send |
| Gmail/Yahoo bulk-sender rules (2024+) | SPF **and** DKIM aligned, DMARC, one-click `List-Unsubscribe` | §3, §4, subscription tracking; SendGrid adds `List-Unsubscribe` headers |

**[DONE]** `views/email/baseEmail.pug` footer now renders `unsubscribeUrl` (falls back to `#`).

---

## 12. Deliverability testing  **[YOU]**

1. `npm run sendgrid:render` → open `docs/newsletter-preview.html` in Chrome, Firefox, Safari,
   Outlook (web), and the Apple Mail / Gmail mobile apps.
2. Send to a **seed list** (Gmail, Outlook/Hotmail, Yahoo, iCloud). Check inbox vs promotions vs spam.
3. Run the message through `mail-tester.com` — target **9/10 or 10/10**.
4. Check the SPF/DKIM/DMARC result in the raw headers (`Authentication-Results`).
5. Verify the unsubscribe link works and the contact appears in the suppression list.
6. Watch SendGrid → **Stats** for bounce / spam-report rate. Keep bounces < 2% and spam < 0.1%.

---

## 13. Wire it into this project  **[DONE]**

`config.env` (already added):

```
SENDGRID_API_KEY=SG.REPLACE_WITH_YOUR_API_KEY
SENDGRID_FROM_EMAIL=hello@ahmad.io
SENDGRID_FROM_NAME=Ahmad Siddiqui
SENDGRID_UNSUBSCRIBE_GROUP_ID=0
SENDGRID_MARKETING_LIST_ID=REPLACE_WITH_LIST_ID
SENDGRID_SENDER_ID=0
SENDGRID_TEMPLATE_WELCOME=d-REPLACE_ME
SENDGRID_TEMPLATE_NEWSLETTER=d-REPLACE_ME
SENDGRID_SANDBOX_MODE=true   # keep true until you are ready to deliver for real
```

Commands:

```
npm run sendgrid:check        # validation report -> docs/SENDGRID_VALIDATION_REPORT.md
npm run sendgrid:render       # export the newsletter HTML for client testing
npm run sendgrid:newsletter   # create + schedule a Marketing "Single Send" to the list
```

`NODE_ENV=production` makes `utils/email.js` send via SendGrid; in development it keeps using
Mailtrap. `SENDGRID_SANDBOX_MODE=true` makes SendGrid validate but **not deliver** the mail —
turn it off only when you are ready to send for real.

---

## 14. Acceptance criteria

The setup is **fully operational** only when `npm run sendgrid:check` reports
`Overall: OPERATIONAL` **and** a seed round-trip shows:

- [ ] Domain Authenticated (`valid=true`) with DKIM passing
- [ ] SPF passing and DMARC record present
- [ ] Verified sender id configured
- [ ] Unsubscribe group + Subscription Tracking enabled, unsubscribe link works
- [ ] Marketing list + segments exist and contacts are upsertable
- [ ] Click/Open tracking ON; Event Webhook receiving `bounce` + `spamreport`
- [ ] Seed emails land in inbox, mail-tester ≥ 9/10
- [ ] At least one newsletter "Single Send" delivered and its opens/clicks visible in Stats

Until every box is ticked with **real** evidence, the configuration is **not** operational.
