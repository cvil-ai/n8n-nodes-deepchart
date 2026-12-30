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

## Compatibility

- Tested with **n8n `1.x`** (Node.js `>=20.15.0`) on n8n Cloud and self-hosted instances.
- On self-hosted n8n instances, set `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true` if you want to attach **DeepChart** as a tool to an **AI Agent** node.

## Operations

| Resource | Operation | Description |
|---|---|---|
| **Chart Image** | **Extract Data** | Digitize a `PNG`, `JPEG`, or `WebP` chart (from binary file or public URL) into calibrated JSON series, table rows, CSV, and Markdown. |
| **PDF Document** | **Extract Charts** | Detect and digitize every chart panel across selected PDF pages. Billed only per extracted chart (`$0` on chartless pages). |
| **Account** | **Get Quota** | Check remaining keyless or API-key quota via `GET /v1/usage`. |

### Output Modes for Real Workflows
- **Chart Summary / One Item per Chart:** full calibrated JSON, `records` array, `csv`, `markdown`, and axis calibration audit metadata.
- **Table Rows (`1 item per row`):** flattens extracted chart tables into individual n8n items so you can connect DeepChart straight to **Google Sheets**, **Airtable**, **Postgres**, **Excel**, or **Slack**.
- **Attach CSV Binary:** optionally attach a downloadable `.csv` binary file on each output item for **Google Drive**, **S3**, or **Email** nodes.

## Usage Examples

### Example 1: Download a Chart Image and Append Extracted Rows to Google Sheets

```text
HTTP Request (download chart image) → DeepChart (Chart Image > Extract Data) → Google Sheets (Append Row)
```

1. **HTTP Request** — fetch a chart image as binary data:
   - **Method:** `GET`
   - **URL:** `https://raw.githubusercontent.com/cvil-ai/chart-eval-harness/main/data/of190/images/style--econ-yields-03--r001--a.png`
   - **Options → Response → Response Format:** `File`
   - **Put Output in Field:** `data`
2. **DeepChart** — extract calibrated numeric values from the incoming binary image:
   - **Credential to connect with:** *(optional — leave blank for keyless 20/day, or select your `DeepChart API` credential)*
   - **Resource:** `Chart Image`
   - **Operation:** `Extract Data`
   - **Input Type:** `Binary File`
   - **Input Binary Field:** `data`
   - **Output Mode:** `Table Rows (1 Item per Row)` *(or `Chart Summary (1 Item)` for a single JSON payload with `series`, `csv`, and `markdown`)*
3. **Google Sheets** — append each extracted row to a spreadsheet:
   - **Operation:** `Append Row`
   - **Mapping Column Mode:** `Map Automatically` (maps `Maturity (years)`, `Early hump`, and `Later hump` directly from each item emitted by DeepChart).

#### Sample Output JSON (`Output Mode: Table Rows (1 Item per Row)`)

```json
[
  {
    "Maturity (years)": 0.1243,
    "Early hump": 2.2684,
    "Later hump": 2.0719,
    "_chart_id": "ext_3092b31cc50a45a0",
    "_chart_title": null
  },
  {
    "Maturity (years)": 3.14,
    "Early hump": 4.0635,
    "Later hump": 3.4411,
    "_chart_id": "ext_3092b31cc50a45a0",
    "_chart_title": null
  }
]
```

#### Sample Output JSON (`Output Mode: Chart Summary (1 Item)`)

```json
[
  {
    "id": "ext_3092b31cc50a45a0",
    "status": "ok",
    "chart_type": "2d_line_plot",
    "axes": {
      "x": {
        "label": "Maturity (years)",
        "scale": "linear",
        "calibrated": true,
        "range": [0, 30]
      },
      "y": {
        "label": "Continuously compounded yield (%)",
        "scale": "linear",
        "calibrated": true,
        "range": [2.0366, 4.0636]
      }
    },
    "records": [
      { "Maturity (years)": 0.1243, "Early hump": 2.2684, "Later hump": 2.0719 }
    ],
    "csv": "Maturity (years),Early hump,Later hump\n0.1243,2.2684,2.0719\n..."
  }
]
```

---

### Example 2: Extract Chart Panels from a Research PDF

```text
Manual Trigger → DeepChart (PDF Document > Extract Charts)
```

1. Add a **DeepChart** node and configure:
   - **Resource:** `PDF Document`
   - **Operation:** `Extract Charts`
   - **Input Type:** `Public URL` *(or `Binary File` when reading a PDF from Gmail, Google Drive, or S3)*
   - **PDF URL:** `https://arxiv.org/pdf/1512.03385`
   - **Output Mode:** `One Item per Chart`
   - **Options → Pages (PDF Only):** `1`
2. Execute the step. DeepChart detects every chart panel on page 1 and emits one item per panel:

```json
[
  {
    "page": 1,
    "chart_index": 0,
    "status": "ok",
    "chart_type": "line",
    "figure_title": "Figure 1. Training error (left) and test error (right) on CIFAR-10 with 20-layer and 56-layer \"plain\" networks.",
    "y_unit": "%",
    "axes": {
      "x": { "label": "iter. (1e4)", "scale": "linear", "calibrated": true },
      "y": { "label": "training error (%)", "scale": "linear", "calibrated": true }
    },
    "records": [
      { "iter. (1e4)": 0.2, "20-layer": 18.4, "56-layer": 21.1 }
    ],
    "extraction_id": "pdf_9a4c21e0f18b4c77"
  }
]
```

---

### Example 3: Use DeepChart as an AI Agent Tool

```text
When chat message received → AI Agent
                               ├── Chat Model (e.g. Anthropic / OpenAI)
                               └── Tool: DeepChart (Chart Image > Extract Data)
```

1. Add an **AI Agent** node (with a Chat Trigger and your preferred Chat Model).
2. Click the **Tool (+)** connector on the AI Agent and select **DeepChart Tool**.
3. Configure the **DeepChart Tool** parameters:
   - **Tool Description:** `Set Automatically`
   - **Resource:** `Chart Image`
   - **Operation:** `Extract Data`
   - **Input Type:** `Public URL`
   - **Image URL:** click the sparkle icon to set **`Defined automatically by the model`**
   - **Output Mode:** `Chart Summary (1 Item)`
4. Open the n8n chat panel and ask:
   > *"Extract the data from `https://raw.githubusercontent.com/cvil-ai/chart-eval-harness/main/data/of190/images/style--econ-yields-03--r001--a.png` using DeepChart and tell me the peak yield of the Early hump series."*
5. The AI Agent invokes DeepChart automatically and answers with the calibrated peak value (~4.06% at ~3.14 years).

## Credentials (Optional)

DeepChart works **without credentials** (keyless 20 charts/day per IP). To unlock **100 free charts/month** (valid email required, no credit card):

```bash
curl -sS -X POST https://api.cvil.ai/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"you@company.com","label":"n8n-workflow"}'
```

Paste the returned `dc_live_...` API key into the **DeepChart API** credential in n8n and click **Save** (n8n automatically tests the connection against `GET https://api.cvil.ai/v1/usage`).

## Resources

- [DeepChart Documentation & Live Demo](https://cvil.ai/deepchart)
- [API Authentication Guide (`auth.md`)](https://cvil.ai/auth.md)
- [Machine-Readable Docs (`llms.txt`)](https://cvil.ai/llms.txt)
- [Pricing & Quotas (`pricing.json`)](https://cvil.ai/pricing.json)
- [n8n Community Nodes Documentation](https://docs.n8n.io/integrations/community-nodes/)
