# linear-openclaw-webhook

Linear ↔ OpenClaw bridge supporting **both**:

1. **Webhook mode** (real-time, needs public HTTPS endpoint)
2. **API poll mode** (no public endpoint required)

Also includes callback endpoint for marking issue as Done after OpenClaw finishes work.

## Quick Start

```bash
npm i
cp .env.example .env
```

Fill `.env`:

- `LINEAR_API_KEY` (required)
- `LINEAR_WEBHOOK_SECRET` (required only for webhook mode)
- OpenClaw notify target (choose one):
  - local CLI mode (recommended, same machine): `OPENCLAW_CLI_PATH=openclaw`
  - remote webhook mode (optional): `OPENCLAW_NOTIFY_WEBHOOK_URL=...`

## Mode A: Webhook mode (keep enabled)

Run server:

```bash
npm start
```

Endpoints:

- `GET /health`
- `POST /webhook/linear` (verify `linear-signature`)
- `POST /callback/openclaw/done`

Linear webhook URL:

`https://<your-domain>/webhook/linear`

## Mode B: API Poll mode (no public domain required)

Run poller:

```bash
npm run poll
```

Poller behavior:

- Every `POLL_INTERVAL_SECONDS` (default 180s)
- Calls Linear API for `viewer.assignedIssues`
- Filters out completed/canceled
- Sends newly seen issues to OpenClaw notify webhook
- Persists seen IDs in `POLL_STATE_FILE`

## Mark issue done callback

`POST /callback/openclaw/done`

Body:

```json
{
  "issueId": "<linear_issue_id>",
  "teamId": "<linear_team_id>",
  "doneStateId": "<optional_state_id>"
}
```

Notes:
- If `doneStateId` is provided, it is used directly.
- If not provided, service resolves state by `LINEAR_DONE_STATE_NAME` under `teamId`.

## Suggested deployment

- Keep **server** running (for callback + optional webhook)
- Keep **poller** running (for API-only assigned task ingestion)

If you use PM2/systemd, run two processes:
- `npm start`
- `npm run poll`
