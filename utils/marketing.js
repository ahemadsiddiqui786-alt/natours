/* eslint-disable */
const sgClient = require('@sendgrid/client');
const pug = require('pug');
const { convert } = require('html-to-text');

function client() {
  const key = process.env.SENDGRID_API_KEY;
  if (!key || key.includes('REPLACE')) {
    throw new Error(
      'SENDGRID_API_KEY is not configured. Create a key in the SendGrid dashboard and add it to config.env.'
    );
  }
  sgClient.setApiKey(key);
  return sgClient;
}

async function call(config) {
  const [response, body] = await client().request(config);
  return { statusCode: response.statusCode, body };
}

// ---------- Read-only helpers (used by the validation script) ----------
const getDomainAuthentication = () =>
  call({ method: 'GET', url: '/v3/whitelabel/domains' });
const getVerifiedSenders = () =>
  call({ method: 'GET', url: '/v3/verified_senders' });
const getUnsubscribeGroups = () =>
  call({ method: 'GET', url: '/v3/asm/groups' });
const getMarketingLists = () =>
  call({ method: 'GET', url: '/v3/marketing/lists' });
const getDynamicTemplates = () =>
  call({ method: 'GET', url: '/v3/templates', qs: { generations: 'dynamic' } });
const getTrackingSettings = () =>
  call({ method: 'GET', url: '/v3/tracking_settings' });

// ---------- Contact list management & segmentation ----------
// contacts: [{ email, first_name, last_name, ... }]
async function upsertContacts(contacts, listIds = []) {
  if (!Array.isArray(contacts) || contacts.length === 0) {
    throw new Error('upsertContacts: at least one contact is required.');
  }
  return call({
    method: 'PUT',
    url: '/v3/marketing/contacts',
    body: { list_ids: listIds, contacts }
  });
}

async function addContactsToList(listId, contacts) {
  if (!listId) throw new Error('addContactsToList: listId is required.');
  return upsertContacts(contacts, [listId]);
}

// ---------- Marketing newsletter (Marketing Campaigns "Single Send") ----------
async function createSingleSend({ name, subject, html, text, listId }) {
  const senderId = Number(process.env.SENDGRID_SENDER_ID) || undefined;
  const suppressionGroupId =
    Number(process.env.SENDGRID_UNSUBSCRIBE_GROUP_ID) || undefined;

  return call({
    method: 'POST',
    url: '/v3/marketing/singlesends',
    body: {
      name,
      send_to: { list_ids: [listId] },
      email_config: {
        subject,
        html_content: html,
        plain_content: text,
        sender_id: senderId,
        // Links the message to an unsubscribe group so SendGrid injects a
        // compliant, per-recipient unsubscribe link automatically.
        suppression_group_id: suppressionGroupId
      }
    }
  });
}

async function scheduleSingleSend(id, sendAt = 'now') {
  return call({
    method: 'POST',
    url: `/v3/marketing/singlesends/${id}/schedule`,
    body: { send_at: sendAt }
  });
}

function renderNewsletter(locals = {}) {
  const merged = {
    firstName: 'there',
    url: 'https://www.natours.dev',
    intro: "Here's what's new at Natours this month.",
    unsubscribeUrl: null,
    ...locals
  };
  const html = pug.renderFile(
    `${__dirname}/../views/email/newsletter.pug`,
    merged
  );
  return { html, text: convert(html) };
}

async function sendNewsletter({ name, subject, locals = {} }) {
  const listId = process.env.SENDGRID_MARKETING_LIST_ID;
  if (!listId || listId.includes('REPLACE')) {
    throw new Error(
      'SENDGRID_MARKETING_LIST_ID is not configured. Create a list in the dashboard first.'
    );
  }

  const { html, text } = renderNewsletter({ ...locals, subject });
  const created = await createSingleSend({ name, subject, html, text, listId });

  const id = created.body && created.body.id;
  if (!id) throw new Error('SendGrid did not return a Single Send id.');

  const scheduled = await scheduleSingleSend(id);
  return { id, created, scheduled };
}

module.exports = {
  getDomainAuthentication,
  getVerifiedSenders,
  getUnsubscribeGroups,
  getMarketingLists,
  getDynamicTemplates,
  getTrackingSettings,
  upsertContacts,
  addContactsToList,
  createSingleSend,
  scheduleSingleSend,
  renderNewsletter,
  sendNewsletter
};
