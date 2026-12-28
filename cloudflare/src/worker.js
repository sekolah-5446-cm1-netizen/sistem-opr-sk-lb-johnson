// Pelayan Sistem OPR SK LB Johnson untuk Cloudflare Pages Functions + D1.
// Semua semakan kebenaran dibuat di sini (setara dengan apps-script/Code.gs).
const KOLEKSI = ['opr', 'pilihan', 'tetapan'];
const HAD_JSON = 179900;
const HAD_FOTO = 1400000;   // aksara base64

class Tolak extends Error {}
const tolak = (m) => { throw new Tolak('TIDAK_DIBENARKAN: ' + m); };

/* ---------------------------------------------------------------- identiti: kod sekolah + ID peranti + PIN pentadbir */
const samaSelamat = (a, b) => {
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
};

/* Kod sekolah dan PIN boleh ditukar dalam sistem (disimpan sebagai cincang dalam jadual meta).
   Jika belum pernah ditukar, nilai Secret Cloudflare (KOD_SEKOLAH, ADMIN_PIN) digunakan. */
const ITER = 10000;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function cincang(nilai, garam) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(nilai), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(garam), iterations: ITER }, k, 256));
}
const norm = (jenis, v) => (jenis === 'kod' ? String(v || '').trim().toLowerCase() : String(v || '').trim());
const dariEnv = (env, jenis) => (jenis === 'kod' ? env.KOD_SEKOLAH : env.ADMIN_PIN);
async function simpanRahsia(env, jenis, nilai) {
  const g = hex(crypto.getRandomValues(new Uint8Array(16)));
  const h = await cincang(norm(jenis, nilai), g);
  await env.DB.prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(jenis + '_h', g + ':' + h).run();
}
async function adaRahsia(env, jenis) {
  const r = await env.DB.prepare('SELECT v FROM meta WHERE k = ?').bind(jenis + '_h').first();
  return r ? 'sistem' : (dariEnv(env, jenis) ? 'cloudflare' : null);
}
async function semakRahsia(env, jenis, input) {
  const r = await env.DB.prepare('SELECT v FROM meta WHERE k = ?').bind(jenis + '_h').first();
  const n = norm(jenis, input);
  if (r) { const [g, h] = r.v.split(':'); return samaSelamat(await cincang(n, g), h); }
  const e = dariEnv(env, jenis);
  return !!e && samaSelamat(n, norm(jenis, e));
}

async function sekat(env, ip) {   // had cubaan salah: 15 kali dalam 15 minit bagi setiap alamat IP
  const r = await env.DB.prepare('SELECT n, t FROM gagal WHERE ip = ?').bind(ip).first();
  return !!r && r.n >= 15 && Date.now() - r.t < 15 * 60e3;
}
async function catatGagal(env, ip) {
  const r = await env.DB.prepare('SELECT n, t FROM gagal WHERE ip = ?').bind(ip).first();
  const baru = !r || Date.now() - r.t >= 15 * 60e3;
  await env.DB.prepare('INSERT INTO gagal (ip, n, t) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET n = ?, t = ?')
    .bind(ip, Date.now(), baru ? 1 : r.n + 1, baru ? Date.now() : r.t).run();
}

// Pulangkan { emel: <ID peranti>, peranan: 'guru'|'admin' }. Lempar ralat jika kod salah.
async function identiti(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'tempatan';
  if (!(await adaRahsia(env, 'kod'))) throw new Tolak('KOD_BELUM_DITETAPKAN: Pentadbir belum menetapkan kod sekolah (KOD_SEKOLAH di Cloudflare).');
  if (await sekat(env, ip)) throw new Tolak('TERLALU_BANYAK_CUBAAN: Terlalu banyak cubaan salah. Cuba lagi selepas 15 minit.');
  const kod = request.headers.get('x-kod') || '';
  if (!(await semakRahsia(env, 'kod', kod))) {
    if (kod) await catatGagal(env, ip);
    throw new Tolak('KOD_SALAH: Kod sekolah tidak betul.');
  }
  const dev = request.headers.get('x-dev') || '';
  if (!/^[a-f0-9]{32}$/.test(dev)) throw new Tolak('TIADA_PERANTI: ID peranti tidak sah. Muat semula halaman.');
  let peranan = 'guru';
  const pin = request.headers.get('x-admin') || '';
  if (pin) {
    if (await semakRahsia(env, 'pin', pin)) peranan = 'admin';
    else { await catatGagal(env, ip); throw new Tolak('PIN_SALAH: PIN pentadbir tidak betul.'); }
  }
  return { emel: dev, peranan };
}

/* ---------------------------------------------------------------- pangkalan data */
let siap = false;
async function sediakan(env) {
  if (!siap) {
    await env.DB.batch([
      env.DB.prepare('CREATE TABLE IF NOT EXISTS gagal (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL)'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS dokumen (koleksi TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, dikemas TEXT, PRIMARY KEY (koleksi, id))'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS foto (id TEXT PRIMARY KEY, data TEXT NOT NULL, oleh TEXT, dibuat TEXT)'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)')
    ]);
    siap = true;
  }
}
const versi = async (env) => { const r = await env.DB.prepare("SELECT v FROM meta WHERE k = 'ver'").first(); return r ? Number(r.v) : 0; };
const naikVersi = async (env) => {
  await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('ver', '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1").run();
  return versi(env);
};
const ambilDok = async (env, k, id) => {
  const r = await env.DB.prepare('SELECT json FROM dokumen WHERE koleksi = ? AND id = ?').bind(k, id).first();
  return r ? JSON.parse(r.json) : null;
};

/* ---------------------------------------------------------------- fungsi API */
const API = {
  async mula(env, u) { return { emel: u.emel, peranan: u.peranan }; },

  async muatSemua(env, u, [verKlien]) {
    const v = await versi(env);
    if (verKlien !== null && verKlien !== undefined && Number(verKlien) === v) return { ver: v, sama: true };
    const out = { ver: v, sama: false, opr: [], pilihan: [], tetapan: [] };
    const { results } = await env.DB.prepare('SELECT koleksi, id, json FROM dokumen').all();
    for (const r of results) if (out[r.koleksi]) out[r.koleksi].push({ id: r.id, data: JSON.parse(r.json) });
    return out;
  },

  async tulis(env, u, [op, path, data]) {
    const adm = u.peranan === 'admin';
    const p = String(path || '').split('/'), k = p[0], id = p[1];
    if (p.length !== 2 || !KOLEKSI.includes(k) || !/^[A-Za-z0-9_-]{1,100}$/.test(id || '')) tolak('Laluan tidak sah.');
    if (!['set', 'update', 'delete'].includes(op)) tolak('Operasi tidak sah.');
    const ada = await ambilDok(env, k, id), milik = !!ada && ada.ownerId === u.emel;
    if (op !== 'delete') {
      if (!data || typeof data !== 'object' || Array.isArray(data)) tolak('Data tidak sah.');
      if (JSON.stringify(data).length > HAD_JSON) tolak('Data terlalu besar.');
    }
    if (k === 'opr') {
      if (op === 'set') {
        if (ada) { if (!(adm || (milik && data.ownerId === ada.ownerId))) tolak('Anda hanya boleh mengedit laporan sendiri.'); }
        else if (data.ownerId !== u.emel) tolak('ownerId mesti emel anda.');
      } else if (op === 'update') {
        if (!ada) tolak('Rekod tiada.');
        const kunci = Object.keys(data), hanyaSemakan = kunci.length > 0 && kunci.every((x) => x === 'sigB' || x === 'disemak');
        if (!(adm || milik || hanyaSemakan)) tolak('Anda tidak boleh mengubah laporan ini.');
        if (!adm && milik && !hanyaSemakan && data.ownerId && data.ownerId !== ada.ownerId) tolak('Hak milik tidak boleh dipindahkan.');
      } else if (op === 'delete') {
        if (!ada) return { ver: await versi(env) };
        if (!(adm || milik)) tolak('Anda hanya boleh memadam laporan sendiri.');
      }
    } else if (k === 'pilihan') {
      if (op === 'set' && !ada) { if (data.ownerId !== u.emel) tolak('ownerId mesti emel anda.'); }
      else if (!adm) tolak('Hanya pentadbir boleh mengubah atau memadam pilihan.');
    } else if (k === 'tetapan') {
      if (!adm) tolak('Hanya pentadbir boleh mengurus tetapan pilihan.');
    }
    if (op === 'delete') {
      await env.DB.prepare('DELETE FROM dokumen WHERE koleksi = ? AND id = ?').bind(k, id).run();
    } else {
      if (op === 'update' && !ada) tolak('Rekod tiada.');
      const isi = op === 'update' ? Object.assign({}, ada, data) : data;
      const j = JSON.stringify(isi);
      if (j.length > HAD_JSON) tolak('Data terlalu besar.');
      await env.DB.prepare('INSERT INTO dokumen (koleksi, id, json, dikemas) VALUES (?, ?, ?, ?) ON CONFLICT(koleksi, id) DO UPDATE SET json = excluded.json, dikemas = excluded.dikemas')
        .bind(k, id, j, new Date().toISOString()).run();
    }
    return { ver: await naikVersi(env) };
  },

  async statusKod(env, u) {
    if (u.peranan !== 'admin') tolak('Hanya pentadbir.');
    return { kod: await adaRahsia(env, 'kod'), pin: await adaRahsia(env, 'pin') };
  },

  async simpanKod(env, u, [jenis, nilai]) {
    if (u.peranan !== 'admin') tolak('Hanya pentadbir.');
    if (jenis !== 'kod' && jenis !== 'pin') tolak('Jenis tidak sah.');
    const n = norm(jenis, nilai);
    if (n.length < 6 || n.length > 40) tolak('Panjang mesti 6 hingga 40 aksara.');
    const lain = jenis === 'kod' ? 'pin' : 'kod';
    if (await semakRahsia(env, lain, n)) tolak('Kod guru dan PIN pentadbir mesti berbeza.');
    await simpanRahsia(env, jenis, n);
    return { jenis };
  },

  async simpanFoto(env, u, [dataUrl]) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUrl || ''));
    if (!m) tolak('Hanya gambar JPEG dibenarkan.');
    if (m[1].length > HAD_FOTO) tolak('Gambar terlalu besar.');
    const id = 'f' + crypto.randomUUID().replace(/-/g, '');
    await env.DB.prepare('INSERT INTO foto (id, data, oleh, dibuat) VALUES (?, ?, ?, ?)').bind(id, m[1], u.emel, new Date().toISOString()).run();
    return { id };
  },

  async ambilFoto(env, u, [id]) {
    if (!/^f[a-f0-9]{32}$/.test(String(id || ''))) tolak('ID gambar tidak sah.');
    const r = await env.DB.prepare('SELECT data FROM foto WHERE id = ?').bind(id).first();
    if (!r) tolak('Gambar tidak dijumpai.');
    return 'data:image/jpeg;base64,' + r.data;
  }
};

const balas = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function onRequestPost({ request, env, params }) {
  const fn = String(params.fn || '');
  if (!Object.prototype.hasOwnProperty.call(API, fn)) return balas({ err: 'Fungsi tidak dikenali.' }, 404);
  let args = [];
  try { const b = await request.json(); args = Array.isArray(b.args) ? b.args : []; } catch (e) { return balas({ err: 'Permintaan tidak sah.' }, 400); }
  try {
    await sediakan(env);
    const u = await identiti(request, env);
    return balas({ ok: (await API[fn](env, u, args)) ?? null });
  } catch (e) {
    if (e instanceof Tolak) return balas({ err: e.message });
    console.error(e);
    return balas({ err: 'Ralat pelayan. Cuba lagi.' }, 500);
  }
}

export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (u.pathname.startsWith('/api/')) {
      if (request.method !== 'POST') return new Response('Kaedah tidak dibenarkan', { status: 405 });
      return onRequestPost({ request, env, params: { fn: u.pathname.slice(5) } });
    }
    return env.ASSETS.fetch(request);
  }
};
