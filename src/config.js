import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 8787),
  linearWebhookSecret: process.env.LINEAR_WEBHOOK_SECRET || '',
  linearApiKey: process.env.LINEAR_API_KEY || '',
  linearDoneStateName: process.env.LINEAR_DONE_STATE_NAME || 'Done',
  notifyWebhookUrl: process.env.OPENCLAW_NOTIFY_WEBHOOK_URL || '',
  notifyBearerToken: process.env.OPENCLAW_NOTIFY_BEARER_TOKEN || '',
  pollIntervalSeconds: Number(process.env.POLL_INTERVAL_SECONDS || 180),
  pollStateFile: process.env.POLL_STATE_FILE || '.data/linear-poll-state.json'
};

export function assertRequiredConfig({ requireWebhookSecret = false } = {}) {
  const missing = [];
  if (requireWebhookSecret && !config.linearWebhookSecret) {
    missing.push('LINEAR_WEBHOOK_SECRET');
  }
  if (!config.linearApiKey) missing.push('LINEAR_API_KEY');
  if (!config.notifyWebhookUrl) missing.push('OPENCLAW_NOTIFY_WEBHOOK_URL');

  if (missing.length > 0) {
    throw new Error(`Missing required env vars: ${missing.join(', ')}`);
  }
}
