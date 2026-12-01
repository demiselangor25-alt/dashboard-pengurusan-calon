// Logik zon: kumpulkan cawangan, UDM dan rekod lapangan mengikut zon.
// Zon bagi setiap cawangan datang dari lajur "Zon" tab DUN; nama, warna dan titik peta dari tab "Zon".

export const TANPA_ZON = 'tiada';
const WARNA_LALAI = ['#2563EB', '#0D9488', '#D97706', '#16A34A', '#9333EA', '#DB2777', '#DC2626', '#0891B2', '#65A30D', '#7C3AED'];

const kecil = (s) => String(s ?? '').trim().toLowerCase();

function susunId(a, b) {
  const na = Number(a), nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return String(a).localeCompare(String(b));
}

/** Label penuh zon, contoh "Zon 3 · Kuang". */
export function labelZon(z) {
  if (!z) return '';
  if (z.id === TANPA_ZON) return 'Tanpa zon';
  return `Zon ${z.id}${z.nama ? ' · ' + z.nama : ''}`;
}

/**
 * Sediakan struktur zon bagi data satu DUN.
 * Pulang { ada, senarai, ikutId, zonCawangan(c), zonUdm(u), zonRekod(r), udmDalam(u, id), cawanganDalam(u, id) }.
 */
export function sediaZon(data) {
  const ikutId = new Map();
  const tambah = (id, asal = {}) => {
    if (!ikutId.has(id)) {
      ikutId.set(id, { id, nama: asal.nama || '', warna: asal.warna || '', lokaliti: [...(asal.lokaliti || [])], bilUdm: 0, bilCawangan: 0 });
    }
    return ikutId.get(id);
  };
  (data.zon || []).forEach((z) => { if (z && String(z.id ?? '').trim()) tambah(String(z.id).trim(), z); });

  const infoUdm = new Map();
  let tanpa = 0;
  (data.udm || []).forEach((u) => {
    const perZon = new Map();
    (u.cawangan || []).forEach((c) => {
      const id = String(c.zon ?? '').trim();
      if (id) tambah(id);
      const k = id || TANPA_ZON;
      if (!id) tanpa++;
      if (!perZon.has(k)) perZon.set(k, []);
      perZon.get(k).push(c);
    });
    let utama = TANPA_ZON, maks = 0;
    perZon.forEach((senarai, id) => {
      if (id !== TANPA_ZON && senarai.length > maks) { maks = senarai.length; utama = id; }
    });
    infoUdm.set(u.udm, { perZon, utama });
  });

  const senarai = [...ikutId.values()].sort((a, b) => susunId(a.id, b.id));
  senarai.forEach((z, i) => {
    if (!/^#[0-9a-f]{6}$/i.test(z.warna)) z.warna = WARNA_LALAI[i % WARNA_LALAI.length];
  });
  infoUdm.forEach((info) => {
    info.perZon.forEach((caw, id) => {
      const z = ikutId.get(id);
      if (!z) return;
      z.bilUdm += 1;
      z.bilCawangan += caw.length;
    });
  });
  if (tanpa && senarai.length) {
    const t = { id: TANPA_ZON, nama: '', warna: '#8A948D', lokaliti: [], bilUdm: 0, bilCawangan: tanpa };
    infoUdm.forEach((info) => { if (info.perZon.has(TANPA_ZON)) t.bilUdm += 1; });
    ikutId.set(TANPA_ZON, t);
    senarai.push(t);
  }

  const udmIkutNama = new Map((data.udm || []).map((u) => [u.udm, u]));

  function zonRekod(r) {
    const u = udmIkutNama.get(r.udm);
    if (!u) return TANPA_ZON;
    const info = infoUdm.get(u.udm);
    const kod = String(r.kod || '').trim();
    let c = kod ? u.cawangan.find((x) => x.kod === kod) : null;
    if (!c && r.cawangan) {
      const n = kecil(r.cawangan);
      c = u.cawangan.find((x) => kecil(x.nama) === n) ||
        u.cawangan.find((x) => x.nama.length > 5 && n.includes(kecil(x.nama)));
    }
    if (c && String(c.zon ?? '').trim()) return String(c.zon).trim();
    return info ? info.utama : TANPA_ZON;
  }

  return {
    ada: senarai.some((z) => z.id !== TANPA_ZON),
    senarai,
    ikutId,
    zonUdm: (u) => [...(infoUdm.get(u.udm)?.perZon.keys() || [])].filter((id) => ikutId.has(id)).sort(susunId),
    udmDalam: (u, id) => id === 'semua' || Boolean(infoUdm.get(u.udm)?.perZon.has(id)),
    cawanganDalam: (u, id) => (id === 'semua' ? u.cawangan : infoUdm.get(u.udm)?.perZon.get(id) || []),
    zonRekod,
  };
}
