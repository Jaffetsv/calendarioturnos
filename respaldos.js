'use strict';
const ShifterBackups = (() => {
  const historyKey = '_shifterVersions';
  let connection;
  function open() {
    if (!connection) connection = new Promise((resolve,reject) => {
      const req = indexedDB.open('shifter_backups',2);
      req.onupgradeneeded = () => {
        if(!req.result.objectStoreNames.contains('versions'))
          req.result.createObjectStore('versions',{keyPath:'id'}).createIndex('scope','scope');
        if(!req.result.objectStoreNames.contains('trash')) req.result.createObjectStore('trash',{keyPath:'scope'});
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Cierra las otras pestañas del calendario e inténtalo de nuevo.'));
      req.onsuccess = () => { const db=req.result; db.onversionchange=()=>{db.close();connection=null;}; resolve(db); };
    }).catch(e=>{connection=null;throw e;});
    return connection;
  }
  function bare(state) {
    if (!state || !state.users || Array.isArray(state.users) || typeof state.users !== 'object')
      throw Error('La copia no contiene un calendario válido.');
    const result={...state};
    delete result[historyKey];
    return result;
  }
  function make(reason,state) {
    return {id:crypto.randomUUID ? crypto.randomUUID() : Date.now()+'-'+Math.random().toString(36).slice(2),
      at:new Date().toISOString(),reason,state:bare(state)};
  }
  async function local(scope,entry) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('versions','readwrite'), store=tx.objectStore('versions');
      // Metadata comes from a key cursor; loading every full calendar can exhaust a phone's memory.
      const keys=store.index('scope').openKeyCursor(IDBKeyRange.only(scope)), ids=[];
      keys.onsuccess=()=>{const c=keys.result; if(c){ids.push(c.primaryKey);c.continue();return;}
        store.add({...entry,scope,id:entry.at+'_'+entry.id});
        ids.sort().slice(0,Math.max(0,ids.length-29)).forEach(id=>store.delete(id));
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error || Error('No se pudo guardar en el dispositivo.'));
    });
  }
  async function list(scope) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('versions'), req=tx.objectStore('versions').index('scope').openCursor(scope,'prev'), rows=[];
      req.onsuccess=()=>{const c=req.result;if(!c)return; const {id,at,reason}=c.value;rows.push({id,at,reason});c.continue();};
      tx.oncomplete=()=>resolve(rows);tx.onabort=()=>reject(tx.error);
    });
  }
  async function get(scope,id) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const req=db.transaction('versions').objectStore('versions').get(id);
      req.onsuccess=()=>req.result?.scope===scope?resolve(req.result):reject(Error('No se encontró el respaldo.'));
      req.onerror=()=>reject(req.error);
    });
  }
  function cloudPayload(previous,next) {
    const clean=bare(next), prior=previous && bare(previous);
    const versions=previous?.[historyKey] || [];
    if(!Array.isArray(versions) || versions.some(v=>!v?.state?.users)) throw Error('Historial remoto inválido; subida cancelada.');
    // JSONB may reorder fields on a round trip; that must not consume a version.
    const comparable=s=>JSON.stringify({...s,_meta:null,current:null},(_key,v)=>
      v && typeof v==='object' && !Array.isArray(v)
        ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
    const changed=prior && comparable(prior)!==comparable(clean);
    return {...clean,[historyKey]:(changed?[make('Antes de subir cambios',prior),...versions]:versions).slice(0,10)};
  }
  async function trashItem(scope){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const req=db.transaction('trash').objectStore('trash').get(scope);
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
  }
  async function moveToTrash(scope,kind,id,entry){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['versions','trash'],'readwrite'), versions=tx.objectStore('versions'), trash=tx.objectStore('trash');
      const put=value=>trash.put({scope,kind,id,entry:value,token:makeToken(),at:new Date().toISOString()});
      if(kind==='version'){
        const req=versions.get(id);
        req.onsuccess=()=>{if(req.result?.scope!==scope){tx.abort();return;}put(req.result);versions.delete(id);};
      }else put(entry);
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('No se retiró la copia.'));
    });
  }
  function makeToken(){return crypto.randomUUID ? crypto.randomUUID() : Date.now()+'-'+Math.random().toString(36).slice(2);}
  async function finishTrash(scope,token,restoreVersion=false){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['versions','trash'],'readwrite'),trash=tx.objectStore('trash'),req=trash.get(scope);
      req.onsuccess=()=>{
        if(!req.result || req.result.token!==token){tx.abort();return;}
        if(restoreVersion)tx.objectStore('versions').add(req.result.entry);
        trash.delete(scope);
      };
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('La papelera cambió. Vuelve a consultarla.'));
    });
  }
  return {bare,make,local,list,get,cloudPayload,historyKey,trashItem,moveToTrash,finishTrash};
})();
