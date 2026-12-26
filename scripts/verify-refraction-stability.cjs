/**
 * verify-refraction-stability —— 「旁边折射突然卡没」回归验证（真 Chrome）
 * 用法：node scripts/verify-refraction-stability.cjs [siteDir]
 * A 相邻控件快速 hover（<80ms 静默期）/ B 按压松手回落 / C cap 满 LRU 驱逐
 */
const http=require('http'),fs=require('fs'),path=require('path');
const {chromium}=require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const ROOT = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const MIME={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2'};
const s=http.createServer((q,r)=>{
  const rel=decodeURIComponent(q.url.split('?')[0]).replace(/^\/md3e-try\/liquid-glass-lab\/?/,'');
  const f=path.join(ROOT,rel||'index.html');
  const p=fs.existsSync(f)&&fs.statSync(f).isDirectory()?path.join(f,'index.html'):f;
  if(!fs.existsSync(p)){r.writeHead(404);r.end();return;}
  r.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'});r.end(fs.readFileSync(p));
});
const state=(els)=>els.map(e=>{const v=getComputedStyle(e).backdropFilter;return v.includes('url(')?'URL':(v.includes('blur')?'blur':'none')});
(async()=>{
await new Promise(x=>s.listen(5452,'127.0.0.1',x));
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage({viewport:{width:1440,height:900}});
const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));
await p.goto('http://127.0.0.1:5452/md3e-try/liquid-glass-lab/',{waitUntil:'networkidle'});
await p.waitForTimeout(1200);
const results=[];
const A=await p.evaluate(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const els=[...document.querySelectorAll('[style*="--md3e-control-glass"]')].filter(e=>e.getBoundingClientRect().width>20);
  const f=document.querySelector('[data-md3e-control-glass-field]');
  const bf=()=>els.slice(0,6).map(e=>{const v=getComputedStyle(e).backdropFilter;return v.includes('url(')?'URL':(v.includes('blur')?'blur':'none')});
  const ev=(el,t,rel)=>el.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerType:'mouse',pointerId:1,isPrimary:true,relatedTarget:rel||null,clientX:100,clientY:100}));
  const log=[];
  for(let k=0;k<Math.min(6,els.length);k++){const prev=els[k-1];if(prev)ev(prev,'pointerout',els[k]);ev(els[k],'pointerover',prev);await sleep(30);log.push({step:'hover'+k,bf:bf(),active:f?.getAttribute('data-md3e-control-glass-active'),quality:f?.getAttribute('data-md3e-control-glass-quality')});}
  await sleep(1000);log.push({step:'settle1000',bf:bf(),active:f?.getAttribute('data-md3e-control-glass-active'),quality:f?.getAttribute('data-md3e-control-glass-quality')});
  return log;
});
console.log('场景A:');A.forEach(x=>console.log(' ',JSON.stringify(x)));
results.push(['A 停驻控件最终有折射',A.at(-1).bf[5]==='URL'||A.at(-1).bf[4]==='URL']);
results.push(['A 无 none 残留',A.every(x=>!x.bf.includes('none'))]);

const B=await p.evaluate(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const els=[...document.querySelectorAll('[style*="--md3e-control-glass"]')].filter(e=>e.getBoundingClientRect().width>20);
  const el=els[0],other=els[1];
  const ev=(t,x,y)=>el.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerType:'mouse',pointerId:1,isPrimary:true,buttons:t==='pointermove'?1:0,clientX:x,clientY:y}));
  const bf=e=>{const v=getComputedStyle(e).backdropFilter;return v.includes('url(')?'URL':(v.includes('blur')?'blur':'none')};
  const log=[];const push=t=>log.push({t,self:bf(el),other:bf(other)});
  other.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse',pointerId:2,isPrimary:true,clientX:100,clientY:100}));
  await sleep(150);push('other-hovered');
  ev('pointerover',100,100);ev('pointerdown',100,100);await sleep(100);push('pressed');
  ev('pointerup',100,100);await sleep(150);push('up+150');await sleep(800);push('up+950');
  return log;
});
console.log('场景B:');B.forEach(x=>console.log(' ',JSON.stringify(x)));
results.push(['B 松手回落 blur 而非 none',B.at(-1).self==='blur'||B.at(-1).self==='URL']);
results.push(['B 旁边控件全程稳定',B.every(x=>x.other!=='none')]);

// 场景 C：cap 占满后 hover 第 4 个，验证 LRU 驱逐
const C=await p.evaluate(async()=>{
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const els=[...document.querySelectorAll('[style*="--md3e-control-glass"]')].filter(e=>e.getBoundingClientRect().width>20);
  const f=document.querySelector('[data-md3e-control-glass-field]');
  const log=[];const bf=()=>els.slice(0,7).map(e=>{const v=getComputedStyle(e).backdropFilter;return v.includes('url(')?'URL':(v.includes('blur')?'blur':'none')});
  for(let k=0;k<7;k++){els[k].dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse',pointerId:10+k,isPrimary:true,clientX:100,clientY:100}));await sleep(110);log.push({step:'over'+k,bf:bf(),active:f?.getAttribute('data-md3e-control-glass-active')});}
  await sleep(400);log.push({step:'settle',bf:bf(),active:f?.getAttribute('data-md3e-control-glass-active')});
  return log;
});
console.log('场景C:');C.forEach(x=>console.log(' ',JSON.stringify(x)));
results.push(['C cap 始终 ≤3',C.every(x=>Number(x.active)<=3)]);
results.push(['C 无 none 残留',C.every(x=>!x.bf.includes('none'))]);
results.push(['C 最后控件拿到折射',C.at(-1).bf[6]==='URL']);
console.log('\n判据:');results.forEach(([n,v])=>console.log(v?'✅':'❌',n));
console.log('JS 错误',errs.length,errs.slice(0,3));
await p.screenshot({path:'/data/workspace/refraction-stability-preview.png',fullPage:false});
await b.close();s.close();
if(results.some(x=>!x[1])||errs.length)process.exit(1);
})().catch(e=>{console.error('FATAL',e);s.close();process.exit(1)});
