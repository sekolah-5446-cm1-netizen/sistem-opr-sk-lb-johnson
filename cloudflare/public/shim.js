/* Lapisan sambungan Cloudflare (Pages Functions + D1) untuk Sistem OPR SK LB Johnson.
   app.js bercakap dengan "window.claude.use(...)". Fail ini menyediakan antara muka yang sama
   menggunakan fungsi pelayan dalam functions/api/[fn].js. */
(function () {
  "use strict";
  const KOLEKSI = ["opr", "pilihan", "tetapan"];
  const root = document.getElementById("root");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LOGO = () => window.OPR_LOGO || "";

  const css = `
  .fb-gate{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:#e4e9f2;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#14213d}
  .fb-card{background:#e4e9f2;border-radius:22px;box-shadow:8px 8px 18px #bcc4d6,-8px -8px 18px #fff;padding:28px;max-width:440px;width:100%;text-align:center;border-top:5px solid #c59d2e}
  .fb-card img{width:84px;height:84px}
  .fb-card h1{font-size:1.05rem;margin:10px 0 2px;color:#0b2a5b}
  .fb-card p{color:#56607a;font-size:.92rem;margin:6px 0 16px;line-height:1.5}
  .fb-btn{border:0;border-radius:14px;padding:12px 18px;font:inherit;font-weight:700;cursor:pointer;background:linear-gradient(135deg,#0b2a5b,#143a7a);color:#fff;box-shadow:4px 4px 9px #bcc4d6,-4px -4px 9px #fff}
  .fb-btn.alt{background:#e4e9f2;color:#0b2a5b}
  .fb-err{color:#b3261e;font-size:.88rem;margin-top:12px}
  .fb-pill{position:fixed;left:10px;bottom:10px;z-index:80;background:#fff;border-radius:99px;box-shadow:0 4px 14px rgba(0,0,0,.25);padding:5px 6px 5px 12px;font:12px system-ui,sans-serif;color:#14213d;display:flex;gap:6px;align-items:center;max-width:calc(100vw - 20px)}
  .fb-pill span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:190px}
  .fb-pill button{border:0;border-radius:99px;padding:5px 10px;background:#c59d2e;color:#1a1a1a;cursor:pointer;font:inherit}
  .fb-ov{position:fixed;inset:0;background:rgba(11,42,91,.55);z-index:95;overflow:auto;padding:16px;font-family:system-ui,sans-serif}
  .fb-panel{background:#e4e9f2;border-radius:20px;max-width:520px;margin:8vh auto;padding:18px;box-shadow:8px 8px 18px #bcc4d6,-8px -8px 18px #fff;color:#14213d}
  .fb-panel h2{margin:0 0 6px;color:#0b2a5b;font-size:1.1rem}
  .fb-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:12px;box-shadow:3px 3px 7px #bcc4d6,-3px -3px 7px #fff;margin:8px 0;font-size:.9rem;word-break:break-all}
  .fb-panel input{width:100%;border:0;border-radius:12px;padding:10px 12px;font:inherit;background:#e4e9f2;box-shadow:inset 4px 4px 9px #bcc4d6,inset -4px -4px 9px #fff}
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  function gate(html) { root.innerHTML = `<div class="fb-gate"><div class="fb-card"><img src="${LOGO()}" alt="Lencana SK LB Johnson"><h1>SISTEM PENGURUSAN OPR DIGITAL</h1><div style="font-weight:800;color:#0b2a5b;letter-spacing:.04em">SEKOLAH KEBANGSAAN LB JOHNSON</div>${html}</div></div>`; }

  const LS = { get: k => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
  let dev = LS.get("opr_dev");
  if (!/^[a-f0-9]{32}$/.test(dev)) { dev = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, "0")).join(""); LS.set("opr_dev", dev); }
  const call = async (fn, args) => {
    let res;
    const h = { "content-type": "application/json", "x-dev": dev, "x-kod": LS.get("opr_kod") };
    if (LS.get("opr_pin")) h["x-admin"] = LS.get("opr_pin");
    try {
      res = await fetch('/api/' + fn, { method: 'POST', headers: h, body: JSON.stringify({ args: args || [] }) });
    } catch (e) { throw new Error('Tiada sambungan internet. Cuba lagi.'); }
    let j;
    try { j = await res.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang betul. Cuba lagi.'); }
    if (j.err) throw new Error(j.err);
    return j.ok;
  };
  const bersih = s => String(s || "").replace(/^Error:\s*/, "");
  const clone = o => JSON.parse(JSON.stringify(o));

  let cur = null;

  /* ---------- simpanan dokumen + pengundian berkala ---------- */
  const store = { opr: [], pilihan: [], tetapan: [] }, subs = { opr: new Set(), pilihan: new Set(), tetapan: new Set() };
  let ver = null, loaded = false, muatBerjalan = null;
  function snap(k) { return { docs: store[k].map(d => ({ id: d.id, data: () => clone(d.data) })) }; }
  function emit(k) { const s = snap(k); subs[k].forEach(x => { try { x.ok(s); } catch (e) { console.error(e); } }); }
  async function muat(paksa) {
    if (muatBerjalan && !paksa) return muatBerjalan;
    const p = (async () => {
      const r = await call("muatSemua", [paksa ? null : ver]);
      if (r.sama) return;
      ver = r.ver; KOLEKSI.forEach(k => { store[k] = r[k] || []; }); loaded = true; KOLEKSI.forEach(emit);
    })();
    muatBerjalan = p; try { await p; } finally { muatBerjalan = null; }
  }
  setInterval(() => { if (cur && document.visibilityState === "visible") muat().catch(e => console.warn("muat:", e.message)); }, 15000);
  document.addEventListener("visibilitychange", () => { if (cur && document.visibilityState === "visible") muat().catch(() => {}); });

  const tulis = async (op, path, d) => { await call("tulis", [op, path, d == null ? null : clone(d)]); await muat(true); };
  const dbApi = {
    collection: k => ({
      onSnapshot: (ok, err) => {
        const s = { ok, err }; subs[k].add(s);
        if (loaded) setTimeout(() => ok(snap(k)), 0);
        else muat(true).catch(e => err && err(e));
        return () => subs[k].delete(s);
      }
    }),
    doc: path => ({ set: d => tulis("set", path, d), update: d => tulis("update", path, d), delete: () => tulis("delete", path, null) })
  };

  /* ---------- gambar (Drive) ---------- */
  const fotoCache = new Map();
  window.OPR_BLOB = id => "fs:" + id;
  window.OPR_FETCH_FOTO = id => {
    if (fotoCache.has(id)) return fotoCache.get(id);
    const p = call("ambilFoto", [id]); fotoCache.set(id, p); p.catch(() => fotoCache.delete(id)); return p;
  };
  function kecilkan(blob) {
    return createImageBitmap(blob).then(bm => {
      let max = 1100, q = 0.8, url = "";
      for (let i = 0; i < 5; i++) {
        const k = Math.min(1, max / Math.max(bm.width, bm.height)), c = document.createElement("canvas");
        c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height);
        url = c.toDataURL("image/jpeg", q);
        if (url.length < 900000) break;
        max = Math.round(max * 0.8); q = Math.max(0.55, q - 0.07);
      }
      return url;
    });
  }
  const assetsApi = {
    upload: async blob => {
      const data = await kecilkan(blob), r = await call("simpanFoto", [data]);
      fotoCache.set(r.id, Promise.resolve(data));
      return { id: r.id, url: "" };
    }
  };
  const downloadsApi = {
    save: async ({ filename, data }) => {
      const b = data instanceof Blob ? data : new Blob([data]);
      const u = URL.createObjectURL(b), a = document.createElement("a");
      a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 15000);
      return { status: "saved" };
    }
  };
  const userApi = { id: async () => cur.email, canEdit: async () => !!cur.admin };
  window.claude = { use: async n => ({ db: dbApi, user: userApi, assets: assetsApi, downloads: downloadsApi })[n] || null };

  /* ---------- pentadbir ---------- */
  function tetapanKod() {
    const ov = document.createElement("div"); ov.className = "fb-ov";
    ov.innerHTML = `<div class="fb-panel"><h2>Tetapan kod</h2>
      <div style="font-size:.85rem;color:#56607a">Kod guru ditaip oleh semua guru sekali pada setiap telefon. PIN pentadbir hanya untuk anda. Panjang 6 hingga 40 aksara, dan kedua-duanya mesti berbeza.</div>
      <div id="fb-st" style="font-size:.8rem;color:#56607a;margin-top:8px"></div>
      <label style="display:block;margin:14px 0 4px;font-weight:700">Kod guru baharu</label>
      <div style="display:flex;gap:8px"><input id="fb-nk" type="text" autocomplete="off" autocapitalize="none" maxlength="40" placeholder="cth: Johnson2027"><button class="fb-btn" id="fb-sk">Simpan</button></div>
      <label style="display:block;margin:14px 0 4px;font-weight:700">PIN pentadbir baharu</label>
      <div style="display:flex;gap:8px"><input id="fb-np" type="text" autocomplete="off" autocapitalize="none" maxlength="40" placeholder="PIN baharu"><button class="fb-btn" id="fb-sp">Simpan</button></div>
      <div class="fb-err" id="fb-te" role="alert"></div><div id="fb-ok" style="color:#1d7a4d;font-size:.9rem;margin-top:10px;font-weight:600"></div>
      <div style="margin-top:14px"><button class="fb-btn alt" id="fb-tt">Tutup</button></div></div>`;
    document.body.appendChild(ov);
    const er = ov.querySelector("#fb-te"), ok = ov.querySelector("#fb-ok");
    const sumber = x => x === "sistem" ? "ditetapkan dalam sistem" : x === "cloudflare" ? "nilai asal Cloudflare" : "belum ditetapkan";
    call("statusKod").then(r => { ov.querySelector("#fb-st").textContent = "Kod guru: " + sumber(r.kod) + ". PIN: " + sumber(r.pin) + "."; }).catch(() => {});
    async function simpan(jenis, input, soalan) {
      er.textContent = ""; ok.textContent = "";
      const v = input.value.trim();
      if (v.length < 6) { er.textContent = "Mesti sekurang-kurangnya 6 aksara."; return; }
      if (!confirm(soalan)) return;
      try {
        await call("simpanKod", [jenis, v]);
        LS.set(jenis === "kod" ? "opr_kod" : "opr_pin", v);   // peranti pentadbir terus guna nilai baharu
        input.value = "";
        ok.textContent = jenis === "kod" ? "Kod guru ditukar. Beritahu guru supaya menaip kod baharu." : "PIN pentadbir ditukar.";
        call("statusKod").then(r => { ov.querySelector("#fb-st").textContent = "Kod guru: " + sumber(r.kod) + ". PIN: " + sumber(r.pin) + "."; }).catch(() => {});
      } catch (e) { er.textContent = bersih(e.message).replace(/^[A-Z_]+:\s*/, ""); }
    }
    ov.querySelector("#fb-sk").onclick = () => simpan("kod", ov.querySelector("#fb-nk"), "Tukar kod guru? Semua guru perlu menaip kod baharu pada telefon masing-masing.");
    ov.querySelector("#fb-sp").onclick = () => simpan("pin", ov.querySelector("#fb-np"), "Tukar PIN pentadbir? PIN lama tak boleh digunakan lagi.");
    ov.querySelector("#fb-tt").onclick = () => ov.remove();
  }
  function pill() {
    const d = document.createElement("div"); d.className = "fb-pill";
    d.innerHTML = cur.admin
      ? `<span>Pentadbir</span><button id="fb-tk">Tetapan kod</button><button id="fb-pin">Keluar pentadbir</button>`
      : `<span>Guru</span><button id="fb-pin">Pentadbir</button>`;
    document.body.appendChild(d);
    if (cur.admin) document.getElementById("fb-tk").onclick = tetapanKod;
    document.getElementById("fb-pin").onclick = () => {
      if (cur.admin) { LS.del("opr_pin"); location.reload(); return; }
      const p = prompt("Masukkan PIN pentadbir:");
      if (p) { LS.set("opr_pin", p.trim()); location.reload(); }
    };
  }

  /* ---------- permulaan ---------- */
  function mintaKod(mesej) {
    gate(`<p>Masukkan kod sekolah yang diberi pentadbir. Anda hanya perlu menaipnya sekali pada telefon ini.</p>
      <input id="fb-kod" type="password" autocomplete="off" autocapitalize="none" placeholder="Kod sekolah" aria-label="Kod sekolah" style="text-align:center">
      <div style="margin-top:14px"><button class="fb-btn" id="fb-masuk">Masuk</button></div>
      <div class="fb-err">${esc(mesej || "")}</div>`);
    const i = document.getElementById("fb-kod");
    const hantar = () => { if (!i.value.trim()) return; LS.set("opr_kod", i.value.trim()); mula(); };
    document.getElementById("fb-masuk").onclick = hantar;
    i.onkeydown = e => { if (e.key === "Enter") hantar(); };
    i.focus();
  }
  async function mula() {
    gate(`<p>Menyemak...</p>`);
    if (!LS.get("opr_kod")) return mintaKod("");
    try {
      const m = await call("mula");
      cur = { email: m.emel, admin: m.peranan === "admin" };
      await muat(true);
      root.innerHTML = ""; pill();
      window.OPR_BOOT();
    } catch (e) {
      const t = bersih(e.message);
      if (/KOD_SALAH/.test(t)) { LS.del("opr_kod"); return mintaKod("Kod sekolah tidak betul. Cuba lagi."); }
      if (/PIN_SALAH/.test(t)) { LS.del("opr_pin"); return mintaKod("PIN pentadbir tidak betul. Masukkan kod sekolah untuk masuk sebagai guru."); }
      if (/TERLALU_BANYAK/.test(t)) { return gate(`<div class="fb-err">${esc(t.replace(/^[A-Z_]+:\s*/, ""))}</div>`); }
      gate(`<p>Sistem tidak dapat dimulakan.</p><div class="fb-err">${esc(t.replace(/^[A-Z_]+:\s*/, ""))}</div><div style="margin-top:14px"><button class="fb-btn alt" onclick="location.reload()">Cuba lagi</button></div>`);
    }
  }
  mula();
})();
