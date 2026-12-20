import type { ICredentialType, INodeProperties } from 'n8n-workflow';

export class UnitCostLabApi implements ICredentialType {
  name = 'unitCostLabApi';
  displayName = 'UnitCostLab API';
  documentationUrl = 'https://api.unitcostlab.com/pricing';
  properties: INodeProperties[] = [
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      placeholder: 'ama_live_...',
      required: true,
    },
    {
      displayName: 'Base URL',
      name: 'baseUrl',
      type: 'string',
      default: 'https://api.unitcostlab.com',
      required: true,
    },
  ];
}
