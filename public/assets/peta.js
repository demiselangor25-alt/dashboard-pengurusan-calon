// Peta zon (Leaflet dari unpkg, dikunci dengan SRI; jubin peta dari CARTO / OpenStreetMap).
import { esc } from './umum.js';
import { labelZon, TANPA_ZON } from './zon.js';

const LEAFLET = {
  css: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  cssSri: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=',
  js: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  jsSri: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=',
};

let janjiLeaflet = null;
function muatLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (janjiLeaflet) return janjiLeaflet;
  janjiLeaflet = new Promise((ok, gagal) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = LEAFLET.css;
    css.integrity = LEAFLET.cssSri;
    css.crossOrigin = '';
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src = LEAFLET.js;
    js.integrity = LEAFLET.jsSri;
    js.crossOrigin = '';
    js.onload = () => (window.L ? ok(window.L) : gagal(new Error('Leaflet tidak dimuatkan.')));
    js.onerror = () => { janjiLeaflet = null; gagal(new Error('Peta tidak dapat dimuatkan. Semak sambungan internet.')); };
    document.head.appendChild(js);
  });
  return janjiLeaflet;
}

/** Hull cembung (monotone chain) bagi titik [lat, lng]. */
function hull(titik) {
  const p = [...titik].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  if (p.length < 3) return p;
  const silang = (o, a, b) => (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
  const bawah = [];
  for (const t of p) { while (bawah.length >= 2 && silang(bawah[bawah.length - 2], bawah[bawah.length - 1], t) <= 0) bawah.pop(); bawah.push(t); }
  const atas = [];
  for (const t of [...p].reverse()) { while (atas.length >= 2 && silang(atas[atas.length - 2], atas[atas.length - 1], t) <= 0) atas.pop(); atas.push(t); }
  return bawah.slice(0, -1).concat(atas.slice(0, -1));
}

/** Kembangkan poligon sedikit dari pusatnya supaya penanda tidak berada di tepi. */
function kembang(poli, jarak = 0.0028) {
  const lat = poli.reduce((a, t) => a + t[0], 0) / poli.length;
  const lng = poli.reduce((a, t) => a + t[1], 0) / poli.length;
  return poli.map(([a, b]) => {
    const da = a - lat, db = b - lng;
    const d = Math.hypot(da, db) || 1;
    return [a + (da / d) * jarak, b + (db / d) * jarak];
  });
}

export class PetaZon {
  constructor(el, onPilih) {
    this.el = el;
    this.onPilih = onPilih;
    this.peta = null;
    this.lapisan = new Map();
    this.had = new Map();
    this.pilih = 'semua';
  }

  async lukis(senaraiZon, pilih) {
    this.pilih = pilih;
    let L;
    try {
      L = await muatLeaflet();
    } catch (err) {
      this.el.innerHTML = `<div class="peta-ralat">${esc(err.message)}</div>`;
      return;
    }
    const adaTitik = senaraiZon.some((z) => z.id !== TANPA_ZON && z.lokaliti.some((t) => Number.isFinite(t.lat) && Number.isFinite(t.lng)));
    if (!adaTitik) {
      if (this.peta) { this.peta.remove(); this.peta = null; }
      this.lapisan.clear();
      this.el.innerHTML = '<div class="peta-ralat">Belum ada koordinat lokaliti dalam tab Zon. Isi lajur Latitud dan Longitud untuk papar peta.</div>';
      return;
    }
    if (!this.peta) {
      this.el.innerHTML = '';
      this.peta = L.map(this.el, { scrollWheelZoom: false, zoomSnap: 0.5 });
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      }).addTo(this.peta);
      this.peta.on('focus click', () => this.peta.scrollWheelZoom.enable());
      this.peta.on('blur mouseout', () => this.peta.scrollWheelZoom.disable());
    }
    this.lapisan.forEach((g) => g.remove());
    this.lapisan.clear();
    this.had.clear();

    senaraiZon.filter((z) => z.id !== TANPA_ZON).forEach((z) => {
      const titik = z.lokaliti.filter((t) => Number.isFinite(t.lat) && Number.isFinite(t.lng));
      if (!titik.length) return;
      const g = L.featureGroup();
      const pts = titik.map((t) => [t.lat, t.lng]);
      let kawasan;
      if (pts.length >= 3) kawasan = L.polygon(kembang(hull(pts)), { color: z.warna, weight: 2, fillColor: z.warna, fillOpacity: 0.12, smoothFactor: 1 });
      else kawasan = L.featureGroup(pts.map((p) => L.circle(p, { radius: 380, color: z.warna, weight: 2, fillColor: z.warna, fillOpacity: 0.12 })));
      kawasan.addTo(g);
      titik.forEach((t) => {
        L.circleMarker([t.lat, t.lng], { radius: 7, color: '#fff', weight: 2, fillColor: z.warna, fillOpacity: 1 })
          .bindTooltip(`<strong>${esc(t.nama || 'Lokaliti')}</strong><br>${esc(labelZon(z))}`, { direction: 'top', offset: [0, -6] })
          .addTo(g);
      });
      const pusat = L.latLngBounds(pts).getCenter();
      L.marker(pusat, {
        interactive: true,
        keyboard: false,
        icon: L.divIcon({ className: 'label-zon', html: `<span style="background:${z.warna}">${esc(z.id)}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] }),
      }).bindTooltip(esc(labelZon(z)), { direction: 'top', offset: [0, -14] }).addTo(g);
      g.on('click', () => this.onPilih(z.id));
      g.addTo(this.peta);
      this.lapisan.set(z.id, g);
      this.had.set(z.id, L.latLngBounds(pts).pad(0.15));
    });

    this.fokus(pilih, false);
    setTimeout(() => this.peta && this.peta.invalidateSize(), 50);
  }

  fokus(pilih, animasi = true) {
    this.pilih = pilih;
    if (!this.peta) return;
    const L = window.L;
    let had = null;
    this.lapisan.forEach((g, id) => {
      const aktif = pilih === 'semua' || pilih === id;
      g.eachLayer((l) => {
        const lapis = l.eachLayer ? [] : [l];
        if (l.eachLayer) l.eachLayer((x) => lapis.push(x));
        lapis.forEach((x) => {
          if (x.setStyle && x instanceof L.CircleMarker && !(x instanceof L.Circle)) x.setStyle({ fillOpacity: aktif ? 1 : 0.25, opacity: aktif ? 1 : 0.3 });
          else if (x.setStyle) x.setStyle({ fillOpacity: aktif ? (pilih === 'semua' ? 0.12 : 0.22) : 0.04, opacity: aktif ? 1 : 0.25 });
          if (x.setOpacity) x.setOpacity(aktif ? 1 : 0.35);
        });
      });
      if (aktif) {
        const b = this.had.get(id);
        had = had ? L.latLngBounds(had.getSouthWest(), had.getNorthEast()).extend(b) : L.latLngBounds(b.getSouthWest(), b.getNorthEast());
      }
    });
    if (had && had.isValid()) this.peta.fitBounds(had, { padding: [24, 24], maxZoom: 16, animate: animasi });
  }
}
