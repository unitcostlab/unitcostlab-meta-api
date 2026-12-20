"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UnitCostLabApi = void 0;
class UnitCostLabApi {
    name = 'unitCostLabApi';
    displayName = 'UnitCostLab API';
    documentationUrl = 'https://api.unitcostlab.com/pricing';
    properties = [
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
exports.UnitCostLabApi = UnitCostLabApi;
