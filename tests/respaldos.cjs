// Run with playwright-core installed and CHROME_PATH pointing to Chrome.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!=='http://test.localhost')return route.abort();
      const js=url.pathname==='/respaldos.js';
      return route.fulfill({body:fs.readFileSync(path.join(__dirname,'..',js?'respaldos.js':'index.html')),contentType:js?'text/javascript':'text/html; charset=utf-8'});
    });
    await page.goto('http://test.localhost/');
    assert.ok(await page.locator('.day-cell').count()>=28);
    await page.evaluate(async()=>{
      const ok=(v,msg)=>{if(!v)throw Error(msg);};
      const read=()=>JSON.parse(localStorage.getItem('shifter_v23'));
      window.confirm=()=>true;window.prompt=()=>db.users.ADMIN.pin;window.alert=()=>{};
      db.users.ADMIN.editLocked=false;
      ensureUserExists('PRUEBA');db.users.PRUEBA.data['2026-12-1']={mode:'simple',s:'L',n:'ejemplo'};saveDB();
      await deleteProfile('PRUEBA');
      ok(!read().users.PRUEBA,'perfil eliminado');
      let rows=await ShifterBackups.list('local');
      const saved=await ShifterBackups.get('local',rows[0].id);
      ok(saved.state.users.PRUEBA.data['2026-12-1'].n==='ejemplo','respaldo anterior al borrado');
      await restoreSafety(saved,'local');ok(read().users.PRUEBA,'restauración del perfil');
      const local=ShifterBackups.local;ShifterBackups.local=async()=>{throw Error('almacenamiento lleno');};
      await deleteAllProfilesExceptAdmin();ok(read().users.PRUEBA && db.users.PRUEBA,'fallo debe bloquear borrado');
      ShifterBackups.local=local;
      addActivityLog('system','Entrada de prueba');localStorage.setItem(SHIFTER_ACTIVITY_ARCHIVE_KEY,'[{"id":"archivo"}]');
      await clearActivityLog();rows=await ShifterBackups.list('local');
      const log=await ShifterBackups.get('local',rows.find(x=>x.reason==='Vaciar bitácora').id);
      ok(log.archive.includes('archivo') && log.state._activity.some(x=>x.title==='Entrada de prueba'),'bitácora protegida');
      await removeDeviceCopy('version',saved.id,'Prueba','local');
      ok(!(await ShifterBackups.list('local')).some(x=>x.id===saved.id),'retirar una versión');
      const trashButton=t=>Array.from(document.querySelectorAll('#safetyCopies button')).find(b=>b.textContent===t).onclick();
      await trashButton('Recuperar copia');
      ok((await ShifterBackups.get('local',saved.id)).state.users.PRUEBA,'recuperación desde papelera');
      const imp={id:'imp_demo',createdAt:new Date().toISOString(),target:{monthIndex0:11,year:2026},profiles:[]};
      localStorage.setItem(SHIFTER_IMPORT_BACKUP_KEY,JSON.stringify([imp]));
      renderHistoryModal();
      await document.querySelector('#importBackupsList button:last-child').onclick();
      ok(getImportBackups().length===0,'eliminar respaldo mensual');
      await trashButton('Recuperar copia');ok(getImportBackups()[0].id===imp.id,'deshacer borrado de importación');
      localStorage.setItem('shifter_v22','{"demo":true}');
      await removeDeviceCopy('legacy','shifter_v22','v22','local');
      await trashButton('Eliminar definitivamente');
      ok(!await ShifterBackups.trashItem('local') && !localStorage.getItem('shifter_v22') && read().users.PRUEBA,'vaciar papelera sin borrar calendario');
      let remote={data:structuredClone(db),updated_at:'2026-01-02T00:00:00Z'},race=false,networkError=false;
      remote.data.users.NUBE=structuredClone(db.users.PRUEBA);
      sbUser={id:'prueba'};
      sb={from(){let body,filters={};return {
        select(){return this;},eq(k,v){filters[k]=v;return this;},update(v){body=v;return this;},
        async maybeSingle(){
          if(!body)return networkError?{error:Error('sin red')}:{data:structuredClone(remote)};
          if(race || filters.updated_at!==remote.updated_at)return {data:null};
          remote=structuredClone(body);return {data:{updated_at:remote.updated_at}};
        }
      };}};
      await pushToCloud();ok(!remote.data.users.NUBE && remote.data._shifterVersions[0].state.users.NUBE,'versión anterior remota');
      await pushToCloud();ok(remote.data._shifterVersions.length===1,'no duplicar estado sin cambios');
      let original=JSON.stringify(remote);race=true;
      await pushToCloud().then(()=>{throw Error('conflicto no detectado');},()=>{});
      ok(original===JSON.stringify(remote),'no sobrescribir otra sesión');
      race=false;networkError=true;
      await pushToCloud().then(()=>{throw Error('lectura fallida no detectada');},()=>{});
      ok(original===JSON.stringify(remote),'sin lectura no hay subida');
      networkError=false;
      await applyCloudDb(remote.data,{cloudTS:remote.updated_at});
      ok(!('_shifterVersions' in read()),'no guardar copias anidadas en el calendario');
      await showSafetyCopies(true);
      ok(document.getElementById('safetyCopies').textContent.includes('Antes de subir cambios'),'historial de nube accesible');
    });
    await page.reload();assert.ok(await page.locator('.day-cell').count()>=28);
    assert.deepEqual(errors,[]);console.log('OK: calendario, perfil, bitácora, espacio insuficiente, papelera, importación, nube y conflicto.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
