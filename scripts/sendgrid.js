#!/usr/bin/env node
/* eslint-disable */
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', 'config.env') });

const marketing = require('../utils/marketing');

const REPORT_PATH = path.join(
  __dirname,
  '..',
  'docs',
  'SENDGRID_VALIDATION_REPORT.md'
);

// --------------------------- summarisers ---------------------------
const summarizeSenders = (body) => {
  const list = (body && body.result) || [];
  if (!list.length) return 'no verified senders';
  return list
    .map((s) => `${s.from_email} (verified=${s.verified})`)
    .join('; ');
};

const summarizeDomains = (body) => {
  const list = body || [];
  if (!list.length) return 'no authenticated domains';
  return list
    .map((d) => `${d.domain} (valid=${d.valid}, subdomain=${d.subdomain})`)
    .join('; ');
};

const summarizeGroups = (body) => {
  const list = body || [];
  if (!list.length) return 'no unsubscribe groups';
  return list.map((g) => `#${g.id} ${g.name}`).join('; ');
};

const summarizeLists = (body) => {
  const list = (body && body.result) || [];
  if (!list.length) return 'no marketing lists';
  return list.map((l) => `${l.name} (${l.contact_count} contacts)`).join('; ');
};

const summarizeTemplates = (body) => {
  const list = (body && body.result) || [];
  if (!list.length) return 'no dynamic templates';
  return list.map((t) => `${t.name} [${t.id}]`).join('; ');
};

const summarizeTracking = (body) => {
  const list = (body && body.result) || [];
  if (!list.length) return 'no tracking settings returned';
  return list.map((t) => `${t.name}=${t.enabled}`).join('; ');
};

const CHECKS = [
  ['Sender Identity', marketing.getVerifiedSenders, summarizeSenders],
  ['Domain Authentication (SPF/DKIM)', marketing.getDomainAuthentication, summarizeDomains],
  ['Unsubscribe Groups (ASM)', marketing.getUnsubscribeGroups, summarizeGroups],
  ['Marketing Lists', marketing.getMarketingLists, summarizeLists],
  ['Dynamic Templates', marketing.getDynamicTemplates, summarizeTemplates],
  ['Tracking Settings', marketing.getTrackingSettings, summarizeTracking]
];

// --------------------------- helpers ---------------------------
function keyStatus() {
  const key = process.env.SENDGRID_API_KEY;
  if (!key) return 'missing';
  if (key.includes('REPLACE')) return 'placeholder (not a real key)';
  return `set (${key.slice(0, 3)}...${key.slice(-4)})`;
}

function errorDetail(err) {
  const body = err.response && err.response.body;
  if (body) {
    if (body.errors && body.errors.length) {
      return body.errors.map((e) => e.message).join('; ');
    }
    return JSON.stringify(body);
  }
  return err.message;
}

async function runChecks() {
  const results = [];
  for (const [label, fn, summarize] of CHECKS) {
    try {
      const { statusCode, body } = await fn();
      results.push({ label, ok: true, detail: `${summarize(body)} [HTTP ${statusCode}]` });
    } catch (err) {
      results.push({ label, ok: false, detail: errorDetail(err) });
    }
  }
  return results;
}

// --------------------------- commands ---------------------------
async function check() {
  const results = await runChecks();
  const passed = results.filter((r) => r.ok).length;
  const operational = passed === results.length;

  const rows = results
    .map((r) => `| ${r.label} | ${r.ok ? 'PASS' : 'FAIL'} | ${r.detail.replace(/\|/g, '\\|')} |`)
    .join('\n');

  const report = [
    '# SendGrid Marketing Email - Validation Report',
    '',
    `- Generated: ${new Date().toISOString()}`,
    `- NODE_ENV: \`${process.env.NODE_ENV || 'development'}\``,
    `- API key: ${keyStatus()}`,
    `- Sandbox mode: \`${process.env.SENDGRID_SANDBOX_MODE}\``,
    `- From address: \`${process.env.SENDGRID_FROM_EMAIL}\``,
    `- Marketing list id: \`${process.env.SENDGRID_MARKETING_LIST_ID}\``,
    `- Unsubscribe group id: \`${process.env.SENDGRID_UNSUBSCRIBE_GROUP_ID}\``,
    '',
    '## Results',
    '',
    '| Check | Status | Detail |',
    '| --- | --- | --- |',
    rows,
    '',
    '## Summary',
    '',
    `- Passed: ${passed}/${results.length}`,
    `- Overall: **${operational ? 'OPERATIONAL' : 'NOT OPERATIONAL'}**`,
    '',
    '> A "PASS" means the SendGrid API answered successfully for that area with a real API key.',
    '> Run this report only after completing the steps in docs/SENDGRID_RUNBOOK.md.',
    ''
  ].join('\n');

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, report);

  console.log(report);
  console.log(`\nReport written to ${REPORT_PATH}`);
  if (!operational) process.exitCode = 2;
}

async function render() {
  const { html, text } = marketing.renderNewsletter({
    firstName: 'Noor',
    intro: 'Three new Himalayan treks just opened for booking.',
    url: 'https://www.natours.dev/tours'
  });
  const out = path.join(__dirname, '..', 'docs', 'newsletter-preview.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`Rendered newsletter preview -> ${out}`);
  console.log(`HTML ${html.length} bytes, plain text ${text.length} bytes`);
}

async function newsletter() {
  const subject = process.env.NEWSLETTER_SUBJECT || 'Natours: new tours are live';
  const name = `Natours newsletter ${new Date().toISOString().slice(0, 10)}`;
  const res = await marketing.sendNewsletter({ name, subject, locals: {} });
  console.log(`Single Send created and scheduled: ${res.id}`);
  console.log(`Schedule response: ${JSON.stringify(res.scheduled.body)}`);
}

// --------------------------- entry ---------------------------
(async () => {
  const cmd = process.argv[2] || 'check';
  try {
    if (cmd === 'check') await check();
    else if (cmd === 'render') await render();
    else if (cmd === 'newsletter') await newsletter();
    else {
      console.log('Usage: node scripts/sendgrid.js <check|render|newsletter>');
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('ERROR:', err.message);
    process.exitCode = 1;
  }
})();
