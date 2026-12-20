# n8n-nodes-unitcostlab

Connect n8n to 50 [live-data recipes](https://api.unitcostlab.com/recipes) and 16 [official data APIs](https://api.unitcostlab.com/tools).
Check [source availability](https://api.unitcostlab.com/v1/recipes) before sending a request.

Select a tool, add a UnitCostLab API credential and use the matching [JSON request schema](https://api.unitcostlab.com/openapi/live-data.json).
Supply a unique idempotency key per logical operation. A successful report costs the listed price. Missing required upstreams return HTTP 503 at zero charge.

[Source](https://github.com/unitcostlab/unitcostlab-meta-api) · [Prepaid keys](https://api.unitcostlab.com/pricing) · support@unitcostlab.com
