// The shipped catalog supplies revision zero. Subsequent names, category moves,
// additions and removals are shared by all cases through one server-side bank.
(() => {
  'use strict';
  const base = new Map(), categories = [];
  for (const {items,title,art} of window.BAMCO_EQUIPMENT_CATALOG) {
    const groupId = items[0][0];
    categories.push({id:groupId,kind:groupId[0],title,art});
    for (const [id,...name] of items) base.set(id,{id,groupId,name,revision:0,deleted:false});
  }
  const groupIds = new Set(categories.map(group=>group.id));
  let rows = new Map(base), pending;
  function valid(row) {
    return row && typeof row.id==='string' && /^[FA]\d{3,10}$/.test(row.id) &&
      groupIds.has(row.groupId) && Array.isArray(row.name) && row.name.length===3 &&
      row.name.every(value=>typeof value==='string' && value.length<=180) && row.name[0].trim() &&
      Number.isSafeInteger(row.revision) && row.revision>0 && typeof row.deleted==='boolean';
  }
  function load() {
    if (!pending) pending = window.BAMCO_PORTAL.rpc('bamco_equipment_bank',{operation:'list'}).then(({data,error})=>{
      if (error || !Array.isArray(data) || !data.every(valid)) throw error || Error('Invalid equipment catalog');
      const next = new Map(base);
      for (const row of data) next.set(row.id,row);
      // A save in this tab can finish before an earlier list response arrives.
      for (const [id,row] of rows) if (row.revision>(next.get(id)?.revision||0)) next.set(id,row);
      rows=next;
    }).finally(()=>{pending=null;});
    return pending;
  }
  async function save({id=null,groupId,name,revision=0,deleted=false}) {
    if (!window.BAMCO_PORTAL.can('settings-equipment')) throw Error('Forbidden');
    const args={id,groupId,name:name.map(value=>value.trim()),revision,deleted};
    const {data,error}=await window.BAMCO_PORTAL.rpc('bamco_equipment_bank',{operation:'save',args});
    if (error) throw error;
    if (data?.conflict) throw Object.assign(Error('Updated elsewhere'),{conflict:true});
    if (data?.duplicate) throw Object.assign(Error('Already in category'),{duplicate:true});
    if (!valid(data) || (id && data.id!==id) || data.revision!==revision+1 || data.deleted!==deleted)
      throw Error('Invalid equipment save response');
    if ((rows.get(data.id)?.revision??0)<data.revision) rows.set(data.id,data);
    return data;
  }
  window.BAMCO_EQUIPMENT_STORE={categories:()=>categories,items:()=>Array.from(rows.values()),load,save};
})();
