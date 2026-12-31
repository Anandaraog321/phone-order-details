# Phone Order Details — Device Wise Report

This starter project creates a dealer-wise Device Wise report from three Excel files. It uses no Supabase.

## Inputs
1. Purchase Order Details: `Report Output1` sheet. The report headers are on Excel row 3.
2. Calling Tree: `ALL STORES` sheet. Dealer mapping uses the numeric Store ID prefix in `Ordered At` (e.g. `328: ...`) matched to `Store ID`.
3. EOL Device List: `MAIN SHEET` sheet. A SKU present in `Vendor SKU` is marked `EOL`; a SKU not present is marked `Not EOL`.

Only rows where `Product Category` equals `DEVICE` are included. Rows are grouped by Dealer + SKU. Order Qty is summed from `# Ordered`; Order Value is summed from `Cost Ordered`; Unit Cost comes from `Catalog Cost`.

## Deploy
1. Create a new GitHub repository and upload this project.
2. In Netlify, import the repository.
3. Build command: leave blank. Publish directory: `public`. Functions directory: `netlify/functions`.
4. Add environment variable `UPLOAD_PASSWORD` in Netlify site environment variables. Use a long, unique password. Redeploy.
5. Netlify Blobs is used by the Functions to store report snapshots. Deploy on Netlify (or use `netlify dev` locally with Netlify CLI).

## Local development
- Install Node.js LTS.
- Run `npm install`.
- Install Netlify CLI if needed: `npm install -g netlify-cli`.
- Run `netlify dev`.

## Important
- The password protects report uploads only. Historical report reads are public in this starter. Do not upload confidential fields in these source files unless the website's visibility and access requirements have been approved.
- Report snapshots and the compact history index are stored in Netlify Blobs. Every successful upload creates a new immutable report record.
- This is an initial starter, not a production security review. Before public launch, confirm whether all visitors may view dealer-level order quantities and values, and whether the entire report archive should be public.
