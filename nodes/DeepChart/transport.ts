import type { IExecuteFunctions, IHttpRequestOptions } from 'n8n-workflow';

export const DEFAULT_BASE_URL = 'https://api.cvil.ai';

interface DeepChartCredentials {
	apiKey?: string;
	baseUrl?: string;
}

export interface RequestTarget {
	hasCredentials: boolean;
	baseUrl: string;
}

export async function resolveRequestTarget(context: IExecuteFunctions): Promise<RequestTarget> {
	try {
		const creds = (await context.getCredentials('deepChartApi')) as DeepChartCredentials;
		if (creds && (creds.apiKey || creds.baseUrl)) {
			const baseUrl = (creds.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
			return { hasCredentials: true, baseUrl };
		}
	} catch {
		// Credentials are optional — DeepChart works keyless (20 charts/day per IP).
	}
	return { hasCredentials: false, baseUrl: DEFAULT_BASE_URL };
}

export async function executeKeylessRequest(
	context: IExecuteFunctions,
	options: IHttpRequestOptions,
): Promise<unknown> {
	return context.helpers.httpRequest(options);
}

export async function executeAuthenticatedRequest(
	context: IExecuteFunctions,
	options: IHttpRequestOptions,
): Promise<unknown> {
	return context.helpers.httpRequestWithAuthentication.call(context, 'deepChartApi', options);
}
