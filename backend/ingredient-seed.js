// Parent ingredient rows and their referencing tables must share one writer lock.
// Transaction-scoped locks also work with PostgreSQL transaction poolers and release on rollback.
export function ingredientSeedTransaction(transaction, hosted, work) {
 return transaction(async tx=>{
  if(hosted)await tx.query('select pg_advisory_xact_lock($1)',[721462840]);
  return work(tx);
 });
}
