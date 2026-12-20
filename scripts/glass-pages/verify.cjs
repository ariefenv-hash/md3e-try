/** 本地验证：模拟 gh-pages 站点 /glass-lab/ 子路径，检查布局与原版同构、试吃台可用 */
const http=require('http'),fs=require('fs'),path=require('path');
const {chromium}=require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const ROOT='/tmp/md3e_pages';
const s=http.createServer((q,r)=>{
  // 与线上 https://<user>.github.io/md3e-try/... 同构：服务根映射到 /md3e-try/ 前缀，
  // 保证 /fonts/... 这类根绝对路径会像线上一样 404，相对化修复才能被验出。
  const rel=decodeURIComponent(q.url.split('?')[0]).replace(/^\/md3e-try\//,'');
  const f=path.join(ROOT,rel);
  const p=fs.existsSync(f)&&fs.statSync(f).isDirectory()?path.join(f,'index.html'):f;
  if(!fs.existsSync(p)){r.writeHead(404);r.end();return;}
  const t=p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.ttf')?'font/ttf':'text/html';
  r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(p));
});
(async()=>{await new Promise(x=>s.listen(5421,'127.0.0.1',x));
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const p=await b.newPage({viewport:{width:1280,height:900},deviceScaleFactor:2});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route(/fontsapi|googleapis|gstatic|jsdelivr/,(r)=>r.fulfill({status:200,contentType:'text/css',body:''}));
await p.goto('http://127.0.0.1:5421/md3e-try/glass-lab/',{waitUntil:'networkidle'});
await p.waitForFunction(()=>!!document.querySelector('[data-glass-pages]'),null,{timeout:20000});
await p.waitForTimeout(700);
const r=await p.evaluate(()=>({
  title:document.title,
  header:!!document.querySelector('header.sticky'),
  wordmark:document.querySelector('header a')?.textContent?.trim(),
  nav:[...document.querySelectorAll('nav a')].map(a=>a.textContent?.trim()),
  main:document.querySelector('main')?.className,
  h1:document.querySelector('h1')?.textContent?.trim(),
  sections:[...document.querySelectorAll('main section')].map(x=>x.id),
  footerCols:document.querySelectorAll('footer .lg\\:grid-cols-4 > div').length,
  tasting:!!document.querySelector('[data-tasting-root]'),
  sliders:document.querySelectorAll('[data-tasting-slider]').length,
  modes:document.querySelectorAll('[data-tasting-mode]').length,
  variants:document.querySelectorAll('[data-tasting-variant] [data-tasting-option]').length,
  glassHosts:document.querySelectorAll('[data-md3e-glass]').length,
  nativeRange:document.querySelectorAll('input[type="range"]').length,
  nativeSelect:document.querySelectorAll('select').length,
  componentSliders:document.querySelectorAll('[data-tasting-slider] [data-md3e-glass="AospExpressiveSlider"]').length,
  defaultButtons:[...document.querySelectorAll('[data-tasting-bar] button')].filter(b=>getComputedStyle(b).appearance!=='none').length,
  restBF:[...document.querySelectorAll('[data-md3e-glass-layer]')].filter(e=>getComputedStyle(e).backdropFilter!=='none').length,
  filterDom:document.querySelectorAll('#md3e-liquid-glass-registry filter').length,
  unifiedNav:[...document.querySelectorAll('nav a')].filter(a=>a.getAttribute('href')==='../liquid-glass-lab/').length,
  unifiedCta:document.querySelector('[data-pages-unified]')?.getAttribute('href'),
  unifiedSection:!!document.querySelector('#unified'),
  debug:window.__glassProbe?window.__glassProbe:undefined,
}));
console.log(JSON.stringify(r,null,1));
// 浅色首屏预览（与原版布局同构对照）
await p.screenshot({path:'/data/workspace/glass-pages-preview-light.png',fullPage:false});
// 深色按钮
await p.click('[data-pages-dark]');await p.waitForTimeout(300);
const dark=await p.evaluate(()=>({cls:document.documentElement.classList.contains('dark'),tasting:window.__tasting?.state?.().dark}));
console.log('dark:',JSON.stringify(dark));
await p.screenshot({path:'/data/workspace/glass-pages-preview.png',fullPage:false});
console.log('JS 错误:',errs.length,errs.slice(0,2));

// 合并后的统一实验室子路径：真 Chrome 加载与资源检查
const p2=await b.newPage({viewport:{width:1280,height:900}});
const e2=[],failed=[],http4xx=[];p2.on('pageerror',e=>e2.push(e.message));
p2.on('response',r=>{if(r.status()>=400)http4xx.push(r.status()+' '+r.url())});
p2.on('requestfailed',q=>failed.push(q.url()));
await p2.route(/fontsapi|googleapis|gstatic|jsdelivr/,(q)=>q.fulfill({status:200,contentType:'text/css',body:''}));
await p2.goto('http://127.0.0.1:5421/md3e-try/liquid-glass-lab/',{waitUntil:'networkidle'});
await p2.waitForFunction(()=>document.querySelector('header')&&document.body.innerText.length>200,null,{timeout:20000});
await p2.waitForTimeout(600);
const u=await p2.evaluate(()=>({
  title:document.title,
  h1:document.querySelector('h1')?.textContent?.trim().slice(0,80),
  header:!!document.querySelector('header.sticky'),
  nav:document.querySelectorAll('nav a').length,
  sections:document.querySelectorAll('section').length,
  wallpapers:document.querySelectorAll('img[src*="wallpaper"]').length,
  hasStage:!!document.querySelector('#stage'),
  text:document.body.innerText.length,
}));
console.log('统一实验室:',JSON.stringify(u));
console.log('统一实验室 JS 错误:',e2.length,e2.slice(0,2),'请求失败:',failed.length,failed.slice(0,3),'HTTP>=400:',http4xx.length,http4xx.slice(0,3));
await p2.screenshot({path:'/data/workspace/liquid-glass-lab-preview.png',fullPage:false});
await b.close();s.close();
if(errs.length||!r.tasting||r.sliders!==3||r.modes!==3||r.variants!==10||r.restBF!==0||r.filterDom>7||
   r.nativeRange||r.nativeSelect||r.componentSliders!==3||r.defaultButtons||
   r.unifiedNav!==1||r.unifiedCta!=='../liquid-glass-lab/'||!r.unifiedSection||
   e2.length||failed.length||http4xx.length||!u.header||!u.hasStage)process.exit(1);
})().catch(e=>{console.error('FATAL',e);s.close();process.exit(1)});
