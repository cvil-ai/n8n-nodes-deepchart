import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class DeepChartApi implements ICredentialType {
	name = 'deepChartApi';

	displayName = 'DeepChart API';

	documentationUrl = 'https://cvil.ai/auth.md';

	icon: Icon = {
		light: 'file:../nodes/DeepChart/deepchart.svg',
		dark: 'file:../nodes/DeepChart/deepchart.dark.svg',
	};

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description:
				'DeepChart API key (dc_live_...). Leave blank to use keyless mode (20 charts/day per IP). Get a free 100 charts/month key (valid email required, no credit card) at https://cvil.ai/auth.md.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.cvil.ai',
			description: 'Base URL for the DeepChart API',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '={{$credentials.apiKey ? "Bearer " + $credentials.apiKey : undefined}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl || "https://api.cvil.ai"}}',
			url: '/v1/usage',
			method: 'GET',
		},
	};
}
