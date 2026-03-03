import crypto from 'crypto';
import { config } from './config.js';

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

export async function notifyOpenClaw(issue, action = 'assigned') {
  const title = `[Linear] ${issue.identifier} ${action}`;
  const text = [
    `Issue: ${issue.title}`,
    `Identifier: ${issue.identifier}`,
    `URL: ${issue.url}`,
    `Priority: ${issue.priorityLabel || issue.priority || 'N/A'}`,
    `Team: ${issue.team?.name || 'N/A'}`,
    `Assignee: ${issue.assignee?.name || 'N/A'}`
  ].join('\n');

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
    throw new Error(`OpenClaw notify failed: ${resp.status} ${body}`);
  }

  return true;
}
