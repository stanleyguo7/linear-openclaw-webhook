import fs from 'fs/promises';
import path from 'path';
import { assertRequiredConfig, config } from './config.js';
import { listAssignedOpenIssues } from './linear.js';
import { notifyOpenClaw } from './openclaw.js';

assertRequiredConfig();

async function loadState() {
  try {
    const raw = await fs.readFile(config.pollStateFile, 'utf8');
    const json = JSON.parse(raw);
    return {
      seenIssueIds: new Set(json.seenIssueIds || []),
      lastPollAt: json.lastPollAt || null
    };
  } catch {
    return { seenIssueIds: new Set(), lastPollAt: null };
  }
}

async function saveState(state) {
  const dir = path.dirname(config.pollStateFile);
  await fs.mkdir(dir, { recursive: true });
  const payload = {
    seenIssueIds: Array.from(state.seenIssueIds),
    lastPollAt: new Date().toISOString()
  };
  await fs.writeFile(config.pollStateFile, JSON.stringify(payload, null, 2), 'utf8');
}

async function runOnce(state) {
  const issues = await listAssignedOpenIssues(config.linearApiKey, 100);
  let notified = 0;

  for (const issue of issues) {
    if (state.seenIssueIds.has(issue.id)) continue;
    await notifyOpenClaw(issue, 'assigned');
    state.seenIssueIds.add(issue.id);
    notified += 1;
  }

  // Keep state bounded: only preserve currently open assigned issues plus already-seen ones up to 1000
  if (state.seenIssueIds.size > 1000) {
    const currentIds = new Set(issues.map((x) => x.id));
    state.seenIssueIds = new Set([...state.seenIssueIds].filter((id) => currentIds.has(id)).slice(-1000));
  }

  await saveState(state);
  console.log(
    `[poll] ${new Date().toISOString()} fetched=${issues.length} newly_notified=${notified}`
  );
}

async function main() {
  const state = await loadState();
  await runOnce(state);

  setInterval(async () => {
    try {
      await runOnce(state);
    } catch (err) {
      console.error('[poll] error:', err.message);
    }
  }, config.pollIntervalSeconds * 1000);

  console.log(`[poll] started, interval=${config.pollIntervalSeconds}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
