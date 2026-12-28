const {chromium}=require('playwright');const fs=require('fs');const {PDFDocument}=require('pdf-lib');const http=require('http');const {d1}=require('./cf_env.cjs');
const PUB='/home/user/sistem-opr-sk-lb-johnson/cloudflare/public/',NM='/home/user/t/node_modules/';
const cdn={'react.production.min.js':NM+'react/umd/react.production.min.js','react-dom.production.min.js':NM+'react-dom/umd/react-dom.production.min.js','htm.umd.js':NM+'htm/dist/htm.umd.js','html2canvas.min.js':NM+'html2canvas/dist/html2canvas.min.js','jspdf.umd.min.js':NM+'jspdf/dist/jspdf.umd.min.js'};
const ok=(c,m)=>{console.log((c?'LULUS  ':'GAGAL  ')+m);if(!c)process.exitCode=1};
(async()=>{
 const {execSync}=require('child_process');execSync('cp /home/user/sistem-opr-sk-lb-johnson/cloudflare/src/worker.js /home/user/t/fn.mjs');
 const W=(await import('/home/user/t/fn.mjs?'+Date.now())).default;const onRequestPost=({request,env,params})=>W.fetch(request,{...env,ASSETS:{fetch:async()=>new Response('x')}});
 const D=d1();const env={DB:D,KOD_SEKOLAH:'Johnson2026',ADMIN_PIN:'pin-99'};
 const srv=http.createServer(async(q,r)=>{const u=new URL(q.url,'http://x');
  if(q.method==='POST'&&u.pathname.startsWith('/api/')){const chunks=[];for await(const c of q)chunks.push(c);const res=await onRequestPost({request:new Request('http://x'+q.url,{method:'POST',headers:{'x-kod':q.headers['x-kod']||'','x-dev':q.headers['x-dev']||'','x-admin':q.headers['x-admin']||'','cf-connecting-ip':'1.2.3.4'},body:Buffer.concat(chunks)}),env,params:{fn:u.pathname.slice(5)}});r.writeHead(res.status,{'content-type':'application/json'});return r.end(await res.text())}
  const f=PUB+(u.pathname==='/'?'index.html':u.pathname.slice(1));if(!fs.existsSync(f)){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':f.endsWith('.css')?'text/css':f.endsWith('.js')?'text/javascript':f.endsWith('.png')?'image/png':'text/html'});r.end(fs.readFileSync(f))});
 await new Promise(r=>srv.listen(8799,r));
 const b=await chromium.launch();
 const mkp=async(mode)=>{const c=await b.newContext({viewport:{width:1100,height:900}});const p=await c.newPage();p.errs=[];
  p.on('pageerror',e=>p.errs.push('PAGEERR '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load|net::ERR/.test(m.text()))p.errs.push('CONSOLE '+m.text())});
   let pdf=null;await p.exposeFunction('capturePdf',x=>{pdf=Buffer.from(x,'base64')});p.getPdf=()=>pdf;
   await p.addInitScript(()=>{const o=URL.createObjectURL;const bl=new Map();URL.createObjectURL=b=>{const u=o.call(URL,b);bl.set(u,b);return u};HTMLAnchorElement.prototype.click=function(){const b=bl.get(this.href);if(b&&this.download){const fr=new FileReader();fr.onload=()=>window.capturePdf(fr.result.split(',')[1]);fr.readAsDataURL(b)}}});
   await p.route('**/*',r=>{const u=new URL(r.request().url());const f=u.pathname.split('/').pop();if(u.host==='localhost:8799')return r.continue();if(cdn[f])return r.fulfill({path:cdn[f],contentType:'text/javascript'});r.abort()});
  await p.goto('http://localhost:8799/#dashboard');
  if(mode==='guru'||mode==='admin'||mode==='salah'){await p.waitForSelector('#fb-kod');await p.fill('#fb-kod',mode==='salah'?'tak-betul':'johnson2026');await p.click('#fb-masuk');
   if(mode==='admin'){await p.waitForSelector('.top');p.once('dialog',d=>d.accept('pin-99'));await p.click('#fb-pin');await p.waitForSelector('.fb-pill:has-text("Pentadbir")')}}
  return p};
 // panel tetapan kod
 const a=await mkp('admin');await a.waitForSelector('.top');
 await a.click('#fb-tk');await a.waitForSelector('.fb-panel:has-text("Tetapan kod")');
 await a.waitForSelector('#fb-st:has-text("nilai asal Cloudflare")');ok(true,'panel dibuka, sumber nilai dipaparkan');
 a.on('dialog',d=>d.accept());
 await a.fill('#fb-nk','abc');await a.click('#fb-sk');await a.waitForSelector('#fb-te:has-text("6 aksara")');ok(true,'terlalu pendek ditolak dengan mesej jelas');
 await a.fill('#fb-nk','Johnson2027');await a.click('#fb-sk');await a.waitForSelector('#fb-ok:has-text("Kod guru ditukar")');ok(true,'kod guru ditukar');
 await a.waitForSelector('#fb-st:has-text("ditetapkan dalam sistem")');ok(true,'status bertukar kepada ditetapkan dalam sistem');
 await a.fill('#fb-np','PinBaharu#88');await a.click('#fb-sp');await a.waitForSelector('#fb-ok:has-text("PIN pentadbir ditukar")');ok(true,'PIN pentadbir ditukar');
 await a.click('#fb-tt');
 // admin masih boleh teruskan tanpa log masuk semula
 await a.reload();await a.waitForSelector('.top');ok(await a.locator('.fb-pill:has-text("Pentadbir")').count()===1,'admin kekal masuk selepas muat semula dengan nilai baharu');
 // guru dengan kod lama disekat, kod baharu masuk
 const g1=await b.newContext({viewport:{width:1100,height:900}});const gp=await g1.newPage();
 await gp.route('**/*',r=>{const u=new URL(r.request().url());const f=u.pathname.split('/').pop();if(u.host==='localhost:8799')return r.continue();if(cdn[f])return r.fulfill({path:cdn[f],contentType:'text/javascript'});r.abort()});
 await gp.goto('http://localhost:8799/');await gp.waitForSelector('#fb-kod');await gp.fill('#fb-kod','johnson2026');await gp.click('#fb-masuk');
 await gp.waitForSelector('.fb-err:has-text("tidak betul")');ok(true,'kod lama ditolak');
 await gp.fill('#fb-kod','johnson2027');await gp.click('#fb-masuk');await gp.waitForSelector('.top');ok(true,'kod baharu diterima');
 ok(await gp.locator('#fb-tk').count()===0,'guru tidak nampak butang Tetapan kod');
 const errs=[...a.errs];console.log('ralat konsol:',errs.length?errs:'tiada');if(errs.length)process.exitCode=1;
 srv.close();await b.close();
})();
