import express from 'express';
import { assertRequiredConfig, config } from './config.js';
import { getWorkflowStates, markIssueDone } from './linear.js';
import { notifyOpenClaw, verifyLinearSignature } from './openclaw.js';

assertRequiredConfig();

const app = express();

// Need raw body for signature verification
app.use('/webhook/linear', express.raw({ type: '*/*' }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'linear-openclaw-webhook' });
});

app.post('/webhook/linear', async (req, res) => {
  try {
    if (!config.linearWebhookSecret) {
      return res.status(400).json({
        ok: false,
        error: 'LINEAR_WEBHOOK_SECRET is not configured; webhook mode disabled'
      });
    }

    const signature = req.header('linear-signature') || '';
    const rawBody = req.body instanceof Buffer ? req.body : Buffer.from('');

    if (!verifyLinearSignature(rawBody, signature)) {
      return res.status(401).json({ ok: false, error: 'invalid signature' });
    }

    const event = JSON.parse(rawBody.toString('utf8'));
    const type = event?.type;
    const action = event?.action;
    const issue = event?.data;

    // We only care assigned issues
    if (type !== 'Issue' || action !== 'create' && action !== 'update') {
      return res.json({ ok: true, skipped: true, reason: 'unsupported event' });
    }

    // Linear sends assignee info in data.assignee, but update events may not always include a full diff
    if (!issue?.assignee?.id) {
      return res.json({ ok: true, skipped: true, reason: 'not assigned' });
    }

    await notifyOpenClaw(issue, 'assigned');

    return res.json({ ok: true });
  } catch (err) {
    console.error('linear webhook error:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

/**
 * Callback endpoint for OpenClaw after task completion.
 * Body:
 * {
 *   "issueId": "...",
 *   "teamId": "..." // optional if doneStateId provided
 *   "doneStateId": "..." // optional, if omitted auto-resolve by LINEAR_DONE_STATE_NAME
 * }
 */
app.post('/callback/openclaw/done', async (req, res) => {
  try {
    const { issueId, teamId, doneStateId } = req.body || {};
    if (!issueId) {
      return res.status(400).json({ ok: false, error: 'issueId is required' });
    }

    let targetStateId = doneStateId;

    if (!targetStateId) {
      if (!teamId) {
        return res
          .status(400)
          .json({ ok: false, error: 'teamId is required when doneStateId is missing' });
      }
      const states = await getWorkflowStates(config.linearApiKey, teamId);
      const done = states.find(
        (s) => s.name.toLowerCase() === config.linearDoneStateName.toLowerCase()
      );
      if (!done) {
        return res.status(400).json({
          ok: false,
          error: `Cannot find state '${config.linearDoneStateName}' for team ${teamId}`
        });
      }
      targetStateId = done.id;
    }

    const success = await markIssueDone(config.linearApiKey, issueId, targetStateId);
    return res.json({ ok: success, issueId, stateId: targetStateId });
  } catch (err) {
    console.error('openclaw callback error:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.listen(config.port, () => {
  console.log(`linear-openclaw-webhook listening on :${config.port}`);
});
