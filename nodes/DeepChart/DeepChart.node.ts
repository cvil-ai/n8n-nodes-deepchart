import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	buildCombinedPdfCsv,
	buildMultipartFormData,
	type DeepChartTableData,
	tableToRecords,
} from './multipart';
import {
	executeAuthenticatedRequest,
	executeKeylessRequest,
	resolveRequestTarget,
} from './transport';

interface ExtractImageResponse extends IDataObject {
	id?: string;
	status?: string;
	title?: string | null;
	table?: DeepChartTableData;
	csv?: string | null;
	markdown?: string | null;
}

interface PdfChartPanel extends IDataObject {
	page?: number;
	chart_index?: number;
	status?: string;
	figure_title?: string | null;
	panel_title?: string | null;
	table?: DeepChartTableData;
	csv?: string | null;
	markdown?: string | null;
}

interface ExtractPdfResponse extends IDataObject {
	id?: string;
	status?: string;
	charts?: PdfChartPanel[];
	markdown?: string | null;
	meta?: IDataObject;
}

export class DeepChart implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'DeepChart',
		name: 'deepChart',
		icon: {
			light: 'file:deepchart.svg',
			dark: 'file:deepchart.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
		description:
			'Extract calibrated numeric (x, y) series, CSV, and Markdown tables from chart images and PDFs using DeepChart by CVIL ($0.003/chart, keyless 20/day)',
		defaults: {
			name: 'DeepChart',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'deepChartApi',
				required: false,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Chart Image',
						value: 'chart',
					},
					{
						name: 'PDF Document',
						value: 'pdf',
					},
					{
						name: 'Account',
						value: 'account',
					},
				],
				default: 'chart',
			},
			// Operations: Chart Image
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['chart'],
					},
				},
				options: [
					{
						name: 'Extract Data',
						value: 'extract',
						description: 'Extract calibrated numeric series, table, CSV, and Markdown from a chart image',
						action: 'Extract data from a chart image',
					},
				],
				default: 'extract',
			},
			// Operations: PDF Document
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['pdf'],
					},
				},
				options: [
					{
						name: 'Extract Charts',
						value: 'extract',
						description: 'Detect and extract all chart panels across selected PDF pages',
						action: 'Extract charts from a PDF document',
					},
				],
				default: 'extract',
			},
			// Operations: Account
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['account'],
					},
				},
				options: [
					{
						name: 'Get Quota',
						value: 'getQuota',
						description: 'Inspect remaining keyless or API-key extraction quota',
						action: 'Get remaining quota',
					},
				],
				default: 'getQuota',
			},
			// Input type (Chart & PDF)
			{
				displayName: 'Input Type',
				name: 'inputType',
				type: 'options',
				required: true,
				displayOptions: {
					show: {
						resource: ['chart', 'pdf'],
					},
				},
				options: [
					{
						name: 'Binary File',
						value: 'binary',
						description: 'Use a binary file attached to the incoming item',
					},
					{
						name: 'Public URL',
						value: 'url',
						description: 'Fetch the chart image or PDF from a public HTTP(S) URL',
					},
				],
				default: 'binary',
			},
			{
				displayName: 'Input Binary Field',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				displayOptions: {
					show: {
						resource: ['chart', 'pdf'],
						inputType: ['binary'],
					},
				},
				description: 'Name of the binary property containing the chart image or PDF file',
			},
			{
				displayName: 'Image URL',
				name: 'imageUrl',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'https://example.com/chart.png',
				displayOptions: {
					show: {
						resource: ['chart'],
						inputType: ['url'],
					},
				},
				description: 'Public HTTP(S) URL of the PNG, JPEG, or WebP chart image',
			},
			{
				displayName: 'PDF URL',
				name: 'pdfUrl',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'https://example.com/report.pdf',
				displayOptions: {
					show: {
						resource: ['pdf'],
						inputType: ['url'],
					},
				},
				description: 'Public HTTP(S) URL of the PDF document',
			},
			{
				displayName: 'Output Mode',
				name: 'outputMode',
				type: 'options',
				required: true,
				displayOptions: {
					show: {
						resource: ['chart'],
					},
				},
				options: [
					{
						name: 'Chart Summary (1 Item)',
						value: 'summary',
						description: 'Return one item containing full JSON, parsed records, CSV, and Markdown',
					},
					{
						name: 'Table Rows (1 Item per Row)',
						value: 'rows',
						description: 'Emit one n8n item per extracted table row (ideal for Sheets, Airtable, Postgres)',
					},
				],
				default: 'summary',
			},
			{
				displayName: 'Output Mode',
				name: 'pdfOutputMode',
				type: 'options',
				required: true,
				displayOptions: {
					show: {
						resource: ['pdf'],
					},
				},
				options: [
					{
						name: 'One Item per Chart',
						value: 'perChart',
						description: 'Emit one n8n item for each detected chart panel',
					},
					{
						name: 'Combined Document (1 Item)',
						value: 'combined',
						description: 'Return the complete PDF extraction response as a single item',
					},
					{
						name: 'Table Rows (1 Item per Row)',
						value: 'rows',
						description: 'Flatten every extracted chart into one item per table row with page and title metadata',
					},
				],
				default: 'perChart',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['chart', 'pdf'],
					},
				},
				options: [
					{
						displayName: 'Attach CSV Binary',
						name: 'attachCsvBinary',
						type: 'boolean',
						default: false,
						description: 'Whether to attach the extracted CSV as a downloadable binary file on output items',
					},
					{
						displayName: 'CSV Binary Property Name',
						name: 'csvBinaryPropertyName',
						type: 'string',
						default: 'csv',
						description: 'Binary property name to use when Attach CSV Binary is enabled',
					},
					{
						displayName: 'Include Audit Metadata',
						name: 'includeAudit',
						type: 'boolean',
						default: true,
						description:
							'Whether to include axis calibration and native pixel-stroke provenance metadata',
					},
					{
						displayName: 'Include HTML Tables (PDF Only)',
						name: 'includeHtml',
						type: 'boolean',
						default: false,
						description: 'Whether to include ParseBench-2 HTML table markup for PDF chart panels',
					},
					{
						displayName: 'Pages (PDF Only)',
						name: 'pages',
						type: 'string',
						default: '',
						placeholder: '1-3',
						description:
							'Optional 1-indexed page selector (e.g. "1-3" or "2,5,8"). Leave blank to process default pages.',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const target = await resolveRequestTarget(this);

		const sendRequest = async (options: IHttpRequestOptions): Promise<unknown> => {
			if (target.hasCredentials) {
				return executeAuthenticatedRequest(this, options);
			}
			return executeKeylessRequest(this, options);
		};

		for (let i = 0; i < items.length; i++) {
			const resource = this.getNodeParameter('resource', i) as string;
			const operation = this.getNodeParameter('operation', i) as string;

			if (resource !== 'account' && resource !== 'chart' && resource !== 'pdf') {
				throw new NodeOperationError(
					this.getNode(),
					`Unsupported resource/operation: ${resource}/${operation}`,
					{ itemIndex: i },
				);
			}

			try {
				if (resource === 'account' && operation === 'getQuota') {
					const requestOptions: IHttpRequestOptions = {
						method: 'GET',
						url: `${target.baseUrl}/v1/usage`,
						headers: { Accept: 'application/json' },
						json: true,
					};
					const usage = (await sendRequest(requestOptions)) as IDataObject;
					returnData.push({
						json: usage,
						pairedItem: { item: i },
					});
					continue;
				}

				const inputType = this.getNodeParameter('inputType', i) as string;
				const options = this.getNodeParameter('options', i, {}) as IDataObject;
				const includeAudit = options.includeAudit !== false;
				const includeHtml = options.includeHtml === true;
				const attachCsvBinary = options.attachCsvBinary === true;
				const csvBinaryPropertyName =
					(options.csvBinaryPropertyName as string | undefined)?.trim() || 'csv';
				const pages = (options.pages as string | undefined)?.trim() || '';

				if (resource === 'chart' && operation === 'extract') {
					const outputMode = this.getNodeParameter('outputMode', i) as string;
					let response: ExtractImageResponse;

					if (inputType === 'url') {
						const imageUrl = (this.getNodeParameter('imageUrl', i) as string).trim();
						if (!imageUrl) {
							throw new NodeOperationError(this.getNode(), 'Image URL must not be empty', {
								itemIndex: i,
							});
						}
						const requestOptions: IHttpRequestOptions = {
							method: 'POST',
							url: `${target.baseUrl}/v1/extract`,
							headers: {
								Accept: 'application/json',
								'Content-Type': 'application/json',
							},
							body: {
								image_url: imageUrl,
								formats: ['json', 'table', 'csv', 'markdown'],
								include_audit: includeAudit,
							},
							json: true,
						};
						response = (await sendRequest(requestOptions)) as ExtractImageResponse;
					} else {
						const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;
						const binaryData = this.helpers.assertBinaryData(i, binaryPropertyName);
						const dataBuffer = await this.helpers.getBinaryDataBuffer(i, binaryPropertyName);
						const multipart = buildMultipartFormData(
							{
								formats: 'json,table,csv,markdown',
								include_audit: includeAudit ? 'true' : 'false',
							},
							{
								fieldName: 'file',
								fileName: binaryData.fileName || 'chart.png',
								contentType: binaryData.mimeType || 'image/png',
								data: dataBuffer,
							},
						);
						const requestOptions: IHttpRequestOptions = {
							method: 'POST',
							url: `${target.baseUrl}/v1/extract`,
							headers: {
								Accept: 'application/json',
								'Content-Type': multipart.contentType,
								'Content-Length': String(multipart.body.length),
							},
							body: multipart.body,
							json: true,
						};
						response = (await sendRequest(requestOptions)) as ExtractImageResponse;
					}

					const records = tableToRecords(response.table);

					if (outputMode === 'rows') {
						for (const row of records) {
							returnData.push({
								json: {
									...row,
									_chart_id: response.id ?? null,
									_chart_title: response.title ?? null,
								},
								pairedItem: { item: i },
							});
						}
						if (records.length === 0) {
							returnData.push({
								json: { ...response, records },
								pairedItem: { item: i },
							});
						}
					} else {
						const outItem: INodeExecutionData = {
							json: { ...response, records },
							pairedItem: { item: i },
						};
						if (attachCsvBinary && response.csv) {
							const fileName = `${response.id || 'deepchart'}.csv`;
							outItem.binary = {
								[csvBinaryPropertyName]: await this.helpers.prepareBinaryData(
									Buffer.from(response.csv, 'utf8'),
									fileName,
									'text/csv',
								),
							};
						}
						returnData.push(outItem);
					}
					continue;
				}

				if (resource === 'pdf' && operation === 'extract') {
					const pdfOutputMode = this.getNodeParameter('pdfOutputMode', i) as string;
					let response: ExtractPdfResponse;

					if (inputType === 'url') {
						const pdfUrl = (this.getNodeParameter('pdfUrl', i) as string).trim();
						if (!pdfUrl) {
							throw new NodeOperationError(this.getNode(), 'PDF URL must not be empty', {
								itemIndex: i,
							});
						}
						const body: IDataObject = {
							pdf_url: pdfUrl,
							formats: ['json', 'table', 'csv', 'markdown'],
							include_audit: includeAudit,
							include_html: includeHtml,
						};
						if (pages) {
							body.pages = pages;
						}
						const requestOptions: IHttpRequestOptions = {
							method: 'POST',
							url: `${target.baseUrl}/v1/extract/pdf`,
							headers: {
								Accept: 'application/json',
								'Content-Type': 'application/json',
							},
							body,
							json: true,
						};
						response = (await sendRequest(requestOptions)) as ExtractPdfResponse;
					} else {
						const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;
						const binaryData = this.helpers.assertBinaryData(i, binaryPropertyName);
						const dataBuffer = await this.helpers.getBinaryDataBuffer(i, binaryPropertyName);
						const fields: Record<string, string> = {
							formats: 'json,table,csv,markdown',
							include_audit: includeAudit ? 'true' : 'false',
							include_html: includeHtml ? 'true' : 'false',
						};
						if (pages) {
							fields.pages = pages;
						}
						const multipart = buildMultipartFormData(fields, {
							fieldName: 'file',
							fileName: binaryData.fileName || 'document.pdf',
							contentType: binaryData.mimeType || 'application/pdf',
							data: dataBuffer,
						});
						const requestOptions: IHttpRequestOptions = {
							method: 'POST',
							url: `${target.baseUrl}/v1/extract/pdf`,
							headers: {
								Accept: 'application/json',
								'Content-Type': multipart.contentType,
								'Content-Length': String(multipart.body.length),
							},
							body: multipart.body,
							json: true,
						};
						response = (await sendRequest(requestOptions)) as ExtractPdfResponse;
					}

					const charts = Array.isArray(response.charts) ? response.charts : [];

					if (pdfOutputMode === 'combined') {
						const combinedCsv = buildCombinedPdfCsv(charts);
						const outItem: INodeExecutionData = {
							json: {
								...response,
								csv: combinedCsv,
							},
							pairedItem: { item: i },
						};
						if (attachCsvBinary && combinedCsv) {
							const fileName = `${response.id || 'deepchart-pdf'}.csv`;
							outItem.binary = {
								[csvBinaryPropertyName]: await this.helpers.prepareBinaryData(
									Buffer.from(combinedCsv, 'utf8'),
									fileName,
									'text/csv',
								),
							};
						}
						returnData.push(outItem);
					} else if (pdfOutputMode === 'rows') {
						let emitted = 0;
						for (const ch of charts) {
							if (ch.status !== 'ok') continue;
							const recs = tableToRecords(ch.table);
							for (const row of recs) {
								returnData.push({
									json: {
										...row,
										_extraction_id: response.id ?? null,
										_page: ch.page ?? null,
										_chart_index: ch.chart_index ?? null,
										_figure_title: ch.figure_title ?? null,
										_panel_title: ch.panel_title ?? null,
									},
									pairedItem: { item: i },
								});
								emitted++;
							}
						}
						if (emitted === 0) {
							returnData.push({
								json: response,
								pairedItem: { item: i },
							});
						}
					} else if (charts.length === 0) {
						returnData.push({
							json: response,
							pairedItem: { item: i },
						});
					} else {
						for (const ch of charts) {
							const records = tableToRecords(ch.table);
							const outItem: INodeExecutionData = {
								json: {
									...ch,
									records,
									extraction_id: response.id ?? null,
									meta: response.meta ?? null,
								},
								pairedItem: { item: i },
							};
							if (attachCsvBinary && ch.csv) {
								const fileName = `${response.id || 'deepchart'}_p${ch.page ?? 1}_c${(ch.chart_index ?? 0) + 1}.csv`;
								outItem.binary = {
									[csvBinaryPropertyName]: await this.helpers.prepareBinaryData(
										Buffer.from(ch.csv, 'utf8'),
										fileName,
										'text/csv',
									),
								};
							}
							returnData.push(outItem);
						}
					}
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: error instanceof Error ? error.message : String(error),
						},
						pairedItem: { item: i },
					});
					continue;
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
