// Explicitly opted-in recipe history; account-scoped, never import unowned legacy data.
export const CHEF_MEMORY_PREFIX = 'cuisine.chefMemory.v2.';
export const chefMemoryKey = (accountId) => CHEF_MEMORY_PREFIX + (accountId ? 'account.' + encodeURIComponent(accountId) : 'guest');
const empty = () => ({on:false,cooked:[],dismissed:[]});
function normalize(value) {
  return {
    on: value?.on === true,
    cooked: (Array.isArray(value?.cooked) ? value.cooked : []).filter(row=>row && typeof row.id==='string' && Number.isFinite(row.at)).slice(0,60),
    dismissed: (Array.isArray(value?.dismissed) ? value.dismissed : []).filter(id=>typeof id==='string').slice(0,100),
  };
}
export function createChefMemoryStore(storage, resolveAccount, readSaved) {
  const scope = async () => chefMemoryKey(await resolveAccount());
  const load = async key => {
    try {
      const raw=await storage.getItem(key);
      const value=raw ? normalize(JSON.parse(raw)) : empty();
      return value.on ? value : empty();
    } catch { return empty(); }
  };
  // Serialize local changes; reject stale work whenever the identity changes.
  let pending = Promise.resolve();
  const change = transform => {
    const wanted=scope().catch(()=>null);
    const result=pending.then(async ()=>{
      const key=await wanted;
      if (!key || key!==await scope()) return false;
      const current=await load(key);
      const next=transform(current);
      if (!next || key!==await scope()) return false;
      await storage.setItem(key,JSON.stringify(next));
      return true;
    }).catch(()=>false);
    pending=result.then(()=>undefined);
    return result;
  };
  return {
    async read() {
      try { const key=await scope(); const value=await load(key); return key===await scope()?value:empty(); }
      catch { return empty(); }
    },
    setOn(on) { return change(memory=>on?{...memory,on:true}:empty()); },
    recordCook(id,at=Date.now()) { return change(memory=>memory.on&&id?{...memory,cooked:[{id,at},...memory.cooked.filter(row=>row.id!==id)].slice(0,60)}:null); },
    dismiss(id) { return change(memory=>memory.on&&id?{...memory,dismissed:[id,...memory.dismissed.filter(item=>item!==id)].slice(0,100)}:null); },
    undismissAll() { return change(memory=>({...memory,dismissed:[]})); },
    forget() { return change(memory=>({...empty(),on:memory.on})); },
    async signals() {
      try {
        const key=await scope(), memory=await load(key);
        if (!memory.on || key!==await scope()) return null;
        const saved=await readSaved().catch(()=>[]);
        if (key!==await scope()) return null;
        return {cooked:memory.cooked,saved:saved.slice(0,200),dismissed:memory.dismissed};
      } catch { return null; }
    },
  };
}
