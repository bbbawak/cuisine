// Unknown amounts are never counted as confirmed missing ingredients.
export function readinessOf(review) {
 if(review.ready)return {state:'ready',label:'Ready with your pantry',detail:''};
 const missing=review.missing||[],unknown=review.unknown||[];
 if(!missing.length)return {state:'check',label:unknown.length?'Check amounts':'Review ingredients',detail:unknown.slice(0,3).map(row=>row.name).join(', ')};
 return {state:'missing',label:`Missing ${missing.length} ${missing.length===1?'ingredient':'ingredients'}${unknown.length?' · check amounts':''}`,detail:[...missing,...unknown].slice(0,3).map(row=>row.name).join(', ')};
}
