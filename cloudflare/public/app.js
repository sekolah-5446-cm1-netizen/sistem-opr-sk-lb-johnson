"use strict";
const {useState,useEffect,useRef,useMemo,useLayoutEffect,useCallback}=React;
const html=htm.bind(React.createElement);

/* ================= pemalar & pembantu ================= */
const KATEGORI=["Bengkel / Kursus","Pertandingan","Sambutan / Perayaan","Lawatan","Mesyuarat / Taklimat","Khidmat Komuniti","Lain-lain"];
const BIDANG=["Kurikulum","Kokurikulum","Hal Ehwal Murid (HEM)","Pentadbiran","Pembangunan Profesionalisme Guru","Lain-lain"];
const KEWANGAN=["Tiada kos","Peruntukan Sekolah","Peruntukan Panitia / Unit","PIBG","Sumbangan / Penaja","Kerajaan / PPD / JPN"];
const MAXTEKS=600;
const FOTO_RATIO=4/3;
const OptCtx=React.createContext({kategori:KATEGORI,bidang:BIDANG,kategoriSemua:KATEGORI,bidangSemua:BIDANG,detail:{kategori:[],bidang:[]},add:async v=>v,ubahStatus:async()=>false,admin:false});
const hashStr=s=>{let h=5381;for(const c of String(s))h=((h<<5)+h+c.charCodeAt(0))|0;return (h>>>0).toString(36)};
/* butiran satu senarai pilihan: lalai + tambahan guru + nilai dalam rekod lama, ditolak status (arkib/padam) dalam "tetapan" */
function kiraPilihan(base,jenis,rows,pil,tet){
  const used={};rows.forEach(r=>{const v=r[jenis];if(v)used[v]=(used[v]||0)+1});
  const tambahan=pil.filter(p=>p.jenis===jenis).map(p=>p.nilai);
  const lain=[...new Set([...tambahan,...Object.keys(used)])].filter(v=>v&&!base.includes(v)).sort((a,b)=>a.localeCompare(b));
  return [...base,...lain].map(n=>{
    const t=tet.find(x=>x.jenis===jenis&&x.nilai===n);
    return{nilai:n,status:t?t.status:"aktif",tetId:t?t.id:null,used:used[n]||0,asal:base.includes(n)?"Lalai":tambahan.includes(n)?"Tambahan":"Dari rekod lama"};
  });
}
const mergeOpts=(base,vals)=>[...base,...[...new Set(vals.filter(Boolean))].filter(v=>!base.includes(v)).sort((a,b)=>a.localeCompare(b))];

const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};
const fmtIso=iso=>{if(!iso)return"";const[p,q,r]=iso.split("-");return `${r}/${q}/${p}`};
const fmtMs=ms=>{if(!ms)return"";const d=new Date(ms);return `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}/${d.getFullYear()}`};
const fmtRange=(a,b)=>!a?"":(!b||a===b)?fmtIso(a):`${fmtIso(a)} - ${fmtIso(b)}`;
const pct=(t,h)=>{t=Number(t);h=Number(h);if(!t||t<=0||isNaN(h))return null;return Math.round(h/t*1000)/10};
const newId=()=>"o"+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const slug=s=>String(s||"opr").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40)||"opr";
const blankForm=()=>{let n="",j="";try{n=localStorage.getItem("opr_nama")||""}catch{}return{nama:"",kategori:"",bidang:"",mula:today(),tamat:today(),masa:"",tempat:"",anjuran:"",sasaran:"",kewangan:"",target:"",hadir:"",kekuatan:"",kelemahan:"",cadangan:"",disediakan:n,disemak:"",sigA:null,sigB:null}};
const blankSlots=()=>[0,1,2,3].map(()=>({id:null,kapsyen:"",file:null,orig:null,preview:null,fx:50,fy:50}));
// mod Claude Artifact: /_blob/ID. Mod Firebase: window.OPR_BLOB(id) memulangkan "fs:ID" yang dimuat oleh FotoBox.
const blobUrl=id=>window.OPR_BLOB?window.OPR_BLOB(id):"/_blob/"+id;
const slotSrc=s=>s.preview||(s.id?blobUrl(s.id):null);
const numPos=v=>{v=Number(v);return isNaN(v)?50:Math.max(0,Math.min(100,v))};

function parseHash(){
  const h=(location.hash||"").replace("#","")||"dashboard";
  if(h.startsWith("lihat-"))return{view:"lihat",id:h.slice(6)};
  if(h.startsWith("edit-"))return{view:"daftar",id:h.slice(5)};
  if(["dashboard","daftar","rekod","semakan"].includes(h))return{view:h,id:null};
  return{view:"dashboard",id:null};
}
const go=h=>{location.hash=h};

function muatGambar(file){
  return new Promise((res,rej)=>{const url=URL.createObjectURL(file),im=new Image();
    im.onload=()=>{URL.revokeObjectURL(url);res(im)};im.onerror=()=>{URL.revokeObjectURL(url);rej(new Error("Gambar tidak dapat dibaca"))};im.src=url});
}
function tetingkapTerbaik(prof,win){
  const n=prof.length;win=Math.max(1,Math.min(win,n));
  let sum=0;for(let i=0;i<win;i++)sum+=prof[i];
  let best=-1,bi=0;
  for(let s=0;s+win<=n;s++){
    if(s>0)sum+=prof[s+win-1]-prof[s-1];
    const c=(s+win/2)/n,v=sum*(1-0.3*Math.abs(c-0.5)*2);
    if(v>best){best=v;bi=s}
  }
  return bi;
}
function fokusAuto(im,ratio){
  const w=im.naturalWidth,h=im.naturalHeight;
  if(Math.abs(w/h-ratio)<0.02)return{fx:50,fy:50};
  const k=96/Math.max(w,h),sw=Math.max(8,Math.round(w*k)),sh=Math.max(8,Math.round(h*k));
  const c=document.createElement("canvas");c.width=sw;c.height=sh;
  const x=c.getContext("2d",{willReadFrequently:true});x.drawImage(im,0,0,sw,sh);
  const d=x.getImageData(0,0,sw,sh).data,L=new Float32Array(sw*sh);
  for(let i=0;i<sw*sh;i++)L[i]=0.299*d[i*4]+0.587*d[i*4+1]+0.114*d[i*4+2];
  const g=(px,py)=>Math.abs(L[py*sw+px]-L[py*sw+Math.min(sw-1,px+1)])+Math.abs(L[py*sw+px]-L[Math.min(sh-1,py+1)*sw+px]);
  if(w/h>ratio){ // lebih lebar daripada 4:3: sebahagian kiri/kanan tersembunyi
    const win=Math.round(sh*ratio),prof=new Float32Array(sw);
    for(let px=0;px<sw;px++)for(let py=0;py<sh;py++)prof[px]+=g(px,py);
    const bi=tetingkapTerbaik(prof,win),room=sw-win;return{fx:room>0?Math.round(bi/room*100):50,fy:50};
  }
  const win=Math.round(sw/ratio),prof=new Float32Array(sh); // lebih tinggi: atas/bawah tersembunyi
  for(let py=0;py<sh;py++)for(let px=0;px<sw;px++)prof[py]+=g(px,py);
  const bi=tetingkapTerbaik(prof,win),room=sh-win;return{fx:50,fy:room>0?Math.round(bi/room*100):50};
}
function baikiCahaya(ctx,W,H){
  const img=ctx.getImageData(0,0,W,H),d=img.data,hist=new Uint32Array(256);
  for(let i=0;i<d.length;i+=4)hist[Math.round(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2])]++;
  const tot=W*H;let acc=0,lo=0,hi=255;
  for(let i=0;i<256;i++){acc+=hist[i];if(acc>=tot*0.01){lo=i;break}}
  acc=0;for(let i=255;i>=0;i--){acc+=hist[i];if(acc>=tot*0.01){hi=i;break}}
  lo=Math.min(lo,40);hi=Math.max(hi,190);
  const sc=Math.min(1.35,255/Math.max(1,hi-lo));
  for(let i=0;i<d.length;i+=4){
    let r=(d[i]-lo)*sc,g=(d[i+1]-lo)*sc,b=(d[i+2]-lo)*sc;
    const y=0.299*r+0.587*g+0.114*b;r=y+(r-y)*1.1;g=y+(g-y)*1.1;b=y+(b-y)*1.1;
    d[i]=r<0?0:r>255?255:r;d[i+1]=g<0?0:g>255?255:g;d[i+2]=b<0?0:b>255?255:b;
  }
  ctx.putImageData(img,0,0);
}
async function prosesFoto(file,auto){
  // Fail asal pengguna TIDAK diubah. Salinan penuh (tanpa potongan) dikecilkan untuk simpanan.
  const im=await muatGambar(file),c=document.createElement("canvas"),x=c.getContext("2d",{willReadFrequently:true});
  const k=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),W=Math.round(im.naturalWidth*k),H=Math.round(im.naturalHeight*k);
  c.width=W;c.height=H;x.fillStyle="#fff";x.fillRect(0,0,W,H);x.imageSmoothingQuality="high";x.drawImage(im,0,0,W,H);
  let fx=50,fy=50;
  if(auto){try{baikiCahaya(x,W,H)}catch{}try{({fx,fy}=fokusAuto(im,FOTO_RATIO))}catch{}}
  const blob=await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error("Gambar gagal diproses")),"image/jpeg",0.9));
  return{blob,fx,fy};
}

async function janaPdf(node,filename,dl){
  if(!dl)throw new Error("Muat turun fail tidak tersedia dalam paparan ini. Buka pautan sistem melalui browser dan log masuk.");
  for(let i=0;i<80;i++){ // tunggu semua gambar dimuat (mod Firebase memuat gambar secara async)
    const pend=node.querySelector(".foto-loading")||[...node.querySelectorAll(".foto-img")].some(m=>!m.complete||!m.naturalWidth);
    if(!pend)break;await new Promise(r=>setTimeout(r,100));
  }
  await new Promise(r=>setTimeout(r,60));
  const canvas=await html2canvas(node,{scale:2,useCORS:true,backgroundColor:"#ffffff",width:794,height:1123,windowWidth:794,windowHeight:1123,scrollX:0,scrollY:0,
    onclone:doc=>{
      const w=doc.querySelector(".cap-wrap");if(w){w.style.position="static";w.style.left="0"}
      // object-fit/object-position tidak dipercayai dalam penjana PDF: guna background cover dengan kedudukan sama
      doc.querySelectorAll(".foto-img").forEach(img=>{
        const d=doc.createElement("div");
        d.style.cssText=`width:100%;height:100%;background:url("${img.src}") ${img.style.objectPosition||"50% 50%"} / cover no-repeat`;
        img.replaceWith(d);
      });
    }});
  const pdf=new window.jspdf.jsPDF({unit:"mm",format:"a4",orientation:"portrait"});
  pdf.addImage(canvas.toDataURL("image/jpeg",0.93),"JPEG",0,0,210,297);
  if(pdf.getNumberOfPages()!==1)throw new Error("PDF lebih satu halaman");
  await dl.save({filename,data:pdf.output("blob")});
}

/* ================= tandatangan elektronik (lukisan) ================= */
function sigKeDataUrl(cv){
  const W=cv.width,H=cv.height,d=cv.getContext("2d").getImageData(0,0,W,H).data;
  let x0=W,y0=H,x1=-1,y1=-1;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>10){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<0||(x1-x0)<12&&(y1-y0)<12)return null;
  const pad=6;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(W-1,x1+pad);y1=Math.min(H-1,y1+pad);
  const w=x1-x0+1,h=y1-y0+1,k=Math.min(1,110/h,420/w),o=document.createElement("canvas");
  o.width=Math.max(1,Math.round(w*k));o.height=Math.max(1,Math.round(h*k));
  const c=o.getContext("2d");c.imageSmoothingQuality="high";c.drawImage(cv,x0,y0,w,h,0,0,o.width,o.height);
  return o.toDataURL("image/png");
}
function SignaturePad({value,onChange,notify,saveLabel}){
  const cv=useRef(),drawing=useRef(false),last=useRef(null),[kosong,setKosong]=useState(true);
  const view=value&&value.img;
  useEffect(()=>{
    if(view||!cv.current)return;
    const c=cv.current.getContext("2d");c.lineWidth=4;c.lineCap="round";c.lineJoin="round";c.strokeStyle="#0b2a5b";
  },[view]);
  const pos=e=>{const r=cv.current.getBoundingClientRect();return{x:(e.clientX-r.left)*cv.current.width/r.width,y:(e.clientY-r.top)*cv.current.height/r.height}};
  const down=e=>{e.preventDefault();cv.current.setPointerCapture&&cv.current.setPointerCapture(e.pointerId);drawing.current=true;last.current=pos(e);
    const c=cv.current.getContext("2d");c.beginPath();c.arc(last.current.x,last.current.y,2,0,7);c.fillStyle="#0b2a5b";c.fill();setKosong(false)};
  const move=e=>{if(!drawing.current)return;e.preventDefault();const p=pos(e),c=cv.current.getContext("2d");c.beginPath();c.moveTo(last.current.x,last.current.y);c.lineTo(p.x,p.y);c.stroke();last.current=p};
  const up=()=>{drawing.current=false};
  const kosongkan=()=>{const c=cv.current;c.getContext("2d").clearRect(0,0,c.width,c.height);setKosong(true)};
  const simpan=()=>{
    const img=sigKeDataUrl(cv.current);
    if(!img){notify("Sila lukis tandatangan dahulu.","err");return}
    onChange({img,tarikh:today()});
  };
  if(view)return html`<div className="sigpad"><div className="sig-view"><img src=${value.img} alt="Tandatangan"/></div>
    <div className="bar" style=${{marginTop:"8px"}}><span className="hint" style=${{margin:0}}>Ditandatangani ${fmtIso(value.tarikh)}</span>
    <button type="button" className="btn sm" onClick=${()=>onChange(null)}>Tandatangan semula</button></div></div>`;
  return html`<div className="sigpad">
    <canvas ref=${cv} width="720" height="240" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onPointerLeave=${up} aria-label="Kawasan lukis tandatangan"></canvas>
    <div className="hint">Lukis tandatangan dengan jari atau tetikus.</div>
    <div className="bar" style=${{marginTop:"6px"}}><button type="button" className="btn sm pri" disabled=${kosong} onClick=${simpan}>${saveLabel||"Simpan tandatangan"}</button><button type="button" className="btn sm" onClick=${kosongkan}>Kosongkan</button></div>
  </div>`;
}

/* kotak gambar 4:3 seragam: digunakan dalam borang, pratonton dan laporan PDF */
function FotoBox({src,fx,fy,kosong,cls}){
  const fs=!!src&&src.startsWith("fs:");
  const [real,setReal]=useState(fs?null:src);
  useEffect(()=>{
    if(!src||!src.startsWith("fs:")){setReal(src||null);return}
    let dead=false;setReal(null);
    window.OPR_FETCH_FOTO(src.slice(3)).then(u=>{if(!dead)setReal(u)}).catch(()=>{});
    return()=>{dead=true};
  },[src]);
  return html`<div className=${"foto-box "+(cls||"")}>${real
    ?html`<img className="foto-img" src=${real} alt="" draggable="false" style=${{objectPosition:`${numPos(fx)}% ${numPos(fy)}%`}}/>`
    :src?html`<span className="foto-kosong foto-loading">Memuatkan gambar...</span>`
    :html`<span className="foto-kosong">${kosong||"Tiada gambar"}</span>`}</div>`;
}

/* ================= laporan A4 ================= */
const pisahNamaJaw=v=>{const t=String(v||"").trim();if(!t)return["-",""];const i=t.indexOf(",");return i<0?[t,""]:[t.slice(0,i).trim()||"-",t.slice(i+1).trim()]};
function FitText({text,max=11.5,min=6.5}){
  const ref=useRef();
  useLayoutEffect(()=>{
    const el=ref.current;if(!el)return;
    let s=max;el.style.fontSize=s+"px";
    while(el.scrollHeight>el.clientHeight+1&&s>min){s-=0.5;el.style.fontSize=s+"px"}
  },[text,max,min]);
  return html`<div ref=${ref} className="fit" style=${{fontSize:max+"px"}}>${text||"-"}</div>`;
}

function Report({d}){
  const p=pct(d.target,d.hadir);
  const info=[["KATEGORI",d.kategori],["BIDANG",d.bidang],["TARIKH",fmtRange(d.mula,d.tamat)],["MASA",d.masa],["TEMPAT",d.tempat],["ANJURAN",d.anjuran],["SASARAN",d.sasaran],["SUMBER KEWANGAN",d.kewangan]];
  return html`<div className="rp" id="rp-root">
    <div className="rp-head">
      <img src=${window.OPR_LOGO||"logo.png"} alt="Lencana SK LB Johnson"/>
      <div><div className="a">SEKOLAH KEBANGSAAN LB JOHNSON</div><div className="b">ONE PAGE REPORT (OPR)</div></div>
    </div>
    <div className="rp-body">
      <div className="rp-title"><div className="n">${d.nama||"-"}</div><div className="s">${[d.kategori,d.bidang].filter(Boolean).join("  |  ")}</div></div>
      <div className="rp-info">${info.map(([k,v])=>html`<div key=${k}><b>${k}</b><span>${v||"-"}</span></div>`)}</div>
      <div className="rp-mid">
        <div className="gal">
          <div className="rp-sec">GALERI AKTIVITI</div>
          <div className="rp-ph">${[0,1,2,3].map(i=>{const f=(d.fotos||[])[i]||{};
            return html`<figure key=${i}><${FotoBox} src=${f.src} fx=${f.fx} fy=${f.fy}/><figcaption>${f.kapsyen||"\u00a0"}</figcaption></figure>`})}</div>
        </div>
        <div className="att">
          <div className="rp-sec">ANALISIS KEHADIRAN</div>
          <div className="c"><div className="v">${d.target===""||d.target==null?"-":Number(d.target)}</div><div className="k">Sasaran Kehadiran</div></div>
          <div className="c"><div className="v">${d.hadir===""||d.hadir==null?"-":Number(d.hadir)}</div><div className="k">Kehadiran Sebenar</div></div>
          <div className="c g"><div className="v">${p==null?"-":p+"%"}</div><div className="k">Peratus Kehadiran</div></div>
          <div className="rp-bar"><i style=${{width:Math.min(100,p||0)+"%"}}></i></div>
        </div>
      </div>
      <div className="rp-tx">
        <div className="rp-box"><h5>KEKUATAN PROGRAM</h5><${FitText} text=${d.kekuatan}/></div>
        <div className="rp-box"><h5>KELEMAHAN PROGRAM</h5><${FitText} text=${d.kelemahan}/></div>
        <div className="rp-box"><h5>CADANGAN PENAMBAHBAIKAN</h5><${FitText} text=${d.cadangan}/></div>
      </div>
      <div className="rp-sign">
        <div><small>Disediakan oleh:</small><div className="ln">${d.sigA&&d.sigA.img?html`<img src=${d.sigA.img} alt=""/>`:null}</div><b>${pisahNamaJaw(d.disediakan)[0]}</b>${pisahNamaJaw(d.disediakan)[1]?html`<small className="jw">${pisahNamaJaw(d.disediakan)[1]}</small>`:null}${d.sigA&&d.sigA.tarikh?html`<small>Tarikh: ${fmtIso(d.sigA.tarikh)}</small>`:null}</div>
        <div><small>Disemak oleh:</small><div className="ln">${d.sigB&&d.sigB.img?html`<img src=${d.sigB.img} alt=""/>`:null}</div><b>${pisahNamaJaw(d.disemak)[0]}</b>${pisahNamaJaw(d.disemak)[1]?html`<small className="jw">${pisahNamaJaw(d.disemak)[1]}</small>`:null}${d.sigB&&d.sigB.tarikh?html`<small>Tarikh: ${fmtIso(d.sigB.tarikh)}</small>`:null}</div>
      </div>
    </div>
    <div className="rp-foot">SISTEM PENGURUSAN OPR DIGITAL  |  SK LB JOHNSON  |  Tarikh laporan: ${fmtMs(d.createdAt||Date.now())}</div>
  </div>`;
}

/* pratonton berskala + salinan tidak berskala untuk PDF/cetak */
function A4View({d}){
  const wrap=useRef(),[k,setK]=useState(0.5);
  useLayoutEffect(()=>{
    const fit=()=>{if(wrap.current){const w=wrap.current.clientWidth;setK(Math.min(1,w/794))}};
    fit();const ro=new ResizeObserver(fit);ro.observe(wrap.current);return()=>ro.disconnect();
  },[]);
  return html`<div ref=${wrap} style=${{width:"100%"}}>
    <div className="pv-wrap" style=${{width:794*k+"px",height:1123*k+"px"}}>
      <div className="pv-in" style=${{width:"794px",height:"1123px",transform:`scale(${k})`}}><${Report} d=${d}/></div>
    </div>
    <div className="cap-wrap" id="cap"><${Report} d=${d}/></div>
  </div>`;
}

function ReportActions({d,env,notify,extra}){
  const [busy,setBusy]=useState(false);
  const pdf=async()=>{
    setBusy(true);
    try{await janaPdf(document.getElementById("cap"),`OPR_${slug(d.nama)}_${d.mula||""}.pdf`,env.dl);notify("PDF disediakan untuk dimuat turun.","ok")}
    catch(e){if(e&&e.code==="declined")notify("Muat turun dibatalkan.","info");else notify("Gagal menjana PDF: "+(e&&e.message||"ralat tidak diketahui"),"err")}
    finally{setBusy(false)}
  };
  const cetak=()=>{
    let fired=false;const on=()=>{fired=true};
    window.addEventListener("beforeprint",on,{once:true});
    try{window.print()}catch{}
    setTimeout(()=>{window.removeEventListener("beforeprint",on);if(!fired)notify("Cetakan terus tidak disokong dalam paparan ini. Sila guna Muat turun PDF, kemudian cetak fail PDF itu.","info")},900);
  };
  return html`<div className="bar">
    ${extra}
    <button className="btn gold" disabled=${busy} onClick=${pdf}>${busy?"Menjana PDF...":"Muat turun PDF"}</button>
    <button className="btn" onClick=${cetak}>Cetak</button>
  </div>`;
}

/* ================= komponen UI kecil ================= */
function Field({label,req,hint,full,children}){
  return html`<div className=${full?"full":""}><label className="l">${label}${req&&html`<span className="req"> *</span>`}</label>${children}${hint&&html`<div className="hint">${hint}</div>`}</div>`;
}

function ChoiceField({label,jenis,value,onChange}){
  const ctx=React.useContext(OptCtx),options=ctx[jenis];
  const [adding,setAdding]=useState(false),[draft,setDraft]=useState(""),[busy,setBusy]=useState(false);
  const tidakAktif=!!value&&!options.includes(value);
  const tambah=async()=>{
    if(!draft.trim()||busy)return;
    setBusy(true);
    const v=await ctx.add(jenis,draft);
    setBusy(false);
    if(v){onChange(v);setAdding(false);setDraft("")}
  };
  return html`<${Field} label=${label} req>
    ${!adding?html`<select required value=${value} onChange=${e=>{if(e.target.value==="__new__"){setAdding(true);setDraft("");onChange("")}else onChange(e.target.value)}}>
        <option value="">${"Pilih "+label.toLowerCase()}</option>
        ${tidakAktif&&html`<option value=${value}>${value+" (tidak aktif)"}</option>`}
        ${options.map(x=>html`<option key=${x} value=${x}>${x}</option>`)}
        <option value="__new__">+ Tambah baharu...</option></select>`
    :html`<div className="bar" style=${{flexWrap:"nowrap"}}>
        <input autoFocus maxLength="60" placeholder=${"Taip "+label.toLowerCase()+" baharu"} value=${draft} onChange=${e=>setDraft(e.target.value)} onKeyDown=${e=>{if(e.key==="Enter"){e.preventDefault();tambah()}}}/>
        <button type="button" className="btn sm pri" disabled=${busy||!draft.trim()} onClick=${tambah}>Tambah</button>
        <button type="button" className="btn sm" onClick=${()=>{setAdding(false);setDraft("")}}>Batal</button></div>
      <div className="hint">Tekan Tambah untuk simpan ke senarai. Senarai ini dikongsi dengan semua guru.</div>`}
  <//>`;
}

const IkonSampah=()=>html`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>`;

function UrusModal({jenis,onClose}){
  const ctx=React.useContext(OptCtx),label=jenis==="kategori"?"Kategori":"Bidang";
  const senarai=ctx.detail[jenis]||[];
  const [cf,setCf]=useState(null),[busy,setBusy]=useState(false);
  const aktif=senarai.filter(x=>x.status==="aktif"),arkib=senarai.filter(x=>x.status==="arkib"),padam=senarai.filter(x=>x.status==="padam");
  const buat=async(nilai,status)=>{setBusy(true);const ok=await ctx.ubahStatus(jenis,nilai,status);setBusy(false);if(ok)setCf(null)};
  const Baris=({x})=>html`<div className="urus-row" key=${x.nilai}>
    <div className="nm"><b>${x.nilai}</b>
      <div className="m"><span className="tag">${x.asal}</span>${x.status==="arkib"?html`<span className="tag g">Diarkibkan</span>`:null} Digunakan dalam ${x.used} rekod</div></div>
    <div className="bar">${x.status==="aktif"
      ?html`<button className="btn sm bad" aria-label=${"Padam "+x.nilai} title="Padam" onClick=${()=>setCf({nilai:x.nilai,used:x.used})}><${IkonSampah}/> Padam</button>`
      :html`<button className="btn sm" onClick=${()=>buat(x.nilai,"aktif")} disabled=${busy}>${x.status==="padam"?"Pulihkan":"Aktifkan semula"}</button>`}</div>
  </div>`;
  return html`<div className="ov" style=${{zIndex:60}}><div className="panel" style=${{maxWidth:"640px"}}>
    <div className="page-h" style=${{margin:"0 0 8px"}}><h2 style=${{color:"var(--navy)"}}>Pengurusan ${label}</h2><button className="btn sm" onClick=${onClose}>Tutup</button></div>
    <div className="hint" style=${{marginBottom:"10px"}}>Hanya pentadbir boleh mengurus senarai ini. Rekod OPR lama tidak diubah: teks asal ${label.toLowerCase()} kekal dalam rekod.</div>
    <h4 className="urus-h">Pilihan aktif (${aktif.length})</h4>
    ${aktif.length?aktif.map(x=>html`<${Baris} key=${x.nilai} x=${x}/>`):html`<div className="empty">Tiada pilihan aktif.</div>`}
    ${arkib.length>0&&html`<h4 className="urus-h">Diarkibkan (${arkib.length})</h4>${arkib.map(x=>html`<${Baris} key=${x.nilai} x=${x}/>`)}`}
    ${padam.length>0&&html`<details style=${{marginTop:"12px"}}><summary style=${{cursor:"pointer",color:"var(--mute)"}}>Dipadam (${padam.length})</summary>${padam.map(x=>html`<${Baris} key=${x.nilai} x=${x}/>`)}</details>`}
    ${cf&&html`<div className="ov" style=${{zIndex:70}}><div className="panel dlg">
      ${cf.used>0?html`<h3 style=${{color:"var(--navy)",marginBottom:"8px"}}>Pilihan sedang digunakan</h3>
        <p>"${cf.nilai}" digunakan dalam <b>${cf.used}</b> rekod OPR, jadi tidak boleh dipadam. Pilihan ini akan <b>diarkibkan</b>: tidak lagi muncul dalam dropdown baharu, tetapi rekod lama kekal dengan teks asal dan boleh diaktifkan semula.</p>
        <div className="bar"><button className="btn pri" disabled=${busy} onClick=${()=>buat(cf.nilai,"arkib")}>Ya, arkibkan</button><button className="btn" onClick=${()=>setCf(null)}>Batal</button></div>`
      :html`<h3 style=${{color:"var(--navy)",marginBottom:"8px"}}>Padam pilihan?</h3>
        <p>"${cf.nilai}" tidak digunakan dalam mana-mana rekod. Ia akan dibuang daripada dropdown untuk semua pengguna.</p>
        <div className="bar"><button className="btn bad" disabled=${busy} onClick=${()=>buat(cf.nilai,"padam")}>Ya, padam</button><button className="btn" onClick=${()=>setCf(null)}>Batal</button></div>`}
    </div></div>`}
  </div></div>`;
}

function UrusButtons({onOpen}){
  const ctx=React.useContext(OptCtx);
  if(!ctx.admin)return null;
  return html`<div className="bar"><button className="btn sm" onClick=${()=>onOpen("kategori")}>PENGURUSAN KATEGORI</button><button className="btn sm" onClick=${()=>onOpen("bidang")}>PENGURUSAN BIDANG</button></div>`;
}

function RecordList({rows,env,limit,notify,onDelete}){
  const [q,setQ]=useState(""),[kat,setKat]=useState(""),[bid,setBid]=useState(""),[thn,setThn]=useState("");
  const ctxO=React.useContext(OptCtx),katOps=ctxO.kategoriSemua,bidOps=ctxO.bidangSemua;
  const tahun=useMemo(()=>[...new Set(rows.map(r=>(r.mula||"").slice(0,4)).filter(Boolean))].sort().reverse(),[rows]);
  let out=rows.filter(r=>(!kat||r.kategori===kat)&&(!bid||r.bidang===bid)&&(!thn||(r.mula||"").startsWith(thn))&&(!q||(r.nama||"").toLowerCase().includes(q.trim().toLowerCase())));
  out=[...out].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  const total=out.length;if(limit)out=out.slice(0,limit);
  const boleh=r=>env.admin||(env.me&&r.ownerId===env.me);
  return html`<div>
    <div className="filters">
      <input placeholder="Cari nama program..." aria-label="Cari nama program" value=${q} onChange=${e=>setQ(e.target.value)}/>
      <select aria-label="Kategori" value=${kat} onChange=${e=>setKat(e.target.value)}><option value="">Semua kategori</option>${katOps.map(x=>html`<option key=${x}>${x}</option>`)}</select>
      <select aria-label="Bidang" value=${bid} onChange=${e=>setBid(e.target.value)}><option value="">Semua bidang</option>${bidOps.map(x=>html`<option key=${x}>${x}</option>`)}</select>
      <select aria-label="Tahun" value=${thn} onChange=${e=>setThn(e.target.value)}><option value="">Semua tahun</option>${tahun.map(x=>html`<option key=${x}>${x}</option>`)}</select>
    </div>
    ${out.length===0&&html`<div className="empty">${rows.length?"Tiada rekod yang sepadan dengan carian.":"Belum ada OPR. Tekan Daftar OPR Baharu untuk mula."}</div>`}
    ${out.map(r=>{const p=pct(r.target,r.hadir);return html`<div className="rec" key=${r.id}>
      <div>
        <h4>${r.demo&&html`<span className="tag d">DEMO</span>`}${r.nama}</h4>
        <div className="m"><span className="tag">${r.kategori}</span><span className="tag g">${r.bidang}</span></div>
        <div className="m" style=${{marginTop:"4px"}}>Program: ${fmtRange(r.mula,r.tamat)} | Kehadiran: ${p==null?"-":p+"%"} | Disimpan: ${fmtMs(r.createdAt)}</div>
      </div>
      <div className="bar">
        <button className="btn sm" onClick=${()=>go("lihat-"+r.id)}>Lihat</button>
        ${boleh(r)&&html`<button className="btn sm" onClick=${()=>go("edit-"+r.id)}>Edit</button>
        <button className="btn sm bad" onClick=${()=>onDelete(r)}>Padam</button>`}
      </div>
    </div>`})}
    ${limit&&total>limit&&html`<div className="bar"><button className="btn sm" onClick=${()=>go("rekod")}>Lihat semua ${total} rekod</button></div>`}
  </div>`;
}

/* ================= halaman ================= */
function Dashboard({rows,env,notify,onDelete,loaded,onUrus}){
  const real=rows.filter(r=>!r.demo);
  const now=new Date(),bulan=real.filter(r=>{const d=new Date(r.createdAt||0);return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()}).length;
  const ps=real.map(r=>pct(r.target,r.hadir)).filter(x=>x!=null);
  const purata=ps.length?Math.round(ps.reduce((a,b)=>a+b,0)/ps.length*10)/10:null;
  return html`<div>
    <div className="page-h"><h2>Dashboard</h2>
      <div className="bar"><button className="btn pri" onClick=${()=>go("daftar")}>Daftar OPR Baharu</button><button className="btn" onClick=${()=>go("rekod")}>Rekod OPR</button></div></div>
    <${UrusButtons} onOpen=${onUrus}/>
    <div className="stats" style=${{marginTop:"14px"}}>
      <div className="stat"><div className="n">${loaded?real.length:"-"}</div><div className="k">Jumlah keseluruhan OPR</div></div>
      <div className="stat"><div className="n">${loaded?bulan:"-"}</div><div className="k">OPR disimpan bulan ini</div></div>
      <div className="stat"><div className="n">${purata==null?"-":purata+"%"}</div><div className="k">Purata peratus kehadiran</div></div>
    </div>
    <div className="card"><h3>OPR terkini</h3>
      ${!loaded?html`<div className="empty">Memuatkan rekod...</div>`:html`<${RecordList} rows=${rows} env=${env} limit=${5} notify=${notify} onDelete=${onDelete}/>`}
    </div>
  </div>`;
}

function Semakan({rows,env,loaded}){
  const[tab,setTab]=useState("belum");
  const bertanda=r=>!!(r.sigB&&r.sigB.img);
  const belum=rows.filter(r=>!bertanda(r)),sudah=rows.filter(bertanda);
  const list=(tab==="belum"?belum:sudah).slice().sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  return html`<div>
    <div className="page-h"><h2>Semakan</h2></div>
    <div className="bar" style=${{marginBottom:"14px"}}>
      <button className=${"btn"+(tab==="belum"?" pri":"")} onClick=${()=>setTab("belum")}>Belum disemak (${loaded?belum.length:"-"})</button>
      <button className=${"btn"+(tab==="sudah"?" pri":"")} onClick=${()=>setTab("sudah")}>Sudah disemak (${loaded?sudah.length:"-"})</button>
    </div>
    ${!env.me&&html`<div className="hint" style=${{marginBottom:"10px"}}>Log masuk akaun untuk menandatangani semakan.</div>`}
    <div className="card">${!loaded?html`<div className="empty">Memuatkan rekod...</div>`:list.length===0?html`<div className="empty">${tab==="belum"?"Tiada laporan yang menunggu semakan.":"Belum ada laporan yang disemak."}</div>`:list.map(r=>{const p=pct(r.target,r.hadir);return html`<div className="rec" key=${r.id}>
      <div>
        <h4>${r.demo&&html`<span className="tag d">DEMO</span>`}${r.nama}</h4>
        <div className="m"><span className="tag">${r.kategori}</span><span className="tag g">${r.bidang}</span></div>
        <div className="m" style=${{marginTop:"4px"}}>Disediakan: ${r.disediakan||"-"} | Program: ${fmtRange(r.mula,r.tamat)} | Kehadiran: ${p==null?"-":p+"%"}</div>
        <div className="m">${bertanda(r)?`Disemak oleh: ${r.disemak||"-"}${r.sigB.tarikh?" ("+r.sigB.tarikh+")":""}`:`Penyemak: ${r.disemak||"belum ditetapkan"}`}</div>
      </div>
      <div className="bar"><button className=${"btn sm"+(!bertanda(r)&&env.me?" pri":"")} onClick=${()=>go("lihat-"+r.id)}>${bertanda(r)?"Lihat":env.me?"Buka dan tandatangan":"Lihat"}</button></div>
    </div>`})}</div>
  </div>`;
}

function Rekod({rows,env,notify,onDelete,loaded,onUrus}){
  return html`<div>
    <div className="page-h"><h2>Rekod OPR</h2><button className="btn pri" onClick=${()=>go("daftar")}>Daftar OPR Baharu</button></div>
    <div style=${{marginBottom:"14px"}}><${UrusButtons} onOpen=${onUrus}/></div>
    <div className="card">${!loaded?html`<div className="empty">Memuatkan rekod...</div>`:html`<${RecordList} rows=${rows} env=${env} notify=${notify} onDelete=${onDelete}/>`}</div>
  </div>`;
}

function Daftar({f,setF,slots,setSlots,editId,env,notify,onPreview,rows,autoFoto,onToggleFoto}){
  const set=(k,v)=>setF(o=>{const n={...o,[k]:v};if(k==="mula"&&(!o.tamat||o.tamat<v))n.tamat=v;return n});
  const p=pct(f.target,f.hadir);
  const pick=async(i,file)=>{
    if(!file)return;
    const okType=/^image\/(jpeg|png)$/.test(file.type)||/\.(jpe?g|png)$/i.test(file.name);
    if(!okType){notify("Format tidak dibenarkan. Hanya JPG, JPEG dan PNG.","err");return}
    try{
      const out=await prosesFoto(file,autoFoto);
      setSlots(a=>a.map((s,j)=>{if(j!==i)return s;if(s.preview)URL.revokeObjectURL(s.preview);return{...s,orig:file,file:out.blob,fx:out.fx,fy:out.fy,preview:URL.createObjectURL(out.blob)}}));
    }catch(e){notify(e.message||"Gambar gagal diproses","err")}
  };
  const buang=i=>setSlots(a=>a.map((s,j)=>{if(j!==i)return s;if(s.preview)URL.revokeObjectURL(s.preview);return{id:null,kapsyen:"",file:null,orig:null,preview:null,fx:50,fy:50}}));
  const submit=e=>{e.preventDefault();onPreview()};
  const cnt=k=>html`<div className="hint">${(f[k]||"").length}/${MAXTEKS} aksara</div>`;
  return html`<form onSubmit=${submit}>
    <div className="page-h"><h2>${editId?"Kemas Kini OPR":"Daftar OPR Baharu"}</h2></div>
    <div className="card"><h3>Maklumat program</h3><div className="grid">
      <${Field} label="Nama Program" req full><input required maxLength="120" value=${f.nama} onChange=${e=>set("nama",e.target.value)}/><//>
      <${ChoiceField} label="Kategori" jenis="kategori" value=${f.kategori} onChange=${v=>set("kategori",v)}/>
      <${ChoiceField} label="Bidang" jenis="bidang" value=${f.bidang} onChange=${v=>set("bidang",v)}/>
      <${Field} label="Tarikh Mula" req><input type="date" required value=${f.mula} onChange=${e=>set("mula",e.target.value)}/><//>
      <${Field} label="Tarikh Tamat" req><input type="date" required min=${f.mula} value=${f.tamat} onChange=${e=>set("tamat",e.target.value)}/><//>
      <${Field} label="Masa"><input maxLength="60" placeholder="cth: 8.00 pagi - 12.30 tengah hari" value=${f.masa} onChange=${e=>set("masa",e.target.value)}/><//>
      <${Field} label="Tempat" req><input required maxLength="100" value=${f.tempat} onChange=${e=>set("tempat",e.target.value)}/><//>
      <${Field} label="Anjuran"><input maxLength="100" placeholder="cth: Panitia Bahasa Melayu" value=${f.anjuran} onChange=${e=>set("anjuran",e.target.value)}/><//>
      <${Field} label="Sasaran"><input maxLength="100" placeholder="cth: Murid Tahun 4 hingga 6" value=${f.sasaran} onChange=${e=>set("sasaran",e.target.value)}/><//>
      <${Field} label="Sumber Kewangan"><input list="kewangan" maxLength="100" value=${f.kewangan} onChange=${e=>set("kewangan",e.target.value)}/><datalist id="kewangan">${KEWANGAN.map(x=>html`<option key=${x} value=${x}/>`)}</datalist><//>
    </div></div>

    <div className="card"><h3>Analisis kehadiran</h3><div className="grid3">
      <${Field} label="Jumlah Sasaran Kehadiran" req><input type="number" required min="1" step="1" value=${f.target} onChange=${e=>set("target",e.target.value)}/><//>
      <${Field} label="Jumlah Kehadiran Sebenar" req><input type="number" required min="0" step="1" value=${f.hadir} onChange=${e=>set("hadir",e.target.value)}/><//>
      <${Field} label="Peratus Kehadiran (automatik)"><input readOnly tabIndex="-1" value=${p==null?"":p+"%"} placeholder="Dikira automatik"/><//>
    </div></div>

    <div className="card"><h3>Galeri foto (4 gambar)</h3>
      ${!env.assets&&html`<div className="hint" style=${{color:"var(--bad)",marginBottom:"10px"}}>Muat naik gambar tidak tersedia untuk akaun ini. Laporan masih boleh disimpan tanpa gambar baharu.</div>`}
      <div className="slots">${slots.map((s,i)=>html`<div className="slot" key=${i}>
        <${FotoBox} src=${slotSrc(s)} fx=${s.fx} fy=${s.fy} kosong=${"Gambar "+(i+1)}/>
        <div className="bar" style=${{margin:"8px 0"}}>
          <label className=${"btn sm"+(env.assets?"":" off")} style=${{cursor:env.assets?"pointer":"not-allowed",opacity:env.assets?1:.55}}>${slotSrc(s)?"Ganti gambar":"Pilih gambar"}
            <input type="file" accept="image/jpeg,image/png" style=${{display:"none"}} disabled=${!env.assets} onChange=${e=>{pick(i,e.target.files[0]);e.target.value=""}}/></label>
          ${slotSrc(s)&&html`<button type="button" className="btn sm bad" onClick=${()=>buang(i)}>Buang</button>`}
        </div>
        ${slotSrc(s)&&html`<div className="adj">
          <div className="hint" style=${{margin:"0 0 4px"}}>Laraskan kedudukan jika subjek terpotong</div>
          <label className="rg"><span>Kiri - Kanan</span><input type="range" min="0" max="100" value=${numPos(s.fx)} aria-label=${"Kedudukan mendatar gambar "+(i+1)} onChange=${e=>setSlots(a=>a.map((x,j)=>j===i?{...x,fx:Number(e.target.value)}:x))}/></label>
          <label className="rg"><span>Atas - Bawah</span><input type="range" min="0" max="100" value=${numPos(s.fy)} aria-label=${"Kedudukan menegak gambar "+(i+1)} onChange=${e=>setSlots(a=>a.map((x,j)=>j===i?{...x,fy:Number(e.target.value)}:x))}/></label>
          <button type="button" className="btn sm" onClick=${()=>setSlots(a=>a.map((x,j)=>j===i?{...x,fx:50,fy:50}:x))}>Tengah</button>
        </div>`}
        <input placeholder=${"Kapsyen gambar "+(i+1)} maxLength="80" value=${s.kapsyen} onChange=${e=>setSlots(a=>a.map((x,j)=>j===i?{...x,kapsyen:e.target.value}:x))} style=${{marginTop:"8px"}}/>
      </div>`)}</div>
      <label style=${{display:"flex",gap:"8px",alignItems:"center",marginTop:"12px",cursor:"pointer"}}><input type="checkbox" style=${{width:"auto"}} checked=${autoFoto} onChange=${e=>onToggleFoto(e.target.checked)}/> Laraskan gambar secara automatik (cari kedudukan terbaik dan baiki cahaya)</label>
      <div className="hint">Format JPG, JPEG atau PNG. Semua gambar dipaparkan dalam kotak 4:3 yang sama saiz. Fail asal anda tidak diubah.</div>
    </div>

    <div className="card"><h3>Penilaian program</h3><div className="grid">
      <${Field} label="Kekuatan Program" req full><textarea required maxLength=${MAXTEKS} value=${f.kekuatan} onChange=${e=>set("kekuatan",e.target.value)}/>${cnt("kekuatan")}<//>
      <${Field} label="Kelemahan Program" req full><textarea required maxLength=${MAXTEKS} value=${f.kelemahan} onChange=${e=>set("kelemahan",e.target.value)}/>${cnt("kelemahan")}<//>
      <${Field} label="Cadangan Penambahbaikan" req full><textarea required maxLength=${MAXTEKS} value=${f.cadangan} onChange=${e=>set("cadangan",e.target.value)}/>${cnt("cadangan")}<//>
    </div></div>

    <div className="card"><h3>Pengesahan</h3><div className="grid">
      <${Field} label="Disediakan oleh" req hint="Nama dan jawatan, cth: Cikgu Aminah, Guru Panitia"><input required maxLength="100" value=${f.disediakan} onChange=${e=>set("disediakan",e.target.value)}/><//>
      <${Field} label="Disemak oleh" hint="Nama dan jawatan penyemak"><input maxLength="100" value=${f.disemak} onChange=${e=>set("disemak",e.target.value)}/><//>
      <${Field} label="Tandatangan penyedia" full><${SignaturePad} value=${f.sigA} onChange=${v=>set("sigA",v)} notify=${notify}/><//>
      <div className="full hint" style=${{marginTop:"-6px"}}>Tandatangan penyemak dibuat oleh penyemak sendiri selepas laporan disimpan: buka rekod dan tekan "Tandatangan semakan".${f.sigB?" Laporan ini sudah ditandatangani penyemak.":""}</div>
    </div></div>

    <div className="bar"><button type="submit" className="btn pri">JANA OPR</button><button type="button" className="btn" onClick=${()=>go("rekod")}>Batal</button></div>
  </form>`;
}

function Lihat({r,env,notify,onDelete}){
  const [sign,setSign]=useState(false),[nm,setNm]=useState(""),[sg,setSg]=useState(null),[busy,setBusy]=useState(false);
  if(!r)return html`<div className="card empty">Rekod tidak dijumpai atau masih dimuatkan.</div>`;
  const boleh=env.admin||(env.me&&r.ownerId===env.me);
  const d={...r,fotos:(r.fotos||[]).map(x=>({src:x.id?blobUrl(x.id):null,kapsyen:x.kapsyen,fx:x.fx,fy:x.fy}))};
  const patch=async p=>{
    const ref=env.db.doc("opr/"+r.id);
    if(typeof ref.update==="function")await ref.update(p);
    else{const{id,...rest}=r;await ref.set({...rest,...p})}
  };
  const simpanSemakan=async()=>{
    if(!sg||!sg.img){notify("Sila simpan tandatangan dahulu.","err");return}
    if(!nm.trim()){notify("Sila isi nama dan jawatan penyemak.","err");return}
    setBusy(true);
    try{await patch({sigB:{img:sg.img,tarikh:sg.tarikh,oleh:env.me||null},disemak:nm.trim()});setSign(false);setSg(null);notify("Tandatangan semakan disimpan.","ok")}
    catch{notify("Gagal menyimpan tandatangan. Rekod tidak diubah.","err")}
    finally{setBusy(false)}
  };
  const padamSemakan=async()=>{try{await patch({sigB:null});notify("Tandatangan semakan dipadam.","ok")}catch{notify("Gagal memadam tandatangan.","err")}};
  const bolehPadamSig=r.sigB&&(env.admin||(env.me&&(r.sigB.oleh===env.me)));
  return html`<div>
    <div className="page-h"><h2>${r.demo&&html`<span className="tag d">DEMO</span>`}${r.nama}</h2></div>
    <div className="card">
      <${ReportActions} d=${d} env=${env} notify=${notify} extra=${html`<${React.Fragment}>
        <button className="btn" onClick=${()=>go("rekod")}>Kembali</button>
        ${boleh&&html`<button className="btn" onClick=${()=>go("edit-"+r.id)}>Edit</button><button className="btn bad" onClick=${()=>onDelete(r)}>Padam</button>`}
        ${!r.sigB&&env.me&&html`<button className="btn pri" onClick=${()=>{setNm(r.disemak||"");setSg(null);setSign(true)}}>Tandatangan semakan</button>`}
        ${bolehPadamSig&&html`<button className="btn bad" onClick=${padamSemakan}>Padam tandatangan semakan</button>`}
      <//>`}/>
      <${A4View} d=${d}/>
    </div>
    ${sign&&html`<div className="ov"><div className="panel dlg" style=${{marginTop:"6vh"}}>
      <h3 style=${{color:"var(--navy)",marginBottom:"8px"}}>Tandatangan semakan</h3>
      <${Field} label="Nama dan jawatan penyemak" req><input maxLength="100" value=${nm} onChange=${e=>setNm(e.target.value)} placeholder="cth: En. Rahman, GPK Kurikulum"/><//>
      <div style=${{height:"12px"}}></div>
      <${SignaturePad} value=${sg} onChange=${setSg} notify=${notify} saveLabel="Sahkan tandatangan"/>
      <div className="bar" style=${{marginTop:"14px"}}><button className="btn pri" disabled=${busy||!(sg&&sg.img)} onClick=${simpanSemakan}>${busy?"Menyimpan...":"Simpan semakan"}</button><button className="btn" onClick=${()=>setSign(false)}>Batal</button></div>
    </div></div>`}
  </div>`;
}

/* ================= aplikasi ================= */
function App({init}){
  const [rows,setRows]=useState([]),[loaded,setLoaded]=useState(false);
  const [env,setEnv]=useState({ready:false,db:null,me:null,admin:false,assets:null,dl:null});
  const [route,setRoute]=useState(parseHash());
  const [toasts,setToasts]=useState([]);
  const [del,setDel]=useState(null),[pil,setPil]=useState([]),[tet,setTet]=useState([]),[urus,setUrus]=useState(null);
  const [pv,setPv]=useState(false),[saving,setSaving]=useState(false);
  const [f,setF]=useState(init.f||blankForm()),[slots,setSlots]=useState(blankSlots()),[autoFoto,setAutoFoto]=useState(true);
  const [formFor,setFormFor]=useState(init.f?"new":null);
  const notify=useCallback((text,type)=>{const id=Math.random();setToasts(t=>[...t,{id,text,type:type||"ok"}]);setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),5200)},[]);

  useEffect(()=>{const h=()=>{setRoute(parseHash());setPv(false);window.scrollTo(0,0)};addEventListener("hashchange",h);return()=>removeEventListener("hashchange",h)},[]);
  useEffect(()=>{self.claude?.hot?.snapshot(()=>({f}))},[f]);

  useEffect(()=>{
    let off=null,dead=false;
    (async()=>{
      let db=null,me=null,admin=false,assets=null,dl=null;
      try{db=await claude.use("db")}catch{}
      try{const u=await claude.use("user");if(u){me=await u.id();admin=!!(await u.canEdit())}}catch{}
      try{assets=await claude.use("assets")}catch{}
      try{dl=await claude.use("downloads")}catch{}
      if(dead)return;
      setEnv({ready:true,db,me,admin,assets,dl});
      if(!db)return;
      const t=setTimeout(()=>notify("Pemuatan rekod lambat. Semak sambungan internet.","err"),10000);
      db.collection("tetapan").onSnapshot(s=>setTet(s.docs.map(d=>({...d.data(),id:d.id})).filter(x=>x.jenis&&x.nilai)),()=>{});
      db.collection("pilihan").onSnapshot(s=>setPil(s.docs.map(d=>({...d.data(),id:d.id}))),()=>{});
      off=db.collection("opr").onSnapshot(s=>{clearTimeout(t);setRows(s.docs.map(d=>({...d.data(),id:d.id})));setLoaded(true)},()=>{clearTimeout(t);notify("Tidak dapat membaca rekod. Sila log masuk dan cuba lagi.","err")});
    })();
    return()=>{dead=true;if(typeof off==="function")off()};
  },[notify]);

  /* sediakan borang mengikut laluan */
  const key=route.view==="daftar"?(route.id||"new"):null;
  const editRec=route.id&&route.view==="daftar"?rows.find(x=>x.id===route.id):null;
  useEffect(()=>{
    if(!key||key===formFor)return;
    if(key==="new"){setF(blankForm());setSlots(blankSlots());setFormFor("new")}
    else if(editRec){
      const{nama,kategori,bidang,mula,tamat,masa,tempat,anjuran,sasaran,kewangan,target,hadir,kekuatan,kelemahan,cadangan,disediakan,disemak,sigA,sigB}=editRec;
      setF({nama,kategori,bidang,mula,tamat,masa:masa||"",tempat,anjuran:anjuran||"",sasaran:sasaran||"",kewangan:kewangan||"",target:String(target??""),hadir:String(hadir??""),kekuatan:kekuatan||"",kelemahan:kelemahan||"",cadangan:cadangan||"",disediakan:disediakan||"",disemak:disemak||"",sigA:sigA||null,sigB:sigB||null});
      setSlots([0,1,2,3].map(i=>{const x=(editRec.fotos||[])[i]||{};return{id:x.id||null,kapsyen:x.kapsyen||"",file:null,orig:null,preview:null,fx:numPos(x.fx),fy:numPos(x.fy)}}));
      setFormFor(key);
    }
  },[key,formFor,editRec]);

  const onToggleFoto=v=>{
    setAutoFoto(v);
    slots.forEach(async(s,i)=>{
      if(!s.orig)return;
      try{const out=await prosesFoto(s.orig,v);
        setSlots(a=>a.map((x,j)=>{if(j!==i||x.orig!==s.orig)return x;if(x.preview)URL.revokeObjectURL(x.preview);return{...x,file:out.blob,fx:out.fx,fy:out.fy,preview:URL.createObjectURL(out.blob)}}))}
      catch(e){notify(e.message||"Gambar gagal diproses","err")}
    });
  };
  const opts=useMemo(()=>{
    const detail={kategori:kiraPilihan(KATEGORI,"kategori",rows,pil,tet),bidang:kiraPilihan(BIDANG,"bidang",rows,pil,tet)};
    const aktif=j=>detail[j].filter(x=>x.status==="aktif").map(x=>x.nilai);
    const semua=j=>detail[j].filter(x=>x.status!=="padam").map(x=>x.nilai);
    const tulisTet=async(jenis,nilai,status)=>{
      const x=detail[jenis].find(y=>y.nilai===nilai);
      if(status==="aktif"){
        if(x&&x.tetId){await env.db.doc("tetapan/"+x.tetId).delete();setTet(t=>t.filter(y=>y.id!==x.tetId))}
      }else{
        const id=(x&&x.tetId)||`pilihan-${jenis}-${hashStr(nilai)}`;
        await env.db.doc("tetapan/"+id).set({jenis,nilai,status,oleh:env.me||null,tarikh:Date.now()});
        setTet(t=>[...t.filter(y=>y.id!==id),{id,jenis,nilai,status}]);
      }
    };
    return{
      kategori:aktif("kategori"),bidang:aktif("bidang"),kategoriSemua:semua("kategori"),bidangSemua:semua("bidang"),detail,admin:!!env.admin,
      ubahStatus:async(jenis,nilai,status)=>{
        if(!env.admin||!env.db){notify("Hanya pentadbir boleh mengurus senarai pilihan.","err");return false}
        const x=detail[jenis].find(y=>y.nilai===nilai);
        if(status==="padam"&&x&&x.used>0){notify(`"${nilai}" digunakan dalam ${x.used} rekod. Ia tidak boleh dipadam, hanya diarkibkan.`,"err");return false}
        try{
          await tulisTet(jenis,nilai,status);
          notify(status==="padam"?`"${nilai}" dipadam daripada senarai.`:status==="arkib"?`"${nilai}" diarkibkan. Rekod lama tidak berubah.`:`"${nilai}" diaktifkan semula.`,"ok");
          return true;
        }catch{notify("Gagal menyimpan perubahan. Senarai tidak berubah.","err");return false}
      },
      add:async(jenis,nilai)=>{
        const t=String(nilai||"").trim();if(!t)return null;
        const ada=detail[jenis].find(o=>o.nilai.toLowerCase()===t.toLowerCase());
        if(ada&&ada.status==="aktif"){notify(`"${ada.nilai}" sudah ada dalam senarai dan telah dipilih.`,"info");return ada.nilai}
        if(ada){
          if(!env.admin){notify(`"${ada.nilai}" telah ${ada.status==="padam"?"dipadam":"diarkibkan"} oleh pentadbir. Sila hubungi pentadbir untuk mengaktifkannya semula.`,"err");return null}
          try{await tulisTet(jenis,ada.nilai,"aktif");notify(`"${ada.nilai}" diaktifkan semula dan dipilih.`,"ok");return ada.nilai}
          catch{notify("Gagal mengaktifkan semula pilihan.","err");return null}
        }
        if(!env.db){notify("Storan bersama tidak tersedia. Pilihan baharu TIDAK disimpan.","err");return null}
        const id=`${jenis}-${slug(t)}-${Date.now().toString(36)}`;
        try{await env.db.doc("pilihan/"+id).set({jenis,nilai:t,ownerId:env.me,createdAt:Date.now()});setPil(p=>p.some(x=>x.id===id)?p:[...p,{id,jenis,nilai:t}]);notify(`"${t}" ditambah ke senarai ${jenis}.`,"ok");return t}
        catch{notify("Gagal menambah pilihan baharu. Anda mungkin tiada kebenaran.","err");return null}
      }
    };
  },[rows,pil,tet,env,notify]);
  const canModify=r=>env.admin||(env.me&&r.ownerId===env.me);

  const draftData=()=>({...f,target:f.target,hadir:f.hadir,fotos:slots.map(s=>({src:slotSrc(s),kapsyen:s.kapsyen.trim(),fx:s.fx,fy:s.fy})),createdAt:editRec?.createdAt||Date.now()});

  const onPreview=()=>{
    if(!f.mula||!f.tamat||f.tamat<f.mula){notify("Tarikh tamat tidak boleh sebelum tarikh mula.","err");return}
    if(Number(f.target)<1||Number(f.hadir)<0||isNaN(Number(f.hadir))){notify("Semak jumlah sasaran dan kehadiran sebenar.","err");return}
        setPv(true);
  };

  const simpan=async()=>{
    if(saving)return;
    if(!env.db){notify("Storan bersama tidak tersedia. Rekod TIDAK disimpan. Pastikan anda log masuk dan buka melalui pautan yang dikongsi.","err");return}
    const edit=route.id;
    const dup=rows.find(r=>r.id!==edit&&(r.nama||"").trim().toLowerCase()===f.nama.trim().toLowerCase()&&r.mula===f.mula);
    if(dup){notify("Rekod dengan nama program dan tarikh mula yang sama sudah wujud.","err");return}
    const baru=slots.filter(s=>s.file);
    if(baru.length&&!env.assets){notify("Muat naik gambar tidak tersedia untuk akaun ini. Rekod TIDAK disimpan.","err");return}
    setSaving(true);
    try{
      const fotos=[];
      for(const s of slots){
        if(s.file){const up=await env.assets.upload(s.file);fotos.push({id:up.id,kapsyen:s.kapsyen.trim(),fx:numPos(s.fx),fy:numPos(s.fy)})}
        else fotos.push({id:s.id||null,kapsyen:s.kapsyen.trim(),fx:numPos(s.fx),fy:numPos(s.fy)});
      }
      const id=edit||newId(),old=edit?rows.find(r=>r.id===edit):null;
      const doc={...f,nama:f.nama.trim(),target:Number(f.target),hadir:Number(f.hadir),fotos,
        ownerId:old?old.ownerId:env.me,createdAt:old?old.createdAt:Date.now(),updatedAt:Date.now()};
      if(old&&old.demo)doc.demo=true;
      await env.db.doc("opr/"+id).set(doc);
      try{localStorage.setItem("opr_nama",f.disediakan)}catch{}
      slots.forEach(s=>s.preview&&URL.revokeObjectURL(s.preview));
      setFormFor(null);setPv(false);
      notify("OPR berjaya disimpan.","ok");
      go("lihat-"+id);
    }catch(e){
      notify("Gagal menyimpan: "+((e&&e.message)||"semak kebenaran anda")+". Rekod belum disimpan.","err");
    }finally{setSaving(false)}
  };

  const padam=async()=>{
    const r=del;setDel(null);if(!r)return;
    try{await env.db.doc("opr/"+r.id).delete();notify("Rekod dipadam.","ok");if(route.view==="lihat")go("rekod")}
    catch{notify("Gagal memadam. Anda mungkin tiada kebenaran.","err")}
  };

  const nav=[["dashboard","Dashboard"],["daftar","Daftar OPR"],["rekod","Rekod OPR"],["semakan","Semakan"]];
  const onDelete=r=>setDel(r);
  let page;
  if(!env.ready)page=html`<div className="card empty">Menyambung ke storan bersama...</div>`;
  else if(!env.db)page=html`<div className="card"><h3>Storan bersama tidak tersedia</h3><p>Sistem tidak dapat menyambung ke pangkalan rekod. Sila log masuk akaun Claude dan buka sistem melalui pautan yang dikongsi oleh pentadbir. Tiada rekod akan disimpan sehingga sambungan berjaya.</p></div>`;
  else if(route.view==="dashboard")page=html`<${Dashboard} rows=${rows} env=${env} notify=${notify} onDelete=${onDelete} loaded=${loaded} onUrus=${setUrus}/>`;
  else if(route.view==="rekod")page=html`<${Rekod} rows=${rows} env=${env} notify=${notify} onDelete=${onDelete} loaded=${loaded} onUrus=${setUrus}/>`;
  else if(route.view==="semakan")page=html`<${Semakan} rows=${rows} env=${env} loaded=${loaded}/>`;
  else if(route.view==="lihat")page=html`<${Lihat} r=${rows.find(x=>x.id===route.id)} env=${env} notify=${notify} onDelete=${onDelete}/>`;
  else if(route.view==="daftar"){
    if(route.id&&!loaded)page=html`<div className="card empty">Memuatkan rekod...</div>`;
    else if(route.id&&!editRec)page=html`<div className="card empty">Rekod tidak dijumpai.</div>`;
    else if(route.id&&!canModify(editRec))page=html`<div className="card empty">Anda tidak mempunyai kebenaran mengedit laporan ini.</div>`;
    else page=html`<${Daftar} f=${f} setF=${setF} slots=${slots} setSlots=${setSlots} editId=${route.id} env=${env} notify=${notify} onPreview=${onPreview} rows=${rows} autoFoto=${autoFoto} onToggleFoto=${onToggleFoto}/>`;
  }

  const dd=pv?draftData():null;
  return html`<${OptCtx.Provider} value=${opts}><div>
    <header className="top"><div className="in">
      <img src=${window.OPR_LOGO||"logo.png"} alt="Lencana SK LB Johnson"/>
      <div><div className="t1">SISTEM PENGURUSAN OPR DIGITAL</div><div className="t2">SEKOLAH KEBANGSAAN LB JOHNSON</div></div>
      <nav className="nav">${nav.map(([k,l])=>html`<button key=${k} className=${route.view===k||(k==="rekod"&&route.view==="lihat")?"on":""} onClick=${()=>go(k)}>${l}</button>`)}</nav>
    </div></header>
    <main>${page}</main>

    ${pv&&html`<div className="ov"><div className="panel">
      <div className="page-h" style=${{margin:"0 0 8px"}}><h2 style=${{color:"var(--navy)"}}>Pratonton OPR (A4, satu halaman)</h2></div>
      <${ReportActions} d=${dd} env=${env} notify=${notify} extra=${html`<${React.Fragment}>
        <button className="btn" onClick=${()=>setPv(false)} disabled=${saving}>Kembali edit</button>
        <button className="btn pri" onClick=${simpan} disabled=${saving}>${saving?"Menyimpan...":(route.id?"Simpan perubahan":"Simpan OPR")}</button>
      <//>`}/>
      <${A4View} d=${dd}/>
    </div></div>`}

    ${urus&&html`<${UrusModal} jenis=${urus} onClose=${()=>setUrus(null)}/>`}

    ${del&&html`<div className="ov"><div className="panel dlg">
      <h3 style=${{color:"var(--navy)",marginBottom:"8px"}}>Padam rekod?</h3>
      <p>OPR "${del.nama}" akan dipadam secara kekal dan tidak boleh dikembalikan.</p>
      <div className="bar"><button className="btn bad" onClick=${padam}>Ya, padam</button><button className="btn" onClick=${()=>setDel(null)}>Batal</button></div>
    </div></div>`}

    <div className="toasts" aria-live="polite">${toasts.map(t=>html`<div key=${t.id} className=${"toast "+(t.type==="err"?"err":t.type==="info"?"info":"")}>${t.text}</div>`)}</div>
  </div><//>`;
}

function start(d){ReactDOM.createRoot(document.getElementById("root")).render(html`<${App} init=${d||{}}/>`)}
const boot=()=>{if(self.claude?.hot?.ready)self.claude.hot.ready(start);else start(self.claude?.hot?.data??{})};
// versi Google Apps Script menetapkan OPR_DEFER dan memanggil OPR_BOOT selepas pengesahan akaun
if(window.OPR_DEFER)window.OPR_BOOT=boot;else boot();
