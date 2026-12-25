// NODE_PATH must include playwright-core; CHROME_PATH selects an installed Chrome.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  try{
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const tw=await fetch('https://cdn.tailwindcss.com');assert.equal(tw.status,200);
    const cssRuntime=await tw.text();
    await page.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(url.hostname==='cdn.tailwindcss.com')return r.fulfill({body:cssRuntime,contentType:'text/javascript'});
      if(url.origin!=='http://test.localhost')return r.abort();
      const js=url.pathname==='/respaldos.js';
      return r.fulfill({body:fs.readFileSync(path.join(__dirname,'..',js?'respaldos.js':'index.html')),contentType:js?'text/javascript':'text/html; charset=utf-8'});
    });
    const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.goto('http://test.localhost/');
    for(const [w,h,m,rows] of [[393,852,0,5],[375,667,4,6],[1280,800,4,6]]){
      await page.setViewportSize({width:w,height:h});
      await page.evaluate(month=>{
        current=new Date(2027,month,1);
        const user=db.users.ADMIN, date=k=>'2027-'+(month+1)+'-'+k;
        user.data[date(3)]={mode:'simple',s:'L',n:'06:00-14:00'};
        user.data[date(4)]={mode:'simple',s:'L',n:'Comentario extenso que no cabe en una sola casilla'};
        user.data[date(5)]={mode:'mixto',t:'L',b:'L',noteTop:'Sala 2',noteBottom:'Sala 3'};
        setDisplayPref('hideLibreNote',false);setDisplayPref('detailedSchedule',false);setDisplayPref('noteScale',100);setDisplayPref('noteHeight',1);
        showView('calendar');render();
      },m);await frame();
      const sizes=()=>page.evaluate(month=>{
        const cell=k=>document.querySelector('[data-date="2027-'+(month+1)+'-'+k+'"]');
        const n=cell(4).querySelector('.note-text'), r=n.getBoundingClientRect(), body=n.querySelector('.note-body');
        const cells=[...document.querySelectorAll('#calendar .day-cell')];
        const box=e=>e.getBoundingClientRect(),within=(a,b)=>a.top>=b.top-1 && a.bottom<=b.bottom+1 && a.left>=b.left-1 && a.right<=b.right+1;
        return {font:parseFloat(getComputedStyle(n).fontSize),height:r.height,width:r.width,cell:box(cell(3)).height,
          lines:Math.round(box(body).height/parseFloat(getComputedStyle(body).lineHeight)),
          rows:cells.length/7,visible:box(cells.at(-1)).bottom<=box(document.getElementById('bottomTabs')).top+1,
          within:[...document.querySelectorAll('#calendar .note-text')].every(el=>within(box(el),box(el.closest('.day-cell'))))};
      },m);
      const base=await sizes();
      await page.locator('#btab-settings').click();await page.locator('#config-apariencia').click();
      const heightSlider=page.getByRole('slider',{name:/Altura del recuadro/}), fontSlider=page.getByRole('slider',{name:/Tamaño de la letra/});
      await heightSlider.press('End');assert.equal(await page.locator('#noteHeightValue').textContent(),'Máximo');
      assert.equal(await fontSlider.inputValue(),'100');
      await page.locator('#btab-calendar').click();await frame();
      const big=await sizes();
      assert.ok(big.height>base.height && big.lines>base.lines && big.font===base.font,JSON.stringify({base,big}));
      assert.equal(big.cell,base.cell);assert.equal(big.rows,rows);assert.ok(big.visible && big.within,JSON.stringify(big));
      await page.locator('#btab-settings').click();await fontSlider.press('End');
      assert.equal(await page.locator('#noteScaleValue').textContent(),'160 %');
      await page.locator('#btab-calendar').click();await frame();
      const enlarged=await sizes();
      assert.ok(enlarged.font>big.font && enlarged.height===big.height && enlarged.within,JSON.stringify({big,enlarged}));
      await page.evaluate(()=>setDisplayPref('detailedSchedule',true));await frame();assert.ok((await sizes()).within);
      await page.reload();await page.locator('#btab-settings').click();await page.locator('#config-apariencia').click();
      assert.equal(await fontSlider.inputValue(),'160');assert.equal(await heightSlider.inputValue(),'4');
      await fontSlider.press('Home');assert.equal(await fontSlider.inputValue(),'80');assert.equal(await heightSlider.inputValue(),'4');
    }
    assert.deepEqual(errors,[]);console.log('OK: tamaño real, vista previa, persistencia, cinco y seis semanas, notas simples y mixtas.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
