import assert from 'node:assert/strict';
import test from 'node:test';

import { DeepChart } from '../dist/nodes/DeepChart/DeepChart.node.js';
import { DeepChartApi } from '../dist/credentials/DeepChartApi.credentials.js';
import { buildMultipartFormData, tableToRecords } from '../dist/nodes/DeepChart/multipart.js';

const SAMPLE_IMAGE_RESPONSE = {
	id: 'dc_img_n8n',
	status: 'ok',
	title: 'Quarterly Revenue',
	table: {
		columns: ['x', 'ARR'],
		rows: [
			[1, 12.5],
			[2, 18.0],
		],
	},
	csv: 'x,ARR\n1,12.5\n2,18.0\n',
	markdown: '| x | ARR |\n| --- | --- |\n| 1 | 12.5 |\n| 2 | 18.0 |',
	meta: { billed_images: 0, tier: 'keyless' },
};

const SAMPLE_PDF_RESPONSE = {
	id: 'dc_pdf_n8n',
	status: 'ok',
	charts: [
		{
			page: 1,
			chart_index: 0,
			status: 'ok',
			figure_title: 'News Sources',
			panel_title: 'Germany',
			table: {
				columns: ['Year', 'Online'],
				rows: [
					[2020, 68],
					[2022, 71],
				],
			},
			csv: 'Year,Online\n2020,68\n2022,71\n',
			markdown: '| Year | Online |\n| --- | --- |\n| 2020 | 68 |\n| 2022 | 71 |',
		},
		{
			page: 2,
			chart_index: 0,
			status: 'ok',
			figure_title: 'News Sources',
			panel_title: 'Argentina',
			table: {
				columns: ['Year', 'Online'],
				rows: [[2022, 85]],
			},
			csv: 'Year,Online\n2022,85\n',
			markdown: '| Year | Online |\n| --- | --- |\n| 2022 | 85 |',
		},
	],
	markdown: '## Page 1\n...',
	meta: { charts_extracted: 2, billed_images: 0 },
};

const SAMPLE_USAGE_RESPONSE = {
	auth_mode: 'keyless',
	tier: 'keyless',
	used: 2,
	limit: 20,
	remaining: 18,
	period: 'day',
};

function makeContext({ params, credentials = null, binaryBuffers = {}, requests = [] }) {
	const items = [{ json: { ok: true } }];
	const dispatch = async (opts, authType = null) => {
		requests.push({ ...opts, _authType: authType });
		if (opts.url.endsWith('/v1/extract')) return SAMPLE_IMAGE_RESPONSE;
		if (opts.url.endsWith('/v1/extract/pdf')) return SAMPLE_PDF_RESPONSE;
		if (opts.url.endsWith('/v1/usage')) return SAMPLE_USAGE_RESPONSE;
		throw new Error(`Unexpected URL: ${opts.url}`);
	};
	return {
		getInputData: () => items,
		getNode: () => ({ name: 'DeepChart', type: 'n8n-nodes-deepchart.deepChart', typeVersion: 1 }),
		continueOnFail: () => false,
		getCredentials: async () => {
			if (!credentials) throw new Error('No credentials configured');
			return credentials;
		},
		getNodeParameter: (name, _itemIndex, fallback) => {
			if (name in params) return params[name];
			return fallback;
		},
		helpers: {
			assertBinaryData: (_itemIndex, prop) => {
				const entry = binaryBuffers[prop];
				if (!entry) throw new Error(`Missing binary ${prop}`);
				return { fileName: entry.fileName, mimeType: entry.mimeType };
			},
			getBinaryDataBuffer: async (_itemIndex, prop) => binaryBuffers[prop].buffer,
			prepareBinaryData: async (buffer, fileName, mimeType) => ({
				data: buffer.toString('base64'),
				fileName,
				mimeType,
			}),
			httpRequest: async (opts) => dispatch(opts, null),
			httpRequestWithAuthentication: async function (credName, opts) {
				return dispatch(opts, credName);
			},
		},
	};
}

test('node description exposes usableAsTool, themed icons, and optional credentials', () => {
	const node = new DeepChart();
	assert.equal(node.description.usableAsTool, true);
	assert.equal(node.description.credentials[0].name, 'deepChartApi');
	assert.equal(node.description.credentials[0].required, false);
	assert.equal(typeof node.description.icon, 'object');

	const creds = new DeepChartApi();
	assert.equal(creds.name, 'deepChartApi');
	assert.equal(creds.test.request.url, '/v1/usage');
});

test('chart extract binary keyless with CSV binary attachment', async () => {
	const requests = [];
	const node = new DeepChart();
	const ctx = makeContext({
		params: {
			resource: 'chart',
			operation: 'extract',
			inputType: 'binary',
			binaryPropertyName: 'data',
			outputMode: 'summary',
			options: { includeAudit: true, attachCsvBinary: true, csvBinaryPropertyName: 'csvFile' },
		},
		binaryBuffers: {
			data: {
				fileName: 'plot.png',
				mimeType: 'image/png',
				buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
			},
		},
		requests,
	});

	const [out] = await node.execute.call(ctx);
	assert.equal(out.length, 1);
	assert.equal(out[0].json.id, 'dc_img_n8n');
	assert.deepEqual(out[0].json.records, [
		{ x: 1, ARR: 12.5 },
		{ x: 2, ARR: 18.0 },
	]);
	assert.equal(out[0].binary.csvFile.fileName, 'dc_img_n8n.csv');
	assert.equal(Buffer.from(out[0].binary.csvFile.data, 'base64').toString('utf8'), SAMPLE_IMAGE_RESPONSE.csv);

	assert.equal(requests.length, 1);
	assert.equal(requests[0]._authType, null);
	assert.equal(requests[0].url, 'https://api.cvil.ai/v1/extract');
	assert.match(requests[0].headers['Content-Type'], /^multipart\/form-data; boundary=/);
	assert.match(requests[0].body.toString('utf8'), /filename="plot\.png"/);
});

test('chart extract URL in rows output mode uses httpRequestWithAuthentication when credentials set', async () => {
	const requests = [];
	const node = new DeepChart();
	const ctx = makeContext({
		params: {
			resource: 'chart',
			operation: 'extract',
			inputType: 'url',
			imageUrl: 'https://example.com/chart.png',
			outputMode: 'rows',
			options: { includeAudit: false },
		},
		credentials: { apiKey: 'dc_live_abc', baseUrl: 'https://api.cvil.ai/' },
		requests,
	});

	const [out] = await node.execute.call(ctx);
	assert.equal(out.length, 2);
	assert.deepEqual(out[0].json, { x: 1, ARR: 12.5, _chart_id: 'dc_img_n8n', _chart_title: 'Quarterly Revenue' });
	assert.equal(requests[0]._authType, 'deepChartApi');
	assert.equal(requests[0].body.image_url, 'https://example.com/chart.png');
});

test('pdf extract perChart and rows output modes', async () => {
	const requests = [];
	const node = new DeepChart();
	const ctxPerChart = makeContext({
		params: {
			resource: 'pdf',
			operation: 'extract',
			inputType: 'binary',
			binaryPropertyName: 'pdf',
			pdfOutputMode: 'perChart',
			options: { pages: '1-2', includeAudit: true, includeHtml: true, attachCsvBinary: true },
		},
		binaryBuffers: {
			pdf: {
				fileName: 'report.pdf',
				mimeType: 'application/pdf',
				buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
			},
		},
		requests,
	});

	const [panels] = await node.execute.call(ctxPerChart);
	assert.equal(panels.length, 2);
	assert.equal(panels[0].json.panel_title, 'Germany');
	assert.equal(panels[0].binary.csv.fileName, 'dc_pdf_n8n_p1_c1.csv');
	assert.equal(panels[1].json.panel_title, 'Argentina');
	assert.match(requests[0].body.toString('utf8'), /name="pages"\r\n\r\n1-2/);

	const ctxRows = makeContext({
		params: {
			resource: 'pdf',
			operation: 'extract',
			inputType: 'url',
			pdfUrl: 'https://example.com/report.pdf',
			pdfOutputMode: 'rows',
			options: { pages: '1-2' },
		},
		requests,
	});
	const [rows] = await node.execute.call(ctxRows);
	assert.equal(rows.length, 3);
	assert.equal(rows[2].json._panel_title, 'Argentina');
	assert.equal(rows[2].json.Online, 85);
});

test('account getQuota calls /v1/usage', async () => {
	const requests = [];
	const node = new DeepChart();
	const ctx = makeContext({
		params: { resource: 'account', operation: 'getQuota' },
		requests,
	});
	const [out] = await node.execute.call(ctx);
	assert.equal(out.length, 1);
	assert.equal(out[0].json.remaining, 18);
	assert.equal(requests[0].url, 'https://api.cvil.ai/v1/usage');
});

test('tableToRecords skips prototype-pollution keys and multipart boundary uses CSPRNG hex', () => {
	const recs = tableToRecords({
		columns: ['Year', '__proto__', 'constructor', 'prototype', 'ARR'],
		rows: [[2025, { polluted: true }, 'bad', 'bad', 99]],
	});
	assert.deepEqual(recs, [{ Year: 2025, ARR: 99 }]);
	assert.equal(({}).polluted, undefined);
	assert.equal(Object.prototype.hasOwnProperty.call(recs[0], '__proto__'), false);

	const payload = buildMultipartFormData(
		{ formats: 'json' },
		{ fieldName: 'file', fileName: 'chart.png', contentType: 'image/png', data: Buffer.from([0x89, 0x50]) },
	);
	assert.match(payload.contentType, /^multipart\/form-data; boundary=----DeepChartN8nBoundary[0-9a-f]{24}$/);
});
