import { randomBytes } from 'node:crypto';
import type { IDataObject } from 'n8n-workflow';

export interface MultipartFilePart {
	fieldName: string;
	fileName: string;
	contentType: string;
	data: Buffer;
}

export interface MultipartPayload {
	body: Buffer;
	contentType: string;
}

function sanitizeHeaderValue(value: string): string {
	return value.replace(/[\r\n"]/g, '_');
}

export function buildMultipartFormData(
	fields: Record<string, string>,
	file: MultipartFilePart,
): MultipartPayload {
	const boundary = `----DeepChartN8nBoundary${randomBytes(12).toString('hex')}`;
	const chunks: Buffer[] = [];

	for (const [name, value] of Object.entries(fields)) {
		chunks.push(
			Buffer.from(
				`--${boundary}\r\n` +
					`Content-Disposition: form-data; name="${sanitizeHeaderValue(name)}"\r\n\r\n` +
					`${value}\r\n`,
				'utf8',
			),
		);
	}

	chunks.push(
		Buffer.from(
			`--${boundary}\r\n` +
				`Content-Disposition: form-data; name="${sanitizeHeaderValue(file.fieldName)}"; ` +
				`filename="${sanitizeHeaderValue(file.fileName)}"\r\n` +
				`Content-Type: ${sanitizeHeaderValue(file.contentType)}\r\n\r\n`,
			'utf8',
		),
	);
	chunks.push(file.data);
	chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));

	return {
		body: Buffer.concat(chunks),
		contentType: `multipart/form-data; boundary=${boundary}`,
	};
}

export interface DeepChartTableData {
	columns?: string[];
	rows?: Array<Array<number | string | null>>;
}

const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function tableToRecords(table?: DeepChartTableData): IDataObject[] {
	if (!table || !Array.isArray(table.columns) || !Array.isArray(table.rows)) {
		return [];
	}
	const cols = table.columns;
	return table.rows.map((row) => {
		const rec: IDataObject = {};
		for (let idx = 0; idx < cols.length; idx++) {
			const key = cols[idx];
			if (FORBIDDEN_RECORD_KEYS.has(key)) continue;
			rec[key] = idx < row.length ? row[idx] : null;
		}
		return rec;
	});
}

export function buildCombinedPdfCsv(
	charts: Array<{
		page?: number;
		chart_index?: number;
		status?: string;
		figure_title?: string | null;
		csv?: string | null;
	}>,
): string {
	const sections: string[] = [];
	for (const ch of charts) {
		if (ch.status !== 'ok' || !ch.csv) continue;
		const pageNum = ch.page ?? 1;
		const chartNum = (ch.chart_index ?? 0) + 1;
		const titlePart = ch.figure_title ? ` (${ch.figure_title})` : '';
		sections.push(`# Page ${pageNum} Chart ${chartNum}${titlePart}\n${ch.csv.trim()}`);
	}
	return sections.join('\n\n');
}
