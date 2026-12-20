# n8n-nodes-unitcostlab

Connect n8n to 40 [live-data recipes](https://api.unitcostlab.com/recipes) and 16 [official data APIs](https://api.unitcostlab.com/tools).
This package is built locally. Verify the package version and deployment before installing or sending data.

Select a tool, add a UnitCostLab API credential and use the matching [JSON request schema](https://api.unitcostlab.com/openapi/live-data.json).
Supply a unique idempotency key per logical operation. A successful report costs the listed price. Missing required upstreams return HTTP 503 at zero charge.

[Source](https://github.com/unitcostlab/unitcostlab-meta-api) · [Prepaid keys](https://api.unitcostlab.com/pricing) · support@unitcostlab.com
