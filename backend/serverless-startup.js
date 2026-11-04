// Deployments use the existing hosted schema/catalog. Initial provisioning and imports
// run outside request startup; cold starts must not rewrite shared reference tables.
export function shouldBootstrap({hosted,serverless}) { return !hosted || !serverless; }
export async function verifyRuntimeTables(query,tables) {
 const result=await query('select name, to_regclass(name) as relation from unnest($1::text[]) as required(name)',[tables.map(name=>'cuisine_runtime.'+name)]);
 if(result.rows.some(row=>!row.relation))throw new Error('The hosted database requires provisioning before this API can start.');
}
