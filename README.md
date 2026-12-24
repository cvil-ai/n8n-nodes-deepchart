# `n8n-nodes-deepchart`

Official **n8n Community Node** (and **AI Agent Tool**) for **DeepChart by CVIL** (`cvil.ai`) — extract calibrated numeric `(x, y)` series, CSV, and Markdown tables from chart images (`PNG`, `JPEG`, `WebP`) and multi-panel PDF reports directly inside n8n workflows.

- **Keyless out of the box:** leave credentials empty to extract up to **20 charts/day per IP** immediately
- **Free developer tier:** **100 charts/month** (valid email required, no credit card) via `POST https://api.cvil.ai/v1/auth/register` ([`auth.md`](https://cvil.ai/auth.md))
- **Pay-As-You-Go:** **`$0.003` per extracted chart** (`$0` on failed extractions, non-chart images, or text-only PDF pages)
- **AI Agent ready (`usableAsTool: true`):** attach DeepChart directly as a tool to any n8n AI Agent node
- **Zero runtime dependencies:** built for n8n Cloud verification compliance

## Installation

### Community Nodes (n8n UI)
1. Go to **Settings → Community Nodes** in your n8n instance.
2. Select **Install a community node** and enter:
   ```text
   n8n-nodes-deepchart
   ```

### Manual / Self-Hosted
```bash
npm install n8n-nodes-deepchart
```

## Operations

| Resource | Operation | Description |
|---|---|---|
| **Chart Image** | **Extract Data** | Digitize a `PNG`, `JPEG`, or `WebP` chart (from binary file or public URL) into calibrated JSON series, table rows, CSV, and Markdown. |
| **PDF Document** | **Extract Charts** | Detect and digitize every chart panel across selected PDF pages (ParseBench-2 #2 pipeline). Billed only per extracted chart (`$0` on chartless pages). |
| **Account** | **Get Quota** | Check remaining keyless or API-key quota via `GET /v1/usage`. |

### Output Modes for Real Workflows
- **Chart Summary / One Item per Chart:** full calibrated JSON, `records` array, `csv`, `markdown`, and axis calibration audit metadata.
- **Table Rows (`1 item per row`):** flattens extracted chart tables into individual n8n items so you can connect DeepChart straight to **Google Sheets**, **Airtable**, **Postgres**, **Excel**, or **Slack**.
- **Attach CSV Binary:** optionally attach a downloadable `.csv` binary file on each output item for **Google Drive**, **S3**, or **Email** nodes.

## Credentials (Optional)

DeepChart works **without credentials** (keyless 20 charts/day per IP). To unlock **100 free charts/month** (valid email required, no credit card):

```bash
curl -sS -X POST https://api.cvil.ai/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"you@company.com","label":"n8n-workflow"}'
```

Paste the returned `dc_live_...` API key into the **DeepChart API** credential in n8n and click **Test**.

Links: [cvil.ai/deepchart](https://cvil.ai/deepchart) · [auth.md](https://cvil.ai/auth.md) · [llms.txt](https://cvil.ai/llms.txt) · [pricing.json](https://cvil.ai/pricing.json)
