# SendGrid Marketing Email - Validation Report

- Generated: 2026-12-19T09:51:44.933Z
- NODE_ENV: `development`
- API key: placeholder (not a real key)
- Sandbox mode: `true`
- From address: `hello@ahmad.io`
- Marketing list id: `REPLACE_WITH_LIST_ID`
- Unsubscribe group id: `0`

## Results

| Check | Status | Detail |
| --- | --- | --- |
| Sender Identity | FAIL | SENDGRID_API_KEY is not configured. Create a key in the SendGrid dashboard and add it to config.env. |
| Domain Authentication (SPF/DKIM) | FAIL | SENDGRID_API_KEY is not configured. Create a key in the SendGrid dashboard and add it to config.env. |
| Unsubscribe Groups (ASM) | FAIL | SENDGRID_API_KEY is not configured. Create a key in the SendGrid dashboard and add it to config.env. |
| Marketing Lists | FAIL | SENDGRID_API_KEY is not configured. Create a key in the SendGrid dashboard and add it to config.env. |
| Dynamic Templates | FAIL | SENDGRID_API_KEY is not configured. Create a key in the SendGrid dashboard and add it to config.env. |
| Tracking Settings | FAIL | SENDGRID_API_KEY is not configured. Create a key in the SendGrid dashboard and add it to config.env. |

## Summary

- Passed: 0/6
- Overall: **NOT OPERATIONAL**

> A "PASS" means the SendGrid API answered successfully for that area with a real API key.
> Run this report only after completing the steps in docs/SENDGRID_RUNBOOK.md.
