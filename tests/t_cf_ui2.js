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
 // kod salah
 const o=await mkp('salah');await o.waitForSelector('.fb-err:has-text("tidak betul")');ok(await o.locator('.top').count()===0&&await o.locator('#fb-kod').count()===1,'kod salah ditolak, minta semula');
 // admin
 const a=await mkp('admin');await a.waitForSelector('.top');
 ok(await a.locator('.fb-pill:has-text("Pentadbir")').count()===1,'admin masuk dengan PIN');
 ok(await a.locator('text=PENGURUSAN KATEGORI').count()===1,'admin nampak pengurusan');
 // guru
 const t=await mkp('guru');await t.waitForSelector('.top');
 ok(await t.locator('text=PENGURUSAN KATEGORI').count()===0&&await t.locator('.fb-pill:has-text("Guru")').count()===1,'guru tak nampak alat admin');
 await t.goto('http://localhost:8799/#daftar');await t.reload();await t.waitForSelector('text=Daftar OPR Baharu');await t.waitForTimeout(500);
 await t.fill('input[maxlength="120"]','Program Drive Ujian');
 await t.locator('select').nth(0).selectOption('Bengkel / Kursus');await t.locator('select').nth(1).selectOption('Kurikulum');
 await t.fill('input[maxlength="100"] >> nth=0','Dewan');await t.fill('input[type=number] >> nth=0','100');await t.fill('input[type=number] >> nth=1','85');
 const ta=t.locator('textarea');for(let i=0;i<3;i++)await ta.nth(i).fill('Ulasan '+(i+1));
 const fi=t.locator('input[type=file]');for(let i=0;i<4;i++)await fi.nth(i).setInputFiles('/home/user/t/foto'+(i+1)+(i%2?'.png':'.jpg'));
 await t.waitForTimeout(1500);
 await t.locator('.card:has(h3:text("Pengesahan")) input').nth(0).fill('Cikgu Guru, Guru Panitia');
 await t.locator('.sigpad canvas').scrollIntoViewIfNeeded();const bb=await t.locator('.sigpad canvas').boundingBox();await t.mouse.move(bb.x+40,bb.y+bb.height*.6);await t.mouse.down();for(let i=0;i<20;i++)await t.mouse.move(bb.x+40+i*12,bb.y+bb.height*(.5+.25*Math.sin(i/2)),{steps:2});await t.mouse.up();await t.click('text=Simpan tandatangan');
 await t.click('text=JANA OPR');await t.waitForSelector('.ov .rp');await t.waitForTimeout(800);
 await t.click('.ov >> text=Simpan OPR');await t.waitForSelector('text=OPR berjaya disimpan',{timeout:30000});await t.waitForSelector('.pv-wrap');ok(true,'guru simpan OPR + 4 gambar + tandatangan');
 ok(D.db.prepare('SELECT COUNT(*) n FROM foto').get().n===4,'4 gambar dalam D1');
 await t.waitForTimeout(1500);
 const imgs=await t.evaluate(()=>[...document.querySelectorAll('.foto-img')].map(i=>i.complete&&i.naturalWidth>0));console.log('   imej dimuat:',imgs.join());ok(imgs.length>0&&imgs.every(Boolean),'gambar dari D1 dipaparkan');
 // PDF
 await t.click('text=Muat turun PDF');await t.waitForFunction(()=>true);for(let i=0;i<40&&!t.getPdf();i++)await t.waitForTimeout(500);

 ok((await t.locator('.rp-sign b').first().innerText())==='Cikgu Guru','nama sahaja pada baris pertama');ok((await t.locator('.rp-sign .jw').first().innerText())==='Guru Panitia','jawatan pada baris kedua');ok(await t.locator('.rp-sign > div').nth(1).locator('.jw').count()===0,'penyemak tanpa jawatan: tiada baris kosong');ok(await t.locator('.rp-sign small:has-text("Tarikh")').count()>=1,'baris Tarikh dikekalkan');
await t.locator('.rp-sign').first().screenshot({path:'/tmp/sign.png'}).catch(e=>console.log('shot',e.message)); const pdf=t.getPdf();ok(!!pdf,'PDF dimuat turun');if(pdf){const d=await PDFDocument.load(pdf);ok(d.getPageCount()===1,'PDF satu muka surat');fs.writeFileSync('drive.pdf',pdf)}
 // padam ditolak untuk admin lain? admin nampak rekod guru, kongsi
 await a.waitForTimeout(100);await a.reload();await a.waitForSelector('.top');await a.goto('http://localhost:8799/#rekod');await a.reload();await a.waitForSelector('.rec');ok(await a.locator('.rec:has-text("Program Drive Ujian")').count()===1,'admin nampak rekod guru (data dikongsi)');
 // pengurusan pilihan: tambah baharu oleh guru
 await t.goto('http://localhost:8799/#daftar');await t.reload();await t.waitForSelector('text=Daftar OPR Baharu');await t.waitForTimeout(500);
 await t.locator('select').nth(0).selectOption({label:'+ Tambah baharu...'});
 const inp=t.locator('input[placeholder*="baharu" i]').first();if(await inp.count()){await inp.fill('Kategori Drive Baru');await t.click('text=Tambah >> nth=0');await t.waitForTimeout(800)}
 await a.goto('http://localhost:8799/#dashboard');await a.reload();await a.waitForSelector('.top');await a.click('text=PENGURUSAN KATEGORI');await a.waitForSelector('.urus-row:has-text("Kategori Drive Baru")',{state:'attached'});ok(true,'pilihan baharu guru muncul di pengurusan admin');
 // semakan
 await t.goto('http://localhost:8799/#semakan');await t.reload();await t.waitForSelector('text=Belum disemak (1)');ok(true,'tab Semakan: 1 laporan belum disemak');
 ok(await t.locator('.nav button:has-text("Semakan")').count()===1,'tab Semakan ada dalam menu guru');
 await a.goto('http://localhost:8799/#semakan');await a.reload();await a.waitForSelector('.rec:has-text("Program Drive Ujian")');ok(true,'pentadbir nampak laporan dalam Semakan');
 await a.click('text=Buka dan tandatangan');await a.waitForSelector('text=Tandatangan semakan');await a.click('button:has-text("Tandatangan semakan")');await a.waitForSelector('.sigpad canvas');await a.fill('input[maxlength="100"]','En. Penyemak, GPK');
 await a.locator('.sigpad canvas').scrollIntoViewIfNeeded();const bs=await a.locator('.sigpad canvas').boundingBox();await a.mouse.move(bs.x+30,bs.y+bs.height*.6);await a.mouse.down();for(let i=0;i<15;i++)await a.mouse.move(bs.x+30+i*10,bs.y+bs.height*(.5+.2*Math.sin(i/2)),{steps:2});await a.mouse.up();await a.click('text=Sahkan tandatangan');await a.click('text=Simpan semakan');await a.waitForSelector('text=Tandatangan semakan disimpan');
 await a.goto('http://localhost:8799/#semakan');await a.reload();await a.waitForSelector('text=Sudah disemak (1)');ok(await a.locator('text=Belum disemak (0)').count()===1,'selepas ditandatangan: Belum 0, Sudah 1');
 await a.click('text=Sudah disemak');await a.waitForSelector('.rec:has-text("Disemak oleh: En. Penyemak")');ok(true,'tab Sudah disemak menunjukkan penyemak');
 const errs=[...o.errs,...a.errs,...t.errs];console.log('ralat konsol:',errs.length?errs:'tiada');if(errs.length)process.exitCode=1;
 await t.screenshot({path:'drive-guru.png'});srv.close();await b.close();
})();
