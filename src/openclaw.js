import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { config } from './config.js';

const execFileAsync = promisify(execFile);

export function verifyLinearSignature(rawBody, signature) {
  const hmac = crypto
    .createHmac('sha256', config.linearWebhookSecret)
    .update(rawBody)
    .digest('hex');

  const a = Buffer.from(hmac, 'utf8');
  const b = Buffer.from(signature || '', 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function buildMessage(issue, action = 'assigned') {
  const title = `[Linear] ${issue.identifier} ${action}`;
  const text = [
    `Issue: ${issue.title}`,
    `Identifier: ${issue.identifier}`,
    `URL: ${issue.url}`,
    `Priority: ${issue.priorityLabel || issue.priority || 'N/A'}`,
    `Team: ${issue.team?.name || 'N/A'}`,
    `Assignee: ${issue.assignee?.name || 'N/A'}`
  ].join('\n');
  return { title, text };
}

async function notifyByWebhook(issue, action) {
  const { title, text } = buildMessage(issue, action);

  const resp = await fetch(config.notifyWebhookUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(config.notifyBearerToken
        ? { authorization: `Bearer ${config.notifyBearerToken}` }
        : {})
    },
    body: JSON.stringify({
      source: 'linear-openclaw-webhook',
      event: action,
      title,
      text,
      issue
    })
  });

  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`OpenClaw webhook notify failed: ${resp.status} ${body}`);
  }
}

async function notifyByLocalCli(issue, action) {
  const { title, text } = buildMessage(issue, action);
  const payload = `${title}\n${text}`;

  const { stderr } = await execFileAsync(config.openclawCliPath, [
    'system',
    'event',
    '--text',
    payload,
    '--mode',
    'now'
  ]);

  if (stderr && stderr.trim()) {
    console.warn('[openclaw-cli] stderr:', stderr.trim());
  }
}

export async function notifyOpenClaw(issue, action = 'assigned') {
  // Prefer explicit webhook if configured. Otherwise use local OpenClaw CLI.
  if (config.notifyWebhookUrl) {
    await notifyByWebhook(issue, action);
    return { method: 'webhook' };
  }

  await notifyByLocalCli(issue, action);
  return { method: 'local-cli' };
}
