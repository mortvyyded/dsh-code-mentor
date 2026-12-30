#!/usr/bin/env node
// Code Mentor 0.2.10.1 — additional isolated headless browser acceptance
// (S19 layout/path spaces, S21 chart, R2 partial synthesis).
// NOT part of `npm test` on purpose (separate documented run):
//   cd <P> && node tests/browser-acceptance-extra.mjs
// Env:
//   CM_BROWSER_ENV  default %TEMP%/cm-browser-env/node_modules  (react, react-dom, playwright-core)
//   CM_CHROMIUM_EXE dedicated chrome-headless-shell executable
//   CM_WORKSPACE    defaults to the repository root
// Offline: fixtures are synthetic; API responses are mocked in-page (window.fetch).
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const __filename=fileURLToPath(import.meta.url), __dirname=path.dirname(__filename);
const P=path.resolve(__dirname,'..');
const W=process.env.CM_WORKSPACE?path.resolve(process.env.CM_WORKSPACE):P;
const D=path.join(W,'reports','evidence-v0.2.10.1','browser');
await fs.mkdir(D,{recursive:true});
const spec=JSON.parse(await fs.readFile(path.join(W,'design/acceptance-v0.2.10.1.json'),'utf8')).fixtures;
const sha=b=>createHash('sha256').update(b).digest('hex');
const write=(name,value)=>fs.writeFile(path.join(D,name),JSON.stringify(value,null,2));
const {buildSummary}=await import(pathToFileURL(path.join(P,'lib/summary.js')));
const env=process.env.CM_BROWSER_ENV||path.join(os.tmpdir(),'cm-browser-env','node_modules');
const exe=process.env.CM_CHROMIUM_EXE||'';
assert.ok(exe && /headless[_-]shell(?:\.exe)?$/i.test(exe),'Set CM_CHROMIUM_EXE to dedicated Headless Shell');
const req=createRequire(import.meta.url),{chromium}=req(path.join(env,'playwright-core'));
const client=await fs.readFile(path.join(P,'client.js'),'utf8');
const stream=JSON.parse(await fs.readFile(path.join(P,'tests','fixtures','synthesis-stream.json'),'utf8'));
const browser=await chromium.launch({headless:true,executablePath:exe,args:['--disable-background-networking']});
const out={sha256:sha(client),browser:browser.version(),react:req(path.join(env,'react/package.json')).version,layout:[],spaces:[],chart:[],partial:[],errors:[]};
const paths=[...spec.paths,'я'.repeat(105)+'.lua',...Array.from({length:35},(_,i)=>'src/Example'+i+'.js')];
const rows=spec.progress;
const summaryFor=rows=>buildSummary(rows,{today:'2026-12-28'});
const summaries=Object.fromEntries(['',...rows.map(x=>x.project)].map(p=>[p,buildSummary(rows,{project:p,today:'2026-12-28'})]));
const loaded=async (lang,data=summaries,partial=false)=>{
 const p=await browser.newPage({viewport:{width:1540,height:768},timezoneId:'Europe/Moscow',locale:lang==='ru'?'ru-RU':'en-US',offline:true});
 p.setDefaultTimeout(3000);p.on('pageerror',e=>out.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')out.errors.push(m.text().slice(0,150))});
 await p.setContent(`<style>
 :root{--dsw-alias-bg-base:#18181b;--dsw-alias-bg-layer-1:#242428;--dsw-alias-bg-layer-2:#303036;--dsw-alias-label-primary:#fafafa;--dsw-alias-label-secondary:#c4c4c9;--dsw-alias-brand-primary:#a3c7ff;--dsw-alias-border-l1:#44444a;--dsw-alias-state-success-primary:#75dfac;--dsw-alias-state-warn-primary:#fdb453}
 html,body,#root{height:100%;margin:0}body{font:14px 'Segoe UI',sans-serif;background:#18181b;color:white}
 </style><div id="root"></div>`);
 for(const k of ['react','react-dom'])await p.addScriptTag({path:path.join(env,k,'umd',k+'.development.js')});
 await p.evaluate(()=>{window.__ModuleLoader__={load:s=>window.plugin=s};window.copies=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.copies.push(t)}})});
 await p.addScriptTag({content:client});
 await p.evaluate(({lang,data,paths,stream,partial})=>{
   let dict,Page;
   const locale={register:(_,d)=>dict=d,bind:()=>k=>dict[lang][k],getSnapshot:()=>({active:lang})};
   const audit={reportPath:'audits/Demo.md',project:'Demo',title:'Demo',ts:'2026-12-27T22:30:00Z',mentor:8,linkStatus:'linked',version:'1',fileCount:1};
   const files=(partial?['src/demo.js']:paths).map((path,i)=>({path,lines:25,chars:450,status:i===0&&!partial?'audited':'new',verifiedBy:i===0&&!partial?'date':undefined}));
   window.fetch=async(url,opts)=>{
     const u=new URL(url,'https://test.invalid'),k=u.pathname.split('/').pop();
     if(k==='audit'){
       if(!partial)return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new DOMException('Stopped','AbortError'))));
       const events=stream.map(e=>e.type==='partial'?{...e,memos:e.memos.map(m=>({...m,text:String(m.index).repeat(m.textLength)}))}:e);
       return new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}});
     }
     const payload={summary:data[u.searchParams.get('project')||''],projects:{projects:[{name:'Demo',path:'Demo',exists:true}]},'project-files':{files,limits:{supported:true,maxTotalChars:2000000,maxBatches:16}},audits:{audits:partial?[]:[audit]},'audit-file':{audit,text:'# Demo\n\n## Вердикт\nDemo report\n\n## Находки\nExample',version:'1'}}[k];
     if(!payload)throw Error('Missing fixture '+k);
     return Response.json(payload);
   };
   plugin.factory(()=>React).apply({get:k=>k==='locale'?locale:null,effect:f=>f(),slots:{inject:(_,f)=>f(),register:(s,c)=>{if(s.name==='main')Page=c}}});
   ReactDOM.createRoot(document.querySelector('#root')).render(React.createElement(Page));
 },{lang,data,paths,stream,partial});
 await p.locator('.cm-code-input').waitFor();return p;
};
const tick=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
const shot=(p,name)=>p.screenshot({path:path.join(D,'extra-'+name+'.png')});
const audit=async p=>{await p.locator('.cm-mode-btn').nth(1).click();await p.locator('.cm-audit-file').first().waitFor();await tick(p)};
const layout=async lang=>{
 const p=await loaded(lang);
 try{
 await audit(p);await p.locator('.cm-audit-history-open').first().click();await p.locator('.cm-audit-doc').waitFor();
 for(const width of [720,1120])for(const embedded of [false,true])for(const height of [768,1032]){
 const outer=embedded?1540:width;
 await p.setViewportSize({width:outer,height});await p.evaluate(w=>document.querySelector('#root').style.width=w+'px',width);await tick(p);
 const m=await p.evaluate(()=>{
   const q=s=>document.querySelector(s),rect=e=>e.getBoundingClientRect();
   const wrap=q('#root'),work=q('.cm-work'),list=q('.cm-audit-file-list'),el=q('.cm-audit-file-path');
   const names=Array.from(list.querySelectorAll('.cm-audit-file-path')).map(e=>e.innerText);
   const nodes=[...list.querySelectorAll('.cm-audit-file-path')];
   const a=rect(work.children[0]),b=rect(work.children[1]);
   return {client:wrap.clientWidth,scroll:wrap.scrollWidth,work:work.clientWidth,listClient:list.clientWidth,listScroll:list.scrollWidth,pathClient:el.clientWidth,pathScroll:el.scrollWidth,columns:b.left>=a.right-1?2:b.top>=a.bottom-1?1:0,link:rect(q('.cm-audit-goto')).width>0,names:names.slice(0,2),clipped:nodes.filter(e=>e.scrollWidth>e.clientWidth+1||rect(e).right>rect(list).right+1).length};
 });
 const row={lang,width,outer,height,...m};out.layout.push(row);
 const reachable=async l=>{await l.scrollIntoViewIfNeeded();return l.evaluate(e=>{const r=e.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.width>0&&r.height>0&&!!hit&&e.contains(hit)})};
 await p.locator('.cm-audit-file').first().focus();await tick(p);
 row.focus=await p.locator('.cm-audit-file').first().evaluate((e,path)=>e.getAttribute('aria-label').includes(path)&&e.querySelector('.cm-audit-file-path').textContent===path,paths[0]);
 await p.locator('.cm-audit-question').focus();await tick(p);
 row.reach=[];
 for(const sel of ['.cm-audit-file','.cm-audit-question','.cm-audit-actions button:first-child','.cm-audit-history-open'])row.reach.push(await reachable(p.locator(sel).last()));
 if(embedded&&height===768){
   await p.evaluate(()=>{document.querySelector('.cm-audit-file-list').scrollTop=0;document.querySelector('.cm-audit-files').scrollIntoView({block:'start'})});await tick(p);await shot(p,'S19-'+lang+'-'+width)
 }
 await p.locator('.cm-audit-file').first().click();await p.locator('.cm-audit-actions .cm-btn-primary').click();const stop=p.locator('.cm-audit-actions button:first-child');
 await p.waitForFunction(()=>/Stop|Остановить/.test(document.querySelector('.cm-audit-actions button')?.textContent||''));
 row.stop=await reachable(stop);await stop.click();await p.locator('.cm-audit-actions .cm-btn-primary').waitFor();
 await p.locator('.cm-audit-history-open').first().click();await p.locator('.cm-audit-doc').waitFor();
 const checked=p.locator('.cm-audit-file[aria-checked=true]');if(await checked.count())await checked.first().click();await tick(p);
 row.pass=row.columns===(width===720?1:2)&&row.link===(width===720)&&row.client===width&&row.scroll<=width+1&&row.listScroll<=row.listClient+1&&row.clipped===0&&row.names[0].includes('alpha')&&row.names[1].includes('bravo')&&row.focus&&row.stop&&row.reach.every(Boolean);
 }
 }finally{await p.close()}
};
async function chart(lang,variant){
 const data=variant==='normal'?summaries:{'':summaryFor(variant==='single'?[rows[2]]:[{...rows[0],mentor:0},{...rows[1],mentor:null},{...rows[2],mentor:7.5,learner:9,kind:'quiz'}])};
 const p=await loaded(lang,data);const rec={lang,variant};out.chart.push(rec);
 try{
 await p.locator('.cm-tab').nth(1).click();await p.locator('.cm-chart').waitFor();await tick(p);
  const inspect=async()=>{
    const buttons=p.locator('.cm-hit,.cm-unrated-list [tabindex="0"]');
    const count=await buttons.count();const labels=await buttons.evaluateAll(a=>a.map(e=>e.getAttribute('aria-label')));
    const accessible=[];const unrated=[];
    for(let i=0;i<count;i++){
      const l=buttons.nth(i);
      const isUnrated=await l.evaluate(e=>!!e.closest('.cm-unrated-list'));
      const text=(await l.textContent()).trim();
      await p.mouse.move(1,1);await l.focus();await tick(p);
      const focused=await p.locator('.cm-chart-hover').innerText();
      const reached=await l.evaluate(e=>e.tabIndex===0&&document.activeElement===e);
      await l.blur();await tick(p);await l.hover();await tick(p);
      const hovered=await p.locator('.cm-chart-hover').innerText();
      if(isUnrated){
        // Unrated rows already show their full label; no duplicate chart tooltip.
        const ok=reached&&focused===''&&hovered===''&&labels[i]===text&&labels[i].includes('·');
        accessible.push(ok);unrated.push({label:labels[i],text,reached,focused,hovered,ok});
      }else{
        accessible.push(reached&&focused===labels[i]&&hovered===labels[i]);
      }
    }
    return {labels,accessible,unrated,points:await p.locator('.cm-chart-svg circle:not(.cm-hit)').count(),paths:await p.locator('.cm-chart-svg path').evaluateAll(a=>a.map(e=>e.getAttribute('d'))),note:await p.locator('.cm-kpi-mentor .cm-kpi-note').innerText(),empty:await p.locator('.cm-chart-empty').count()};
  };
 rec.view=await inspect();const v=rec.view;
 const checkGap=v=>v.labels.some(s=>s.includes('Gamma')&&/Без оценки|Not rated/.test(s)&&/01:32|1:32/.test(s));
 if(variant==='normal'){
   await shot(p,'S21-'+lang);await p.locator('.cm-root select[aria-label]:visible').first().selectOption({value:'Gamma'});await p.waitForFunction(()=>document.querySelectorAll('.cm-recent-row').length===1);await tick(p);
   rec.filtered=await inspect();
   rec.pass=checkGap(v)&&v.points===2&&v.labels.length===3&&v.accessible.every(Boolean)&&/2.*3/.test(v.note)&&checkGap(rec.filtered)&&rec.filtered.points===0&&rec.filtered.accessible.every(Boolean);
 }else if(variant==='single'){rec.pass=checkGap(v)&&v.points===0&&v.accessible.every(Boolean);await shot(p,'S21-single-'+lang)}
 else{rec.pass=v.labels.some(s=>s.includes('Alpha')&&/ 0\b/.test(s))&&v.labels.some(s=>s.includes('Gamma')&&/7[.,]5/.test(s)&&s.includes('9'))&&v.labels.some(s=>s.includes('Beta')&&/Без оценки|Not rated/.test(s))&&v.points===3&&v.accessible.every(Boolean)&&v.paths.every(d=>!d.includes('L'))}
 }finally{await p.close()}
}
async function partial(lang){
 const p=await loaded(lang,summaries,true);const rec={lang};out.partial.push(rec);
 try{
 await audit(p);await p.locator('.cm-audit-file').first().click();await p.locator('.cm-audit-actions .cm-btn-primary').click();
 await p.locator('.cm-audit-memo').first().waitFor();
 const texts=await p.locator('.cm-audit-memo pre').allTextContents();
 rec.lengths=texts.map(x=>x.length);rec.retained=await p.locator('.cm-audit-file[aria-checked=true]').count();
 const memo=p.locator('.cm-audit-memo').first();await memo.locator('summary').click();await memo.locator('summary').click();
 await memo.locator('button').evaluate(e=>e.click());await p.locator('#cm-audit-result .cm-result-actions .cm-btn-primary').last().evaluate(e=>e.click());await tick(p);
 rec.copies=await p.evaluate(()=>window.copies.map(x=>x.length));
 rec.copiedAll=await p.evaluate(t=>window.copies.length===2&&window.copies[0]===t[0]&&t.every(m=>window.copies[1].includes(m)),texts);
 rec.pass=rec.retained===1&&texts.length===6&&texts.every((x,i)=>x===String(i+1).repeat(18000))&&rec.copiedAll;
 }finally{await p.close()}
}
async function spaces(lang,width){
  const p=await loaded(lang);
  try{
    await p.setViewportSize({width,height:768});await audit(p);
    const read=()=>p.evaluate(()=>Array.from(document.querySelectorAll('.cm-audit-file-path')).slice(2,4).map(el=>{
      const r=document.createRange(),offset=el.textContent.indexOf('main.js');
      r.setStart(el.firstChild,offset);r.setEnd(el.firstChild,offset+1);
      const item=el.closest('.cm-audit-file');
      return {title:el.title,text:el.innerText,x:r.getBoundingClientRect().left,whiteSpace:getComputedStyle(el).whiteSpace,aria:item?item.getAttribute('aria-label')||'':'',clientWidth:el.clientWidth,scrollWidth:el.scrollWidth};
    }));
    const before=await read();
    await p.locator('.cm-audit-file').nth(2).focus();await tick(p);
    const full=await read();
    const stockOk=a=>a[0].title===' main.js'&&a[1].title==='main.js'&&a[0].x>a[1].x&&a[0].text===' main.js'&&a[1].text==='main.js'&&a[0].aria.includes(' main.js')&&a[1].aria.includes('main.js');
    const passedStock=stockOk(before)&&stockOk(full);
    // Optional diagnostic only: compare with the old test style injection, never used for pass.
    await p.addStyleTag({content:'.cm-audit-file-path{white-space:pre-wrap;overflow-wrap:anywhere;text-overflow:clip;overflow:visible;}'});
    await tick(p);
    const afterStyle=await read();
    out.spaces.push({lang,width,before,full,afterStyle,passedStock,passedWithStyle:stockOk(afterStyle)});
  }finally{await p.close()}
}
try{
 for(const lang of ['ru','en']){
   for(const [id,fn] of [['S19',()=>layout(lang)],['R2',()=>partial(lang)],...['normal','single','mixed'].map(v=>['S21-'+v,()=>chart(lang,v)])]){
     try{await fn()}catch(e){out.errors.push([lang,id,e.message.slice(0,300)])}
   }
  }
  for(const lang of ['ru','en'])for(const w of [720,1120])await spaces(lang,w);
}finally{await browser.close()}
console.log('layout',out.layout.length,out.layout.filter(x=>x.pass).length,'spaces',out.spaces.length,out.spaces.filter(x=>x.passedStock).length);
console.log('chart',out.chart.map(x=>[x.lang,x.variant,x.pass]),'partial',out.partial,'errors',out.errors);
await write('extra-results.json',out);
if(out.errors.length||out.chart.length!==6||out.layout.length!==16||out.partial.length!==2||out.spaces.length!==4||[...out.layout,...out.partial,...out.chart].some(x=>!x.pass)||out.spaces.some(x=>!x.passedStock))process.exitCode=1;
