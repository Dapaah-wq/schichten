// Schichten-App: Oberfläche
(function () {
  'use strict';
  const KEY = 'schichten-v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const num = (v) => { if (v == null) return null; const s = String(v).trim().replace(/\s/g, '').replace(',', '.'); if (s === '') return null; const n = Number(s); return isFinite(n) ? n : null; };
  const zahl = (n) => n == null ? '' : String(n).replace('.', ',');
  const E = R.euro, STD = R.std;
  const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const LAENDER = [['', 'weiß ich nicht / egal'], ['BW', 'Baden-Württemberg'], ['BY', 'Bayern'], ['BE', 'Berlin'], ['BB', 'Brandenburg'], ['HB', 'Bremen'], ['HH', 'Hamburg'], ['HE', 'Hessen'], ['MV', 'Mecklenburg-Vorpommern'], ['NI', 'Niedersachsen'], ['NW', 'Nordrhein-Westfalen'], ['RP', 'Rheinland-Pfalz'], ['SL', 'Saarland'], ['SN', 'Sachsen'], ['ST', 'Sachsen-Anhalt'], ['SH', 'Schleswig-Holstein'], ['TH', 'Thüringen']];
  const ZARTEN = [['nacht', 'Nacht (Uhrzeit)'], ['sonntag', 'Sonntag'], ['samstag', 'Samstag'], ['feiertag', 'Feiertag'], ['zeit', 'Andere Uhrzeit'], ['tag', 'Ganze Schicht']];

  // ---------- Daten ----------
  function leer() {
    return {
      version: 1,
      einst: {
        stundenlohn: null, pause: 30, bundesland: '', lohnArt: 'brutto', autoAbhaken: true, laenge: 12, laengen: [{ std: 8, pause: 30 }, { std: 12, pause: 60 }], starts: ['06:00', '07:00', '08:00', '18:00', '19:00'], nettoMethode: 'rechner', nettoQuote: null, nettoStunde: null,
        steuer: { klasse: null, kinder: null, kinderU25: null, kirche: null, kvZusatz: null, privat: false, freibetrag: null }
      },
      vorlagen: [
        { id: uid(), name: 'Früh', beginn: '06:00', ende: '14:00', pause: 30 },
        { id: uid(), name: 'Spät', beginn: '14:00', ende: '22:00', pause: 30 },
        { id: uid(), name: 'Nacht', beginn: '22:00', ende: '06:00', pause: 30 },
        { id: uid(), name: 'Tag', beginn: '07:00', ende: '16:00', pause: 45 }
      ],
      zeitraeume: [], schichten: []
    };
  }
  let D;
  try { D = JSON.parse(localStorage.getItem(KEY)) || leer(); } catch (e) { D = leer(); }
  const L = leer();
  D.einst = Object.assign(L.einst, D.einst || {}); D.einst.steuer = Object.assign(L.einst.steuer, (D.einst && D.einst.steuer) || {});
  D.vorlagen = D.vorlagen || L.vorlagen;
  if (!Array.isArray(D.einst.laengen) || !D.einst.laengen.length) D.einst.laengen = L.einst.laengen;
  if (!Array.isArray(D.einst.starts)) D.einst.starts = L.einst.starts; D.zeitraeume = D.zeitraeume || []; D.schichten = D.schichten || [];
  function save() { localStorage.setItem(KEY, JSON.stringify(D)); }
  // Augen-Knopf: Beträge verbergen (zum Vorzeigen), merkt sich die Wahl
  R.verbergen = localStorage.getItem('schichten-auge') === 'zu';
  document.body.classList.toggle('versteckt', R.verbergen);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-auge]')) return;
    R.verbergen = !R.verbergen;
    localStorage.setItem('schichten-auge', R.verbergen ? 'zu' : 'auf');
    document.body.classList.toggle('versteckt', R.verbergen);
    render();
  });

  let heute = new Date();
  const S = { v: 'plan', jahr: heute.getFullYear(), monat: heute.getMonth() + 1, geld: 'brutto', mitGeplant: false, wasWaere: null, vBis: 'monat', vDatum: null };

  // ---------- Kleinkram ----------
  let toastT;
  function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 2600); }
  function sheet(html, mount) {
    $('#sheetIn').innerHTML = html; $('#sheet').hidden = false;
    $('#sheet .sheet').scrollTop = 0;
    $$('[data-zu]', $('#sheetIn')).forEach(b => b.onclick = zu);
    if (mount) mount($('#sheetIn'));
  }
  function zu() { $('#sheet').hidden = true; $('#sheetIn').innerHTML = ''; }
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') zu(); });
  function frage(text, knoepfe) {
    return new Promise(res => {
      sheet(`<p style="font-size:17px;margin:6px 0 14px">${text}</p><div class="reihe">${knoepfe.map((k, i) => `<button class="btn ${k.cls || ''}" data-i="${i}">${esc(k.t)}</button>`).join('')}</div>`,
        r => $$('[data-i]', r).forEach(b => b.onclick = () => { zu(); res(knoepfe[b.dataset.i].v); }));
    });
  }
  const kopf = (t) => `<div class="sheet-kopf"><h2>${t}</h2><button class="x" data-zu aria-label="Schließen">✕</button></div>`;
  const monatTitel = () => MON[S.monat - 1] + ' ' + S.jahr;
  const praefix = () => S.jahr + '-' + String(S.monat).padStart(2, '0');
  function tageImMonat() { const n = new Date(S.jahr, S.monat, 0).getDate(); return Array.from({ length: n }, (_, i) => praefix() + '-' + String(i + 1).padStart(2, '0')); }
  const augeKnopf = () => `<button class="pfeil auge${R.verbergen ? ' zu' : ''}" data-auge aria-label="${R.verbergen ? 'Beträge zeigen' : 'Beträge verbergen'}">${R.verbergen ? '🙈' : '👁'}</button>`;
  const seitenKopf = (t) => `<div class="seiten-kopf"><h1>${t}</h1>${augeKnopf()}</div>`;
  function monatNav(mitAuge) {
    return `<div class="monat-kopf"><button class="pfeil" data-m="-1" aria-label="Vormonat">‹</button><h1>${monatTitel()}</h1><button class="pfeil" data-m="1" aria-label="Nächster Monat">›</button>${mitAuge ? augeKnopf() : ''}</div>`;
  }
  function bindMonat(root) {
    $$('[data-m]', root).forEach(b => b.onclick = () => {
      S.monat += Number(b.dataset.m);
      if (S.monat < 1) { S.monat = 12; S.jahr--; } if (S.monat > 12) { S.monat = 1; S.jahr++; }
      render();
    });
  }
  const datumLang = (iso) => { const d = R.vonIso(iso); return WT[d.getDay()] + ', ' + d.getDate() + '. ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
  const zeitText = (s) => s.beginn && s.ende ? s.beginn + '–' + s.ende : '';

  // Zeitfeld: tippen (7, 730, 19:45) oder in 15-Minuten-Schritten auswählen
  const p2 = (n) => String(n).padStart(2, '0');
  const ZEITEN = []; for (let m = 0; m < 1440; m += 15) ZEITEN.push(p2(Math.floor(m / 60)) + ':' + p2(m % 60));
  function zeitParse(v) {
    v = String(v || '').trim();
    if (!v) return '';
    let h, m;
    const t = v.match(/^(\d{1,2})\s*[:.,h ]\s*(\d{1,2})$/);
    if (t) { h = +t[1]; m = +t[2]; if (t[2].length === 1) m *= 10; }
    else if (/^\d{1,4}$/.test(v)) {
      if (v.length <= 2) { h = +v; m = 0; }
      else if (v.length === 3) { h = +v[0]; m = +v.slice(1); }
      else { h = +v.slice(0, 2); m = +v.slice(2); }
    } else return null;
    if (h === 24 && m === 0) h = 0;
    if (h > 23 || m > 59) return null;
    return p2(h) + ':' + p2(m);
  }
  const zf = (k) => `<div class="zeitfeld"><input type="text" inputmode="numeric" data-k="${k}" data-t="zeit" placeholder="z. B. 7" autocomplete="off"><select tabindex="-1" aria-label="Uhrzeit auswählen"><option value="">–</option>${ZEITEN.map(z => `<option>${z}</option>`).join('')}</select></div>`;
  const plusStd = (hhmm, std) => { const m = (R.minVon(hhmm) + Math.round(std * 60)) % 1440; return p2(Math.floor(m / 60)) + ':' + p2(m % 60); };

  // Generische Formular-Bindung: data-k="feld" data-t="num|str|bool"
  function binde(root, obj, onCh) {
    $$('[data-k]', root).forEach(el => {
      const k = el.dataset.k, t = el.dataset.t || 'str';
      const v = obj[k];
      if (el.type === 'checkbox') el.checked = !!v;
      else el.value = t === 'num' ? zahl(v) : (v == null ? '' : v);
      if (t === 'zeit') {
        const sel = el.parentElement.querySelector('select');
        const sync = () => { if (sel) sel.value = ZEITEN.includes(obj[k]) ? obj[k] : ''; };
        sync();
        el.addEventListener('change', () => {
          const z = zeitParse(el.value);
          if (z === null) { toast('Uhrzeit nicht erkannt. Tipp z. B. 7, 730 oder 19:45.'); el.value = obj[k] || ''; return; }
          el.value = z; obj[k] = z; sync(); onCh && onCh(k);
        });
        if (sel) sel.addEventListener('change', () => { if (!sel.value) return; el.value = sel.value; el.dispatchEvent(new Event('change')); });
        return;
      }
      const h = () => {
        if (el.type === 'checkbox') obj[k] = el.checked;
        else if (t === 'num') obj[k] = num(el.value);
        else if (t === 'null') obj[k] = el.value === '' ? null : el.value;
        else obj[k] = el.value;
        onCh && onCh(k);
      };
      el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', h);
    });
    $$('[data-seg]', root).forEach(seg => {
      const k = seg.dataset.seg;
      const setOn = () => $$('button', seg).forEach(b => b.classList.toggle('on', String(obj[k]) === b.dataset.val));
      setOn();
      $$('button', seg).forEach(b => b.onclick = () => { obj[k] = b.dataset.val; setOn(); onCh && onCh(k); });
    });
  }
  const seg = (k, opts, cls) => `<div class="seg ${cls || ''}" data-seg="${k}">${opts.map(([v, t]) => `<button type="button" data-val="${v}">${t}</button>`).join('')}</div>`;

  // ---------- Tabs ----------
  $$('.tabs button').forEach(b => b.onclick = () => { S.v = b.dataset.v; render(); window.scrollTo(0, 0); });
  // Vergangene geplante Schichten automatisch abhaken (Ende der Schicht ist vorbei)
  function autoAbhaken() {
    if (D.einst.autoAbhaken === false) return 0;
    const jetzt = new Date(); let n = 0;
    D.schichten.forEach(s => {
      if (s.status !== 'geplant') return;
      if (R.ende(s) <= jetzt) { s.status = 'gearbeitet'; s.auto = true; s.planBeginn = s.beginn; s.planEnde = s.ende; n++; }
    });
    if (n) save();
    return n;
  }
  function render() {
    heute = new Date();
    autoAbhaken();
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === S.v));
    $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + S.v));
    ({ plan: renderPlan, geld: renderGeld, zeit: renderZeit, einst: renderEinst })[S.v]();
  }

  // ---------- Plan ----------
  function pillFuer(s, w) {
    if (s.status === 'frei') return '<span class="pill p-frei">frei</span>';
    if (s.status === 'gearbeitet') {
      const was = w.art === 'pauschal' ? E(w.pauschal) + ' pauschal' : STD(w.stunden) + ' Std.';
      if (s.auto) return `<span class="pill p-auto">✓ auto · ${was}</span>`;
      return `<span class="pill ${w.ueOffen ? 'p-warn' : 'p-ok'}">✓ ${was}${w.ueOffen ? ' · Frage' : ''}</span>`;
    }
    if (s.datum < R.iso(heute)) return '<span class="pill p-warn">abhaken</span>';
    return '<span class="pill p-plan">geplant</span>';
  }
  // ---------- Vorschau: bisher verdient + noch geplant ----------
  function letzterTag(iso) { const d = R.vonIso(iso); return R.iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
  function nettoBereich(von, bis, opt) {
    let sum = 0, m = von.slice(0, 7) + '-01';
    while (m <= bis) {
      const a = von > m ? von : m, ende = letzterTag(m), b = bis < ende ? bis : ende;
      const teil = R.bereich(a, b, D, opt);
      if (teil.schichten) {
        const voll = R.monat(Number(m.slice(0, 4)), Number(m.slice(5, 7)), D, { mitGeplant: true });
        const N = R.nettoMonat(voll, D.einst);
        const quote = voll.brutto > 0 ? (N.netto - voll.nettoExtra) / voll.brutto : 1;
        sum += teil.brutto * quote + teil.nettoExtra;
      }
      m = R.plusTage(ende, 1);
    }
    return sum;
  }
  // Bis jetzt verdient (Monat, nur abgeschlossene) und nach Plan bis Monatsende / Sonntag / Datum
  function oben() {
    const hI = R.iso(heute), mAnf = hI.slice(0, 8) + '01';
    const sonntag = R.plusTage(R.montag(hI), 6), mEnde = letzterTag(hI);
    const geplantBis = (b) => D.schichten.some(x => x.status === 'geplant' && x.datum >= hI && x.datum <= b);
    const verf = { sonntag: geplantBis(sonntag), monat: geplantBis(mEnde) };
    let modus = S.vBis;
    if (modus !== 'datum' && !verf[modus]) modus = verf.monat ? 'monat' : verf.sonntag ? 'sonntag' : 'keiner';
    let bis, ziel;
    if (modus === 'sonntag') { bis = sonntag; ziel = 'bis Sonntag'; }
    else if (modus === 'datum') { bis = S.vDatum && S.vDatum > hI ? S.vDatum : R.plusTage(hI, 7); ziel = 'bis ' + dKurzT(bis); }
    else if (modus === 'monat') { bis = mEnde; ziel = 'bis Monatsende'; }
    else { bis = hI; ziel = ''; }
    const fertig = R.bereich(mAnf, hI, D, {}), alles = R.bereich(mAnf, bis, D, { mitGeplant: true });
    const netto = S.geld === 'netto';
    return {
      netto, ziel, bis, modus, verf, mAnf, monat: MON[heute.getMonth()],
      jetzt: netto ? nettoBereich(mAnf, hI, {}) : fertig.brutto,
      plan: netto ? nettoBereich(mAnf, bis, { mitGeplant: true }) : alles.brutto,
      offen: alles.schichten - fertig.schichten,
      pnJetzt: fertig.nettoExtra, pnPlan: alles.nettoExtra, ohneLohn: alles.ohneLohn
    };
  }
  function lohnFehlt(n) {
    return `<div class="hinweis lohn-fehlt"><b>Kein Stundenlohn eingetragen.</b> ${n} ${n === 1 ? 'Schicht zählt' : 'Schichten zählen'} gerade mit 0 €.
      <div class="reihe" style="margin-top:6px"><button class="btn btn-klein" data-zumlohn>Stundenlohn eintragen</button></div></div>`;
  }
  function zumLohn() {
    S.v = 'einst'; render();
    setTimeout(() => { const f = $('#v-einst [data-k="stundenlohn"]'); if (f) { f.scrollIntoView({ block: 'center' }); f.focus(); } }, 60);
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-zumlohn]')) { e.stopPropagation(); zumLohn(); } }, true);
  function obenKacheln(O) {
    const pn = (x) => !O.netto && x ? `<small>+ ${E(x)} netto (nicht umgerechnet)</small>` : '';
    return `<div class="gross">
      <div class="gk"><span>Bis jetzt verdient</span><b>${E(O.jetzt)}</b><small>${O.monat} · nur abgeschlossene Schichten</small>${pn(O.pnJetzt)}</div>
      ${O.modus === 'keiner' ? `<div class="gk plan"><span>Nach Plan</span><small>Keine Schichten mehr geplant. Trag welche im Plan ein oder probier eigene Zahlen aus.</small></div>`
        : `<div class="gk plan"><span>Nach Plan ${O.ziel}</span><b>${E(O.plan)}</b><small>${O.offen ? `+ ${O.offen} geplante ${O.offen === 1 ? 'Schicht' : 'Schichten'}` : 'bis dahin nichts mehr geplant'}</small>${pn(O.pnPlan)}</div>`}
    </div>`;
  }
  function vorschau(von, bis) {
    const fertig = R.bereich(von, bis, D, {}), alles = R.bereich(von, bis, D, { mitGeplant: true });
    const netto = S.geld === 'netto';
    const wert = (B, opt) => netto ? nettoBereich(von, bis, opt) : B.brutto;
    return {
      fertig, alles, netto, offenAnz: alles.schichten - fertig.schichten,
      bisher: wert(fertig, {}), gesamt: wert(alles, { mitGeplant: true }),
      pnBisher: fertig.nettoExtra, pnGesamt: alles.nettoExtra
    };
  }
  const dKurzT = (iso) => { const d = R.vonIso(iso); return WT[d.getDay()] + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '.'; };

  function renderPlan() {
    const v = $('#v-plan'), M = R.monat(S.jahr, S.monat, D);
    const bl = D.einst.bundesland, hIso = R.iso(heute);
    let html = monatNav(true) + `<div class="kurz">
      <div class="kz"><b>${M.tageAnz}</b><span>Tage gearbeitet</span></div>
      <div class="kz"><b>${STD(M.stunden + M.pauschalStd)}</b><span>Stunden</span></div>
      <div class="kz"><b>${M.tageGeplant.size}</b><span>Tage geplant</span></div></div>
      <div class="reihe" style="margin-bottom:12px"><button class="btn btn-main" id="neuS">+ Schicht</button><button class="btn" id="mehr">Mehrere planen</button><button class="btn" id="ics">In Kalender</button></div>`;
    const O = oben();
    html = html.replace('<div class="reihe" style="margin-bottom:12px">', `<div class="woche" id="woche">${obenKacheln(O)}<div class="klein soft" style="margin:-4px 0 10px">${O.netto ? 'netto (ca.)' : 'brutto'} · antippen für Details</div></div>
      <div class="reihe" style="margin-bottom:12px">`);
    if (O.ohneLohn) html = html.replace('<div class="woche"', lohnFehlt(O.ohneLohn) + '<div class="woche"');
    const autos = D.schichten.filter(s => s.status === 'gearbeitet' && s.auto).sort((a, b) => (b.datum + (b.beginn || '')).localeCompare(a.datum + (a.beginn || '')));
    autos.slice(0, 3).forEach(s => {
      html += `<div class="frage" data-a="${s.id}"><b>Schicht vorbei: ${dKurzT(s.datum)} · ${esc(s.name || 'Schicht')} ${zeitText(s)}</b><br>Hast du sie wie geplant gemacht? Gab es etwas Besonderes?
        <div class="reihe"><button class="btn btn-klein btn-ok" data-af="ok">✓ Wie geplant</button><button class="btn btn-klein" data-af="zeit">Andere Zeiten</button><button class="btn btn-klein" data-af="frei">Nicht gearbeitet</button><button class="btn btn-klein" data-af="notiz">Vorkommnis notieren</button></div></div>`;
    });
    if (autos.length > 1) html += `<div class="reihe" style="margin:-2px 0 10px"><button class="btn btn-klein" id="bestaetigen">${autos.length > 3 ? `Alle ${autos.length} bestätigen` : 'Alle bestätigen'}</button></div>`;
    if (M.offen) html += `<div class="hinweis">${M.offen} vergangene ${M.offen === 1 ? 'Schicht ist' : 'Schichten sind'} noch nicht abgehakt.</div>`;
    tageImMonat().forEach(iso => {
      const d = R.vonIso(iso), ft = R.feiertag(iso, bl);
      const sch = D.schichten.filter(s => s.datum === iso).sort((a, b) => (a.beginn || '').localeCompare(b.beginn || ''));
      const cls = ['tag', sch.length ? '' : 'leer', iso === hIso ? 'heute' : '', d.getDay() === 0 || d.getDay() === 6 ? 'we' : '', ft ? 'ft' : ''].join(' ');
      const inh = sch.length ? sch.map(s => {
        const w = R.schichtWert(s, D);
        const name = s.name || (w.art === 'pauschal' ? 'Pauschal' : 'Schicht');
        return `<div class="sch" data-s="${s.id}"><span class="t">${esc(name)} ${zeitText(s)}${s.ort ? ' · ' + esc(s.ort) : ''}</span>${pillFuer(s, w)}</div>`;
      }).join('') : '<span class="klein">frei – antippen zum Eintragen</span>';
      html += `<div class="${cls}" data-d="${iso}"><div class="dat"><b>${d.getDate()}</b><span>${WT[d.getDay()]}</span></div><div class="inh">${ft ? `<span class="ftname">${ft}</span>` : ''}${inh}</div></div>`;
    });
    v.innerHTML = html;
    bindMonat(v);
    $('#neuS').onclick = () => schichtSheet(null, S.monat === heute.getMonth() + 1 && S.jahr === heute.getFullYear() ? hIso : praefix() + '-01');
    $('#mehr').onclick = () => schichtSheet(null, praefix() + '-01', true);
    const be = $('#bestaetigen'); if (be) be.onclick = () => { D.schichten.forEach(s => { if (s.auto) s.auto = false; }); save(); render(); toast('Alle bestätigt'); };
    $$('[data-a]', v).forEach(k => $$('[data-af]', k).forEach(b => b.onclick = (e) => {
      e.stopPropagation();
      const s = D.schichten.find(x => x.id === k.dataset.a); if (!s) return;
      const was = b.dataset.af;
      if (was === 'ok') { s.auto = false; save(); render(); toast('Bestätigt'); }
      else if (was === 'frei') { s.status = 'frei'; s.auto = false; save(); render(); toast('Als nicht gearbeitet eingetragen'); }
      else {
        schichtSheet(s);
        const ziel = $(`#sheetIn [data-k="${was === 'notiz' ? 'notiz' : 'beginn'}"]`);
        if (ziel) setTimeout(() => { ziel.scrollIntoView({ block: 'center' }); ziel.focus(); }, 60);
      }
    }));
    $('#woche').onclick = () => { S.v = 'geld'; render(); window.scrollTo(0, 0); };
    $('#ics').onclick = icsExport;
    $$('.tag', v).forEach(t => t.onclick = (e) => {
      const sEl = e.target.closest('[data-s]');
      if (sEl) schichtSheet(D.schichten.find(s => s.id === sEl.dataset.s));
      else schichtSheet(null, t.dataset.d);
    });
  }

  // Schichtzeiten aus Zeiträumen als Vorschlag
  function vorlagenFuer(datum) {
    return R.regelnAm(datum, D.zeitraeume).filter(z => z.beginn && z.ende).map(z => ({ name: z.name || 'Zeitraum', beginn: z.beginn, ende: z.ende, pause: z.pause }));
  }
  function laengeVon(f) {
    if (!f.beginn || !f.ende) return null;
    const [a, b] = R.intervall(f), h = (b - a) / 60;
    const l = (D.einst.laengen || []).find(x => Math.abs(x.std - h) < 0.01);
    return l ? l.std : null;
  }

  function schichtSheet(alt, datum, mehrere) {
    const neu = !alt;
    const f = neu ? { id: uid(), datum, beginn: '', ende: '', pause: D.einst.pause, name: '', ort: '', status: 'geplant', abrechnung: 'auto', pauschal: null, pauschalArt: 'brutto', stundenlohn: null, spesen: null, notiz: '', ueBezahlt: null }
      : JSON.parse(JSON.stringify(alt));
    f.abrechnung = f.abrechnung || 'auto'; f.pauschalArt = f.pauschalArt || 'brutto'; f.status = f.status || 'geplant';
    if (neu) {
      const vs = vorlagenFuer(datum);
      const zr = vs.find(v => v.name && R.regelnAm(datum, D.zeitraeume).some(z => z.name === v.name && z.beginn));
      if (zr) Object.assign(f, { beginn: zr.beginn, ende: zr.ende, pause: zr.pause ?? f.pause, name: zr.name });
    }
    const m = { aktiv: !!mehrere, bis: R.plusTage(f.datum, 6), tage: [1, 2, 3, 4, 5] };
    const L = { std: neu && !f.beginn ? (D.einst.laenge || null) : laengeVon(f) };
    if (neu && !f.beginn && L.std) { const l = D.einst.laengen.find(x => x.std === L.std); if (l) f.pause = l.pause; }
    const spesenModus = { v: f.spesen == null ? 'auto' : 'eigen' };
    const vergangen = f.datum <= R.iso(heute);

    const html = kopf(neu ? (mehrere ? 'Mehrere Schichten planen' : 'Schicht eintragen') : 'Schicht') + `
      <label class="f"><span>${mehrere ? 'Von' : 'Datum'}</span><input type="date" data-k="datum"></label>
      <div id="mehrWrap"></div>
      <div class="feldname">Schichtlänge</div>
      <div class="chips" id="laenge"></div>
      <div class="feldname">Beginn schnell wählen</div>
      <div class="chips" id="vorl"></div>
      <div class="drei">
        <label class="f"><span>Beginn</span>${zf('beginn')}</label>
        <label class="f"><span>Ende</span>${zf('ende')}</label>
        <label class="f"><span>Pause (Min.)</span><input type="text" inputmode="numeric" data-k="pause" data-t="num"></label>
      </div>
      <div class="zwei">
        <label class="f"><span>Name (z. B. Nacht)</span><input type="text" data-k="name"></label>
        <label class="f"><span>Ort (z. B. Montage)</span><input type="text" data-k="ort"></label>
      </div>
      <label class="f"><span>Status</span>${seg('status', [['geplant', 'Geplant'], ['gearbeitet', 'Gearbeitet ✓'], ['frei', 'Frei']], 'voll')}</label>
      <div class="block"><h3>Abrechnung</h3>
        ${seg('abrechnung', [['auto', 'Automatisch'], ['stunden', 'Nach Stunden'], ['pauschal', 'Pauschal']], 'voll')}
        <div id="abrWrap"></div>
      </div>
      <div class="block"><h3>Spesen an diesem Tag</h3>
        ${seg('v', [['auto', 'Aus Zeitraum'], ['eigen', 'Eigener Betrag']], 'voll')}
        <div id="spWrap"></div>
      </div>
      <label class="f"><span>Notiz</span><input type="text" data-k="notiz"></label>
      ${!neu && f.auto ? '<div class="hinweis">Automatisch abgehakt mit den geplanten Zeiten. Stimmt etwas nicht? Zeiten ändern oder auf „Frei“ stellen. Mit „Speichern“ ist die Schicht bestätigt.</div>' : ''}
      <div id="vorschau" class="info"></div>
      <div id="ueFrage"></div>
      <div class="reihe" style="margin-top:12px">
        ${!neu && f.status !== 'gearbeitet' ? '<button class="btn btn-ok voll" id="abhaken">✓ Gearbeitet abhaken</button>' : ''}
      </div>
      <div class="reihe" style="margin-top:8px">
        ${neu ? '' : '<button class="btn btn-danger" id="del">Löschen</button>'}
        <button class="btn btn-main" id="ok">${neu ? (mehrere ? 'Schichten anlegen' : 'Speichern') : 'Speichern'}</button>
      </div>`;

    sheet(html, root => {
      if (!neu && f.status === 'geplant' && vergangen) {
        // Abhaken-Knopf hervorheben, sonst nichts
      }
      const segSp = root.querySelectorAll('[data-seg="v"]')[0];
      binde(root, f, k => {
        if (k === 'abrechnung') abr();
        if (k === 'datum') vorl();
        if (k === 'beginn' && L.std && f.beginn) setzeEnde();
        if (k === 'ende') { L.std = laengeVon(f); laenge(); }
        upd();
      });
      function setzeEnde() {
        f.ende = plusStd(f.beginn, L.std);
        const el = $('[data-k="ende"]', root); el.value = f.ende;
        const sel = el.parentElement.querySelector('select'); if (sel) sel.value = ZEITEN.includes(f.ende) ? f.ende : '';
      }
      function laenge() {
        const el = $('#laenge', root), ls = D.einst.laengen || [];
        el.innerHTML = ls.map(l => `<button type="button" class="chip ${L.std === l.std ? 'on' : ''}" data-l="${l.std}">${zahl(l.std)} Std.</button>`).join('') +
          `<button type="button" class="chip ${L.std == null ? 'on' : ''}" data-l="">Eigene</button>`;
        $$('.chip', el).forEach(c => c.onclick = () => {
          L.std = c.dataset.l ? Number(c.dataset.l) : null;
          const l = ls.find(x => x.std === L.std);
          if (l) { f.pause = l.pause; $('[data-k="pause"]', root).value = zahl(f.pause); if (f.beginn) setzeEnde(); }
          laenge(); upd();
        });
      }
      binde(segSp.parentElement, spesenModus, () => { if (spesenModus.v === 'auto') f.spesen = null; sp(); upd(); });

      function vorl() {
        const el = $('#vorl', root), zr = vorlagenFuer(f.datum), st = D.einst.starts || [];
        el.innerHTML = st.map(z => `<button type="button" class="chip" data-st="${z}">${z.replace(/^0/, '')}</button>`).join('') +
          zr.map((v, i) => `<button type="button" class="chip" data-i="${i}">${esc(v.name)} ${v.beginn}–${v.ende}</button>`).join('');
        $$('[data-st]', el).forEach(c => c.onclick = () => {
          f.beginn = c.dataset.st;
          const b = $('[data-k="beginn"]', root); b.value = f.beginn;
          const sel = b.parentElement.querySelector('select'); if (sel) sel.value = f.beginn;
          if (!L.std) { L.std = D.einst.laenge || null; const l = (D.einst.laengen || []).find(x => x.std === L.std); if (l) { f.pause = l.pause; $('[data-k="pause"]', root).value = zahl(f.pause); } laenge(); }
          if (L.std) setzeEnde();
          upd();
        });
        $$('[data-i]', el).forEach(c => c.onclick = () => {
          const v = zr[c.dataset.i];
          Object.assign(f, { beginn: v.beginn, ende: v.ende, pause: v.pause ?? f.pause, name: v.name });
          ['beginn', 'ende', 'name'].forEach(k => $(`[data-k="${k}"]`, root).value = f[k]);
          $('[data-k="pause"]', root).value = zahl(f.pause);
          L.std = laengeVon(f); laenge(); upd();
        });
      }
      function abr() {
        const el = $('#abrWrap', root);
        if (f.abrechnung === 'pauschal') {
          el.innerHTML = `<div class="zwei"><label class="f"><span>Betrag für den Tag (€)</span><input type="text" inputmode="decimal" data-k="pauschal" data-t="num"></label>
            <label class="f"><span>Der Betrag ist</span>${seg('pauschalArt', [['brutto', 'Brutto'], ['netto', 'Netto']], 'voll')}</label></div>
            <p class="klein soft">Stunden kannst du trotzdem eintragen, sie zählen nur für die Übersicht.</p>`;
        } else if (f.abrechnung === 'stunden') {
          el.innerHTML = `<label class="f"><span>Stundenlohn nur für diese Schicht (leer = aus Zeitraum/Einstellungen)</span><input type="text" inputmode="decimal" data-k="stundenlohn" data-t="num"></label>`;
        } else el.innerHTML = '<p class="klein soft">Richtet sich nach den Zeiträumen (Stundenlohn oder Pauschale) und deinen Einstellungen.</p>';
        binde(el, f, upd);
      }
      function sp() {
        const el = $('#spWrap', root);
        if (spesenModus.v === 'eigen') {
          el.innerHTML = '<label class="f"><span>Spesen (€, 0 = keine)</span><input type="text" inputmode="decimal" data-k="spesen" data-t="num"></label>';
          if (f.spesen == null) f.spesen = 0;
          binde(el, f, upd);
        } else el.innerHTML = '<p class="klein soft">Spesen kommen automatisch, wenn an dem Tag ein Zeitraum mit Spesen gilt.</p>';
      }
      function mehr() {
        const el = $('#mehrWrap', root);
        if (!m.aktiv) { el.innerHTML = ''; return; }
        el.innerHTML = `<label class="f"><span>Bis</span><input type="date" data-k="bis"></label>
          <div class="chips" id="wt">${[1, 2, 3, 4, 5, 6, 0].map(t => `<button type="button" class="chip ${m.tage.includes(t) ? 'on' : ''}" data-t="${t}">${WT[t]}</button>`).join('')}</div>`;
        binde(el, m, upd);
        $$('#wt .chip', el).forEach(c => c.onclick = () => {
          const t = Number(c.dataset.t); m.tage = m.tage.includes(t) ? m.tage.filter(x => x !== t) : m.tage.concat(t);
          c.classList.toggle('on'); upd();
        });
      }
      function tageListe() {
        if (!m.aktiv) return [f.datum];
        const l = []; let d = f.datum;
        while (d <= m.bis && l.length < 400) { if (m.tage.includes(R.vonIso(d).getDay())) l.push(d); d = R.plusTage(d, 1); }
        return l;
      }
      function upd() {
        const w = R.schichtWert(Object.assign({}, f, { status: f.status === 'frei' ? 'frei' : 'gearbeitet' }), D);
        let t;
        if (f.status === 'frei') t = 'Freier Tag, kein Verdienst.';
        else if (w.art === 'pauschal') t = `Pauschal ${E(w.pauschal)} ${w.pauschalArt}${w.stunden ? ' · ' + STD(w.stunden) + ' Std. (nur zur Übersicht)' : ''}`;
        else {
          const [ia, ib] = f.beginn && f.ende ? R.intervall(f) : [0, 0];
          t = f.beginn && f.ende ? `${f.beginn}–${f.ende} = ${STD((ib - ia) / 60)} Std. da${f.pause ? `, minus ${zahl(f.pause)} Min. Pause` : ''}<br>` : '';
          t += `${STD(w.stunden)} Std. × ${E(w.lohnStd)} = <b>${E(w.lohn)}</b> brutto`;
          if (!w.lohnStd) t += '<br>Noch kein Stundenlohn: trag ihn in den Einstellungen oder einem Zeitraum ein.';
          if (w.ueStd) t += `<br>davon ${STD(w.ueStd)} Überstunden${w.ueZuschlag ? ' + ' + E(w.ueZuschlag) + ' Zuschlag' : ''}`;
          if (w.ueUnbezahltStd) t += `<br>${STD(w.ueUnbezahltStd)} Überstunden nicht bezahlt`;
          w.zuschlaege.forEach(z => t += `<br>+ ${esc(z.name)} ${STD(z.stunden)} Std.: ${E(z.betrag)}`);
        }
        if (f.status !== 'frei' && w.spesen) t += `<br>+ Spesen ${E(w.spesen)}`;
        if (m.aktiv) { const n = tageListe().length; t = `<b>${n} ${n === 1 ? 'Schicht' : 'Schichten'}</b> werden angelegt.<br>` + t + ' (je Schicht)'; }
        $('#vorschau', root).innerHTML = t;
        // Überstunden-Frage
        const fr = $('#ueFrage', root);
        if (f.status === 'gearbeitet' && w.ueStd > 0 && f.ueBezahlt == null && !m.aktiv) {
          fr.innerHTML = `<div class="frage">Du hast ${STD(w.ueStd)} Std. länger gearbeitet. Bekommst du die als Überstunden bezahlt?
            <div class="reihe"><button class="btn btn-klein" data-ue="ja">Ja</button><button class="btn btn-klein" data-ue="nein">Nein</button><button class="btn btn-klein" data-ue="spaeter">Später</button></div></div>`;
          $$('[data-ue]', fr).forEach(b => b.onclick = () => {
            if (b.dataset.ue === 'ja') f.ueBezahlt = true; else if (b.dataset.ue === 'nein') f.ueBezahlt = false; else { fr.innerHTML = ''; return; }
            upd();
          });
        } else if (f.ueBezahlt != null && !m.aktiv && (w.ueStd || w.ueUnbezahltStd)) {
          fr.innerHTML = `<p class="klein soft">Überstunden: ${f.ueBezahlt ? 'werden bezahlt' : 'werden nicht bezahlt'} · <a href="#" id="ueReset">ändern</a></p>`;
          $('#ueReset', fr).onclick = (e) => { e.preventDefault(); f.ueBezahlt = null; upd(); };
        } else fr.innerHTML = '';
      }
      laenge(); vorl(); abr(); sp(); mehr(); upd();

      function speichern() {
        if (f.status !== 'frei' && f.abrechnung !== 'pauschal' && (!f.beginn || !f.ende)) { toast('Bitte Beginn und Ende eintragen.'); return false; }
        if (f.abrechnung === 'pauschal' && !f.pauschal) { toast('Bitte den Pauschal-Betrag eintragen.'); return false; }
        if (m.aktiv) {
          const l = tageListe();
          if (!l.length) { toast('Keine Tage ausgewählt.'); return false; }
          l.forEach(d => D.schichten.push(Object.assign({}, f, { id: uid(), datum: d, status: 'geplant', ueBezahlt: null, auto: false })));
          toast(l.length + ' Schichten angelegt');
        } else if (neu) { f.auto = false; D.schichten.push(f); toast('Gespeichert'); }
        else { f.auto = false; Object.assign(alt, f); toast('Gespeichert'); }
        save(); return true;
      }
      $('#ok', root).onclick = () => { if (speichern()) { zu(); render(); } };
      const ab = $('#abhaken', root);
      if (ab) ab.onclick = () => {
        if (f.status === 'geplant' && f.planBeginn == null) { f.planBeginn = f.beginn; f.planEnde = f.ende; }
        f.status = 'gearbeitet';
        $$('[data-seg="status"] button', root).forEach(b => b.classList.toggle('on', b.dataset.val === 'gearbeitet'));
        ab.remove();
        upd();
        const w = R.schichtWert(f, D);
        if (w.ueStd > 0 && f.ueBezahlt == null) { $('#ueFrage', root).scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Prüf noch die Zeiten und die Frage zu den Überstunden, dann Speichern.'); return; }
        if (speichern()) { zu(); render(); }
      };
      const del = $('#del', root);
      if (del) del.onclick = async () => {
        const ok = await frage('Diese Schicht wirklich löschen?', [{ t: 'Abbrechen', v: false }, { t: 'Löschen', v: true, cls: 'btn-danger' }]);
        if (ok) { D.schichten = D.schichten.filter(s => s.id !== alt.id); save(); render(); toast('Gelöscht'); }
        else schichtSheet(alt);
      };
    });
  }

  // ---------- Verdienst ----------
  function vorschauHtml() {
    const O = oben();
    const chip = (k, t) => `<button type="button" class="chip ${O.modus === k ? 'on' : ''}" data-vb="${k}">${t}</button>`;
    return obenKacheln(O) + `<div class="chips" style="margin-top:-2px">${O.verf.monat ? chip('monat', 'Bis Monatsende') : ''}${O.verf.sonntag ? chip('sonntag', 'Bis Sonntag') : ''}${chip('datum', 'Eigenes Datum')}</div>
      ${O.modus === 'datum' ? `<label class="f"><span>Nach Plan bis</span><input type="date" id="vDatum" value="${O.bis}"></label>` : ''}
      <p class="klein soft">${O.netto ? 'Netto ungefähr, anteilig aus dem ganzen Monat gerechnet.' : 'Brutto, nichts abgezogen.'}</p>`;
  }
  // Ausprobieren: eigene Zahlen, vorausgefüllt aus dem Plan, ändert nichts am Plan
  function spielVorlage() {
    const O = oben();
    const B = R.bereich(O.mAnf, O.bis, D, { mitGeplant: true });
    const ws = D.schichten.filter(x => x.status !== 'frei' && x.datum >= O.mAnf && x.datum <= O.bis).map(x => R.schichtWert(x, D));
    const st = ws.filter(w => w.art === 'stunden'), pa = ws.filter(w => w.art === 'pauschal');
    const zaehl = {}; st.forEach(w => zaehl[w.lohnStd] = (zaehl[w.lohnStd] || 0) + 1);
    const haeufig = Object.keys(zaehl).sort((a, b) => zaehl[b] - zaehl[a])[0];
    const lg = (D.einst.laengen || []).find(x => x.std === D.einst.laenge);
    const pNetto = pa.filter(w => w.pauschalArt === 'netto').length;
    return {
      titel: O.monat + (O.ziel ? ' ' + O.ziel : ' bis heute'),
      lohn: haeufig != null ? Number(haeufig) : (Number(D.einst.stundenlohn) || 0),
      lohnArt: D.einst.lohnArt === 'netto' ? 'netto' : 'brutto',
      schichten: st.length,
      std: st.length ? Math.round(st.reduce((a, w) => a + w.stunden, 0) / st.length * 100) / 100 : (lg ? lg.std - lg.pause / 60 : 8),
      pAnz: pa.length, pBetrag: pa.length ? Math.round(pa.reduce((a, w) => a + w.pauschal, 0) / pa.length * 100) / 100 : 0,
      pArt: pNetto * 2 >= pa.length && pa.length ? 'netto' : 'brutto',
      extra: true, extraPfl: B.ue + B.zuschlagPfl + B.spesenPfl, zFrei: B.zuschlagFrei, spFrei: B.spesenFrei
    };
  }
  function spielRechnen(x) {
    const n = Number(x.schichten) || 0, h = Number(x.std) || 0, l = Number(x.lohn) || 0, pa = Number(x.pAnz) || 0, pb = Number(x.pBetrag) || 0;
    const lohnTeil = n * h * l, lN = x.lohnArt === 'netto' ? lohnTeil : 0, lB = lohnTeil - lN;
    const pB = x.pArt === 'netto' ? 0 : pa * pb, pN = (x.pArt === 'netto' ? pa * pb : 0) + lN;
    const Sx = {
      bruttoPfl: lB + (x.extra ? x.extraPfl : 0) + pB, bruttoFrei: x.extra ? x.zFrei + x.spFrei : 0,
      pauschalBrutto: pB, pauschalNetto: pN, stunden: n * h, zuschlagFrei: x.extra ? x.zFrei : 0, spesenFrei: x.extra ? x.spFrei : 0
    };
    const N = R.nettoMonat(Sx, D.einst);
    return { brutto: Sx.bruttoPfl + Sx.bruttoFrei, pN, netto: N.netto, hinweise: N.hinweise };
  }
  function spielLeer() {
    return { zeigen: false, lohn: null, lohnArt: 'brutto', schichten: null, std: null, pAnz: null, pBetrag: null, pArt: 'brutto', extra: false };
  }
  function spielHtml() {
    const basis = spielVorlage();
    if (!S.spiel) S.spiel = spielLeer(); // startet leer; Knopf „Aus meinem Plan“ füllt aus
    const x = S.spiel;
    // Werte, die nur aus dem Plan kommen, immer aktuell halten
    Object.assign(x, { extraPfl: basis.extraPfl, zFrei: basis.zFrei, spFrei: basis.spFrei, titel: basis.titel });
    const extraSumme = basis.extraPfl + basis.zFrei + basis.spFrei;
    let erg = '';
    if (x.zeigen) {
      const a = spielRechnen(x), b = spielRechnen(basis);
      const d = (v) => `<span style="color:${v >= 0 ? 'var(--ok)' : 'var(--err)'}">${v >= 0 ? '+' : ''}${E(v)}</span>`;
      erg = `<div class="spiel-erg">
        ${a.brutto || !a.pN ? `<div class="zeile"><span>Brutto</span><span class="r">${E(a.brutto)}</span></div>` : ''}
        ${a.pN ? `<div class="zeile sub"><span>dazu netto (nicht umgerechnet)</span><span class="r">${E(a.pN)}</span></div>` : ''}
        <div class="zeile summe"><span>Netto (ca.)</span><span class="r">${E(a.netto)}</span></div>
        <div class="zeile"><span>Unterschied zu deinem Plan</span><span class="r">${x.lohnArt === basis.lohnArt && x.pArt === basis.pArt ? d(a.brutto - b.brutto) + ' brutto<br>' : ''}${d(a.netto - b.netto)} netto</span></div>
        <details class="hinweis"><summary><b>Warum es abweichen kann</b></summary><ul><li>Das Netto ist so gerechnet, als wäre das alles ein Monatslohn.</li>${a.hinweise.map(h => `<li>${esc(h)}</li>`).join('')}</ul></details>
      </div>`;
    }
    return `<div class="spiel" id="spiel">
      <div class="spiel-kopf"><b>Ausprobieren</b><span class="spiel-marke">nur Rechnen</span></div>
      <p class="klein" style="margin:4px 0 6px">Ändert nichts an deinem Plan. Startet leer – „Aus meinem Plan“ holt die Zahlen von ${esc(x.titel)}.</p>
      <div class="zwei">
        <label class="f"><span>€ pro Stunde</span><input type="text" inputmode="decimal" data-k="lohn" data-t="num" placeholder="eintippen"></label>
        <label class="f"><span>Stundenlohn ist</span>${seg('lohnArt', [['brutto', 'Brutto'], ['netto', 'Netto']], 'voll')}</label>
      </div>
      <div class="zwei">
        <label class="f"><span>Schichten</span><input type="text" inputmode="numeric" data-k="schichten" data-t="num"></label>
        <label class="f"><span>Std. pro Schicht</span><input type="text" inputmode="decimal" data-k="std" data-t="num"></label>
      </div>
      <div class="drei">
        <label class="f"><span>Pauschal-Tage</span><input type="text" inputmode="numeric" data-k="pAnz" data-t="num"></label>
        <label class="f"><span>€ pro Tag</span><input type="text" inputmode="decimal" data-k="pBetrag" data-t="num"></label>
        <label class="f"><span>Pauschale ist</span>${seg('pArt', [['brutto', 'Brutto'], ['netto', 'Netto']], 'voll')}</label>
      </div>
      ${extraSumme ? `<label class="check"><input type="checkbox" data-k="extra"> Zuschläge und Spesen aus dem Plan mitrechnen (${E(extraSumme)})</label>` : ''}
      <div class="reihe"><button class="btn btn-main" id="spielGo">Ausrechnen</button></div>
      <div class="reihe" style="margin-top:8px"><button class="btn" id="spielPlan">Aus meinem Plan</button><button class="btn" id="spielReset">Alles leeren</button></div>
      ${erg}
    </div>`;
  }
  function renderGeld() {
    const v = $('#v-geld');
    const M = R.monat(S.jahr, S.monat, D, { mitGeplant: S.mitGeplant });
    const netto = S.geld === 'netto';
    const N = netto ? R.nettoMonat(M, D.einst) : null;
    const zeilen = [];
    const z = (l, r, cls) => zeilen.push(`<div class="zeile ${cls || ''}"><span>${l}</span><span class="r">${r}</span></div>`);
    const lohnSaetze = new Set(D.schichten.filter(s => s.datum.startsWith(praefix())).map(s => R.schichtWert(s, D)).filter(w => w.art === 'stunden').map(w => w.lohnStd));
    const lohnText = lohnSaetze.size === 1 ? ` × ${E([...lohnSaetze][0])}` : '';
    z(`Lohn ${STD(M.stunden)} Std.${lohnText}`, E(M.lohn));
    if (M.ue) z(`Überstunden-Zuschlag (${STD(M.ueStd)} Std.)`, E(M.ue));
    if (M.ueUnbezahltStd) z(`Überstunden nicht bezahlt: ${STD(M.ueUnbezahltStd)} Std.`, '–', 'sub');
    Object.entries(M.zuschlagListe).forEach(([k, b]) => z(esc(k), E(b)));
    if (M.spesenFrei) z(`Spesen (${M.spesenTage.size} Tage, steuerfrei)`, E(M.spesenFrei));
    if (M.spesenPfl) z(`Spesen (steuerpflichtig)`, E(M.spesenPfl));
    if (M.pauschalBrutto) z(`Pauschal brutto`, E(M.pauschalBrutto));
    if (M.lohnNetto && !netto) z(`Lohn netto ${STD(M.stundenNetto)} Std. (nicht umgerechnet)`, E(M.lohnNetto), 'sub');
    z(netto ? 'Brutto' : 'Gesamt brutto', E(M.brutto), netto ? '' : 'summe');

    let nettoHtml = '';
    if (netto) {
      const d = N.detail;
      const methText = { rechner: 'Netto-Rechner mit deinen Steuerangaben', quote: 'deine Netto-Quote vom Lohnzettel', stunde: 'dein Netto-Stundenlohn' }[D.einst.nettoMethode || 'rechner'];
      if (d) {
        const az = (l, b) => b ? `<div class="zeile sub"><span>− ${l}</span><span class="r">${E(b)}</span></div>` : '';
        nettoHtml += az('Lohnsteuer', d.steuer.lst) + az('Solidaritätszuschlag', d.steuer.soli) + az('Kirchensteuer', d.steuer.kist) +
          az('Krankenversicherung', d.sv.kv) + az('Pflegeversicherung', d.sv.pv) + az('Rentenversicherung', d.sv.rv) + az('Arbeitslosenversicherung', d.sv.av);
      }
      if (M.lohnNetto) nettoHtml += `<div class="zeile"><span>+ Lohn netto (${STD(M.stundenNetto)} Std.)</span><span class="r">${E(M.lohnNetto)}</span></div>`;
      if (M.pauschalNetto) nettoHtml += `<div class="zeile"><span>+ Pauschal netto (${M.pauschalTage} ${M.pauschalTage === 1 ? 'Tag' : 'Tage'})</span><span class="r">${E(M.pauschalNetto)}</span></div>`;
      nettoHtml += `<div class="zeile summe"><span>Netto (ca.)</span><span class="r">${E(N.netto)}</span></div>
        <p class="klein soft">Gerechnet über ${methText}. <a href="#" id="zuEinst">ändern</a></p>`;
      nettoHtml += `<details class="hinweis"><summary><b>Warum es abweichen kann</b> (${N.hinweise.length} Hinweise)</summary><ul>${N.hinweise.map(h => `<li>${esc(h)}</li>`).join('')}</ul></details>`;
    } else {
      if (M.pauschalNetto) nettoHtml += `<div class="zeile"><span>Zusätzlich netto (Pauschalen, nicht umgerechnet)</span><span class="r">${E(M.pauschalNetto)}</span></div>`;
      nettoHtml += '<p class="klein soft">Nichts abgezogen. Tipp auf „Netto“, um es auszurechnen.</p>';
    }


    v.innerHTML = `<div class="reihe" style="justify-content:space-between;margin:4px 0 12px"><h1 style="margin:0">Verdienst</h1><div style="display:flex;align-items:center">${seg('geld', [['brutto', 'Brutto'], ['netto', 'Netto']])}${augeKnopf()}</div></div>
      ${oben().ohneLohn ? lohnFehlt(oben().ohneLohn) : ''}
      ${vorschauHtml()}
      <h2>Details nach Monat</h2>` + monatNav() + `
      <div class="kurz"><div class="kz"><b>${M.tageAnz}</b><span>Tage</span></div><div class="kz"><b>${STD(M.stunden + M.pauschalStd)}</b><span>Stunden</span></div><div class="kz"><b>${M.pauschalTage}</b><span>Pauschal-Tage</span></div></div>
      ${M.ueOffen ? `<div class="hinweis">Bei ${M.ueOffen} ${M.ueOffen === 1 ? 'Schicht' : 'Schichten'} ist noch offen, ob die Überstunden bezahlt werden. Sie sind vorerst als bezahlt gerechnet.</div>` : ''}
      <div class="card">${zeilen.join('')}${nettoHtml}</div>
      <div class="reihe" style="margin:12px 0 18px"><button class="btn" id="pdf">Druckvorschau</button><button class="btn" id="ics2">In Kalender</button></div>
      ${spielHtml()}`;
    bindMonat(v);
    binde($('[data-seg="geld"]', v).parentElement, S, () => renderGeld());
    $$('[data-vb]', v).forEach(b => b.onclick = () => { S.vBis = b.dataset.vb; renderGeld(); });
    const vd = $('#vDatum'); if (vd) vd.onchange = () => { S.vDatum = vd.value || null; renderGeld(); };
    const sp = $('#spiel');
    binde(sp, S.spiel);
    const los = () => { document.activeElement && document.activeElement.blur(); S.spiel.zeigen = true; renderGeld(); setTimeout(() => { const e = $('#spiel .spiel-erg'); e && e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 30); };
    $('#spielGo').onclick = los;
    $$('input', sp).forEach(i => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') los(); }));
    $('#spielReset').onclick = () => { S.spiel = spielLeer(); renderGeld(); toast('Alles auf 0'); };
    $('#spielPlan').onclick = () => { S.spiel = Object.assign({ zeigen: false }, spielVorlage()); renderGeld(); toast('Zahlen aus deinem Plan geholt'); };
    const ze = $('#zuEinst'); if (ze) ze.onclick = (e) => { e.preventDefault(); S.v = 'einst'; render(); setTimeout(() => $('#netto-block') && $('#netto-block').scrollIntoView(), 50); };
    $('#pdf').onclick = drucken;
    $('#ics2').onclick = icsExport;
  }

  // ---------- Zeiträume ----------
  function zrText(z) {
    const t = [];
    if (z.beginn && z.ende) t.push(`Schicht ${z.beginn}–${z.ende}`);
    if (z.stundenlohn != null) t.push(E(z.stundenlohn) + '/Std.');
    (z.zuschlaege || []).forEach(x => t.push((x.name || R.ZNAME[x.art]) + ' ' + zahl(x.prozent) + ' %'));
    if (z.spesen != null) t.push('Spesen ' + E(z.spesen) + '/Tag');
    if (z.pauschal != null) t.push('Pauschal ' + E(z.pauschal) + '/Tag ' + (z.pauschalArt || 'brutto'));
    if (z.ueAb != null) t.push('Überstunden ab ' + zahl(z.ueAb) + ' Std.' + (z.ueProzent ? ' (+' + zahl(z.ueProzent) + ' %)' : ''));
    return t.join(' · ') || 'noch keine Regeln';
  }
  const dKurz = (iso) => iso ? R.vonIso(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
  function renderZeit() {
    const v = $('#v-zeit');
    const l = D.zeitraeume.slice().sort((a, b) => (b.von || '').localeCompare(a.von || ''));
    v.innerHTML = seitenKopf('Zeiträume und Regeln') + `
      <p class="soft klein" style="margin-top:-6px">Leg fest, was von wann bis wann gilt: Schichtzeiten, Stundenlohn, Zuschläge, Spesen, Pauschalen, Überstunden. Zeiträume dürfen sich überlappen.</p>
      <button class="btn btn-main voll" id="neuZ" style="margin-bottom:12px">+ Zeitraum anlegen</button>
      ${l.length ? l.map(z => `<div class="card zr" data-z="${z.id}"><div class="titel">${esc(z.name || 'Zeitraum')}</div><div class="klein">${dKurz(z.von) || 'offen'} – ${dKurz(z.bis) || 'offen'}</div><div class="det">${esc(zrText(z))}</div></div>`).join('')
        : '<div class="leer-hinweis">Noch keine Zeiträume. Ohne Zeitraum gilt der Stundenlohn aus den Einstellungen.</div>'}`;
    $('#neuZ').onclick = () => zeitSheet(null);
    $$('.zr', v).forEach(c => c.onclick = () => zeitSheet(D.zeitraeume.find(z => z.id === c.dataset.z)));
  }

  function zeitSheet(alt) {
    const neu = !alt;
    const f = Object.assign({ id: uid(), name: '', von: praefix() + '-01', bis: '', beginn: '', ende: '', pause: null, stundenlohn: null, zuschlaege: [], spesen: null, spesenFrei: true, pauschal: null, pauschalArt: 'brutto', ueAb: null, ueProzent: null, ueFragen: true },
      neu ? {} : JSON.parse(JSON.stringify(alt)));
    const html = kopf(neu ? 'Zeitraum anlegen' : 'Zeitraum') + `
      <label class="f"><span>Name (z. B. Nachtschicht, Montage Kiel)</span><input type="text" data-k="name"></label>
      <div class="zwei"><label class="f"><span>Von</span><input type="date" data-k="von"></label><label class="f"><span>Bis (leer = offen)</span><input type="date" data-k="bis"></label></div>
      <p class="klein soft">Alles Folgende ist freiwillig. Leer lassen heißt: gilt nicht.</p>
      <div class="block"><h3>Schichtzeiten</h3><div class="drei">
        <label class="f"><span>Beginn</span>${zf('beginn')}</label><label class="f"><span>Ende</span>${zf('ende')}</label>
        <label class="f"><span>Pause (Min.)</span><input type="text" inputmode="numeric" data-k="pause" data-t="num"></label></div>
        <p class="klein soft">Erscheint beim Eintragen als Vorschlag.</p></div>
      <div class="block"><h3>Stundenlohn</h3><label class="f"><span>€ pro Stunde</span><input type="text" inputmode="decimal" data-k="stundenlohn" data-t="num"></label></div>
      <div class="block"><h3>Zuschläge</h3><div id="zl"></div><button type="button" class="btn btn-klein" id="zAdd">+ Zuschlag</button></div>
      <div class="block"><h3>Spesen</h3><label class="f"><span>€ pro Arbeitstag</span><input type="text" inputmode="decimal" data-k="spesen" data-t="num"></label>
        <label class="check"><input type="checkbox" data-k="spesenFrei"> steuerfrei (bei Montage meist ja)</label></div>
      <div class="block"><h3>Pauschal statt Stunden</h3><label class="f"><span>€ pro Arbeitstag</span><input type="text" inputmode="decimal" data-k="pauschal" data-t="num"></label>
        ${seg('pauschalArt', [['brutto', 'Brutto'], ['netto', 'Netto']], 'voll')}</div>
      <div class="block"><h3>Überstunden</h3><div class="zwei">
        <label class="f"><span>ab Stunden pro Schicht</span><input type="text" inputmode="decimal" data-k="ueAb" data-t="num"></label>
        <label class="f"><span>Zuschlag %</span><input type="text" inputmode="decimal" data-k="ueProzent" data-t="num"></label></div>
        <label class="check"><input type="checkbox" data-k="ueFragen"> beim Abhaken nachfragen, ob sie bezahlt werden</label></div>
      ${neu ? '' : '<button class="btn voll" id="fuellen" style="margin-top:6px">Schichten für diesen Zeitraum eintragen</button>'}
      <div class="reihe" style="margin-top:12px">${neu ? '' : '<button class="btn btn-danger" id="del">Löschen</button>'}<button class="btn btn-main" id="ok">Speichern</button></div>`;
    sheet(html, root => {
      binde(root, f);
      function zl() {
        const el = $('#zl', root);
        el.innerHTML = f.zuschlaege.map((z, i) => `<div class="card" style="padding:8px 10px" data-i="${i}">
          <div class="zwei"><label class="f"><span>Art</span><select data-k="art">${ZARTEN.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
          <label class="f"><span>Prozent vom Stundenlohn</span><input type="text" inputmode="decimal" data-k="prozent" data-t="num"></label></div>
          ${z.art === 'nacht' || z.art === 'zeit' ? `<div class="zwei"><label class="f"><span>von Uhr</span>${zf('von')}</label><label class="f"><span>bis Uhr</span>${zf('bis')}</label></div>` : ''}
          <div class="reihe" style="justify-content:space-between"><label class="check" style="margin:4px 0"><input type="checkbox" data-k="steuerfrei"> steuerfrei</label><button type="button" class="btn btn-klein btn-danger" data-weg>Entfernen</button></div></div>`).join('');
        $$('[data-i]', el).forEach(c => {
          const z = f.zuschlaege[c.dataset.i];
          binde(c, z, k => { if (k === 'art') { if (z.art === 'nacht' && !z.von) { z.von = '20:00'; z.bis = '06:00'; } zl(); } });
          $('[data-weg]', c).onclick = () => { f.zuschlaege.splice(c.dataset.i, 1); zl(); };
        });
      }
      zl();
      $('#zAdd', root).onclick = () => { f.zuschlaege.push({ art: 'nacht', prozent: 25, von: '20:00', bis: '06:00', steuerfrei: true }); zl(); };
      function speichern() {
        if (!f.von) { toast('Bitte ein Von-Datum eintragen.'); return false; }
        if (f.bis && f.bis < f.von) { toast('Bis liegt vor Von.'); return false; }
        if (neu) D.zeitraeume.push(f); else Object.assign(alt, f);
        save(); return true;
      }
      $('#ok', root).onclick = () => { if (speichern()) { zu(); render(); toast('Gespeichert'); } };
      const fu = $('#fuellen', root);
      if (fu) fu.onclick = () => {
        if (!speichern()) return;
        if (!f.beginn || !f.ende) { toast('Erst Schichtzeiten eintragen.'); return; }
        const tmp = { id: uid(), datum: f.von, beginn: f.beginn, ende: f.ende, pause: f.pause ?? D.einst.pause, name: f.name };
        schichtSheet(null, f.von, true);
        const root2 = $('#sheetIn');
        ['beginn', 'ende', 'name'].forEach(k => { const el = $(`[data-k="${k}"]`, root2); el.value = tmp[k]; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); });
        const p = $('[data-k="pause"]', root2); p.value = zahl(tmp.pause); p.dispatchEvent(new Event('input'));
        if (f.bis) { const b = $('[data-k="bis"]', root2); b.value = f.bis; b.dispatchEvent(new Event('input')); }
      };
      const del = $('#del', root);
      if (del) del.onclick = async () => {
        const ok = await frage('Diesen Zeitraum löschen? Die Schichten bleiben, rechnen aber ohne seine Regeln.', [{ t: 'Abbrechen', v: false }, { t: 'Löschen', v: true, cls: 'btn-danger' }]);
        if (ok) { D.zeitraeume = D.zeitraeume.filter(z => z.id !== alt.id); save(); render(); toast('Gelöscht'); } else zeitSheet(alt);
      };
    });
  }

  // ---------- Einstellungen ----------
  function renderEinst() {
    const v = $('#v-einst'), e = D.einst, st = e.steuer;
    const opt = (l, cur) => l.map(([val, t]) => `<option value="${val}" ${String(cur ?? '') === String(val) ? 'selected' : ''}>${t}</option>`).join('');
    v.innerHTML = seitenKopf('Einstellungen') + `
      <div class="card">
        <label class="f" style="margin-top:0"><span>Standard-Stundenlohn (€)</span><input type="text" inputmode="decimal" data-k="stundenlohn" data-t="num" placeholder="z. B. 18,50"></label>
        <label class="f"><span>Der Stundenlohn ist</span>${seg('lohnArt', [['brutto', 'Brutto'], ['netto', 'Netto']], 'voll')}</label>
        <label class="f"><span>Standard-Pause (Min.)</span><input type="text" inputmode="numeric" data-k="pause" data-t="num"></label>
        <label class="f"><span>Bundesland (für Feiertage und Kirchensteuer)</span><select data-k="bundesland">${opt(LAENDER, e.bundesland)}</select></label>
        <label class="check"><input type="checkbox" data-k="autoAbhaken"> Vergangene Schichten automatisch abhaken (mit den geplanten Zeiten)</label>
      </div>
      <h2>Schichtlängen und Startzeiten</h2>
      <div class="card" id="vl"></div>
      <h2 id="netto-block">Netto berechnen</h2>
      <div class="card">
        <p class="klein soft" style="margin-top:0">Wie soll die App das Netto ausrechnen?</p>
        ${seg('nettoMethode', [['rechner', 'Rechner'], ['quote', 'Quote'], ['stunde', 'Netto/Std.']], 'voll')}
        <div id="nm"></div>
      </div>
      <div id="stWrap"></div>
      <h2>Daten</h2>
      <div class="card">
        <p class="klein soft" style="margin-top:0">Alles ist nur auf diesem Gerät gespeichert. Mach ab und zu eine Sicherung.</p>
        <div class="reihe"><button class="btn" id="exp">Sicherung speichern</button><button class="btn" id="imp">Sicherung laden</button></div>
        <input type="file" id="impF" accept=".json,application/json" hidden>
        <button class="btn btn-danger voll" id="alles" style="margin-top:10px">Alle Daten löschen</button>
      </div>
      <p class="klein soft">Rechenwerte für ${R.W.jahr}: Grundfreibetrag ${E(R.W.GFB)}, Sozialversicherung nach den Sätzen ${R.W.jahr}.</p>`;
    binde(v.querySelector('.card'), e, save);
    binde($('[data-seg="nettoMethode"]', v).parentElement, e, () => { save(); nm(); });
    function nm() {
      const el = $('#nm', v), sw = $('#stWrap', v);
      if (e.nettoMethode === 'quote') {
        el.innerHTML = `<label class="f"><span>Deine Netto-Quote in % (netto ÷ brutto vom Lohnzettel × 100)</span><input type="text" inputmode="decimal" data-k="nettoQuote" data-t="num" placeholder="z. B. 67"></label>
          <div class="zwei"><label class="f"><span>Brutto Lohnzettel</span><input type="text" inputmode="decimal" id="qb"></label><label class="f"><span>Netto Lohnzettel</span><input type="text" inputmode="decimal" id="qn"></label></div>
          <button class="btn btn-klein" id="qr">Quote ausrechnen</button>`;
        binde(el, e, save);
        $('#qr', el).onclick = () => { const b = num($('#qb', el).value), n = num($('#qn', el).value); if (!b || !n) { toast('Brutto und Netto eintragen.'); return; } e.nettoQuote = Math.round(n / b * 1000) / 10; save(); nm(); toast('Quote: ' + zahl(e.nettoQuote) + ' %'); };
        sw.innerHTML = '';
      } else if (e.nettoMethode === 'stunde') {
        el.innerHTML = `<label class="f"><span>Netto pro Stunde (€)</span><input type="text" inputmode="decimal" data-k="nettoStunde" data-t="num"></label>`;
        binde(el, e, save); sw.innerHTML = '';
      } else {
        el.innerHTML = '<p class="klein soft">Trag unten ein, was du weißt. Was fehlt, wird mit üblichen Werten gerechnet, und die App sagt dir, wo es abweichen kann.</p>';
        sw.innerHTML = `<h2>Steuerangaben</h2><div class="card">
          <label class="f" style="margin-top:0"><span>Steuerklasse</span><select data-k="klasse" data-t="num">${opt([['', 'weiß ich nicht'], [1, 'I'], [2, 'II'], [3, 'III'], [4, 'IV'], [5, 'V'], [6, 'VI']], st.klasse)}</select></label>
          <label class="f"><span>Kinderfreibeträge (steht auf dem Lohnzettel)</span><select data-k="kinder" data-t="num">${opt([['', 'weiß ich nicht'], [0, '0'], [0.5, '0,5'], [1, '1'], [1.5, '1,5'], [2, '2'], [2.5, '2,5'], [3, '3'], [4, '4'], [5, '5']], st.kinder)}</select></label>
          <label class="f"><span>Kinder unter 25 (für die Pflegeversicherung)</span><select data-k="kinderU25" data-t="num">${opt([['', 'weiß ich nicht'], [0, 'keine'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5 oder mehr']], st.kinderU25)}</select></label>
          <label class="f"><span>Kirchensteuer</span><select data-k="kirche" data-t="null">${opt([['', 'weiß ich nicht'], ['ja', 'ja'], ['nein', 'nein']], st.kirche === true ? 'ja' : st.kirche === false ? 'nein' : '')}</select></label>
          <label class="f"><span>Zusatzbeitrag deiner Krankenkasse in % (leer = weiß ich nicht)</span><input type="text" inputmode="decimal" data-k="kvZusatz" data-t="num" placeholder="z. B. 2,9"></label>
          <label class="check"><input type="checkbox" data-k="privat"> privat krankenversichert</label>
          <label class="f"><span>Freibetrag pro Jahr laut Lohnsteuermerkmalen (€, leer = keiner)</span><input type="text" inputmode="decimal" data-k="freibetrag" data-t="num"></label>
        </div>`;
        const kSel = $('[data-k="kirche"]', sw);
        kSel.value = st.kirche === true ? 'ja' : st.kirche === false ? 'nein' : '';
        binde(sw, st, (k) => {
          if (k === 'kirche') st.kirche = st.kirche === 'ja' ? true : st.kirche === 'nein' ? false : null;
          save();
        });
        kSel.value = st.kirche === true ? 'ja' : st.kirche === false ? 'nein' : '';
      }
    }
    nm();
    function vl() {
      const el = $('#vl', v), e = D.einst;
      el.innerHTML = `<p class="klein soft" style="margin-top:0">Beim Eintragen wählst du die Länge, und das Ende wird ausgerechnet. Die Pause wird von der Länge abgezogen.</p>` +
        e.laengen.map((x, i) => `<div class="zwei" data-i="${i}"><label class="f"><span>Länge (Std.)</span><input type="text" inputmode="decimal" data-k="std" data-t="num"></label>
          <label class="f"><span>Pause (Min.) <a href="#" data-weg style="float:right">entfernen</a></span><input type="text" inputmode="numeric" data-k="pause" data-t="num"></label></div>`).join('') +
        `<button class="btn btn-klein" id="lAdd">+ Länge</button>
        <label class="f"><span>Normale Schichtlänge</span><select id="lStd">${e.laengen.map(x => `<option value="${x.std}" ${x.std === e.laenge ? 'selected' : ''}>${zahl(x.std)} Std.</option>`).join('')}</select></label>
        <label class="f"><span>Häufige Startzeiten (mit Komma getrennt, z. B. 6, 7, 8, 18)</span><input type="text" id="starts" value="${esc((e.starts || []).map(z => z.replace(/^0/, '')).join(', '))}"></label>`;
      $$('[data-i]', el).forEach(c => {
        binde(c, e.laengen[c.dataset.i], () => { e.laengen = e.laengen.filter(x => x.std); save(); });
        $('[data-weg]', c).onclick = (ev) => { ev.preventDefault(); e.laengen.splice(c.dataset.i, 1); save(); vl(); };
      });
      $('#lAdd', el).onclick = () => { e.laengen.push({ std: 10, pause: 45 }); save(); vl(); };
      $('#lStd', el).onchange = (ev) => { e.laenge = Number(ev.target.value); save(); };
      $('#starts', el).onchange = (ev) => {
        const l = ev.target.value.split(/[,;\s]+/).map(zeitParse).filter(Boolean);
        e.starts = [...new Set(l)].sort(); save(); vl(); toast('Startzeiten gespeichert');
      };
    }
    vl();
    $('#exp').onclick = () => laden(JSON.stringify(D, null, 1), 'schichten-sicherung-' + R.iso(new Date()) + '.json', 'application/json');
    $('#imp').onclick = () => $('#impF').click();
    $('#impF').onchange = async (ev) => {
      const file = ev.target.files[0]; if (!file) return;
      try {
        const neu = JSON.parse(await file.text());
        if (!neu || !Array.isArray(neu.schichten)) throw new Error();
        const ok = await frage(`Sicherung laden? Sie enthält ${neu.schichten.length} Schichten und ersetzt die Daten auf diesem Gerät.`, [{ t: 'Abbrechen', v: false }, { t: 'Laden', v: true, cls: 'btn-main' }]);
        if (ok) { localStorage.setItem(KEY, JSON.stringify(neu)); location.reload(); }
      } catch (e) { toast('Die Datei ist keine gültige Sicherung.'); }
    };
    $('#alles').onclick = async () => {
      const ok = await frage('Wirklich alle Schichten, Zeiträume und Einstellungen löschen? Das lässt sich nicht rückgängig machen.', [{ t: 'Abbrechen', v: false }, { t: 'Alles löschen', v: true, cls: 'btn-danger' }]);
      if (ok) { localStorage.removeItem(KEY); location.reload(); }
    };
  }

  // ---------- Export ----------
  function laden(text, name, typ) {
    const blob = new Blob([text], { type: typ });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function icsExport() {
    const l = D.schichten.filter(s => s.datum.startsWith(praefix()) && s.status !== 'frei').sort((a, b) => a.datum.localeCompare(b.datum));
    if (!l.length) { toast('In diesem Monat sind keine Schichten eingetragen.'); return; }
    const p2 = (n) => String(n).padStart(2, '0');
    const dt = (iso, hhmm, plus) => { const d = R.vonIso(iso); if (plus) d.setDate(d.getDate() + 1); return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + 'T' + hhmm.replace(':', '') + '00'; };
    const escI = (s) => String(s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
    const now = new Date(), stamp = now.getUTCFullYear() + p2(now.getUTCMonth() + 1) + p2(now.getUTCDate()) + 'T' + p2(now.getUTCHours()) + p2(now.getUTCMinutes()) + '00Z';
    const ev = l.map(s => {
      const titel = (s.name || 'Schicht') + (s.ort ? ' · ' + s.ort : '');
      const lines = ['BEGIN:VEVENT', 'UID:' + s.id + '@schichten-app', 'DTSTAMP:' + stamp, 'SUMMARY:' + escI(titel + (s.status === 'gearbeitet' ? ' ✓' : ''))];
      if (s.beginn && s.ende) {
        const [a, b] = R.intervall(s);
        lines.push('DTSTART;TZID=Europe/Berlin:' + dt(s.datum, s.beginn), 'DTEND;TZID=Europe/Berlin:' + dt(s.datum, s.ende, b > 1440));
      } else {
        lines.push('DTSTART;VALUE=DATE:' + s.datum.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + R.plusTage(s.datum, 1).replace(/-/g, ''));
      }
      if (s.ort) lines.push('LOCATION:' + escI(s.ort));
      if (s.notiz) lines.push('DESCRIPTION:' + escI(s.notiz));
      lines.push('END:VEVENT');
      return lines.join('\r\n');
    });
    const tz = ['BEGIN:VTIMEZONE', 'TZID:Europe/Berlin', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:MESZ', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
      'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:MEZ', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE'].join('\r\n');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Schichten-App//DE', 'CALSCALE:GREGORIAN', tz, ...ev, 'END:VCALENDAR'].join('\r\n');
    laden(ics, 'schichten-' + praefix() + '.ics', 'text/calendar');
    toast(l.length + ' Schichten für den Kalender bereit');
  }
  // ---------- Druckvorschau als Tabelle ----------
  const P = { von: null, bis: null, mitGeplant: true, freieTage: false };
  function druckZeilen() {
    const zeilen = [];
    let d = P.von;
    while (d <= P.bis && zeilen.length < 1000) {
      const tag = R.vonIso(d), ft = R.feiertag(d, D.einst.bundesland);
      const sch = D.schichten.filter(x => x.datum === d && (P.mitGeplant || x.status !== 'geplant') && (P.freieTage || x.status !== 'frei'))
        .sort((a, b) => (a.beginn || '').localeCompare(b.beginn || ''));
      if (!sch.length && P.freieTage) zeilen.push({ datum: d, wt: WT[tag.getDay()], schicht: ft || 'frei', frei: true });
      sch.forEach(x => {
        const w = R.schichtWert(x, D);
        const zus = x.status === 'frei' ? 0 : w.ueZuschlag + w.zuschlagFrei + w.zuschlagPfl;
        const art = x.status === 'frei' ? 'Frei' : w.art === 'pauschal' ? 'Pauschal ' + w.pauschalArt : 'Stunden' + (w.lohnNetto ? ' (netto)' : '');
        const betrag = x.status === 'frei' ? null : w.art === 'pauschal' ? w.pauschal : w.lohn + zus;
        zeilen.push({
          datum: d, wt: WT[tag.getDay()], schicht: (x.name || (w.art === 'pauschal' ? 'Pauschal' : 'Schicht')) + (x.ort ? ' · ' + x.ort : '') + (ft ? ' (' + ft + ')' : ''),
          beginn: x.beginn || '', ende: x.ende || '', pause: x.beginn ? (Number(x.pause) || 0) : null,
          std: x.status === 'frei' || !x.beginn ? null : w.stunden, art,
          lohnStd: w.art === 'stunden' && x.status !== 'frei' ? w.lohnStd : null,
          zus: zus || null, spesen: x.status !== 'frei' && w.spesen ? w.spesen : null, betrag,
          status: x.status === 'gearbeitet' ? (x.auto ? '✓ auto' : '✓') : x.status === 'geplant' ? 'geplant' : 'frei',
          notiz: x.notiz || '', frei: x.status === 'frei'
        });
      });
      d = R.plusTage(d, 1);
    }
    return zeilen;
  }
  function druckVorschau() {
    if (!P.von) { P.von = praefix() + '-01'; P.bis = letzterTag(P.von); }
    const z = druckZeilen();
    const B = R.bereich(P.von, P.bis, D, { mitGeplant: P.mitGeplant });
    const nettoCa = nettoBereich(P.von, P.bis, { mitGeplant: P.mitGeplant });
    const sum = (k) => z.reduce((a, r) => a + (r[k] || 0), 0);
    const zahlZ = (n, euro) => n == null ? '' : euro ? E(n) : STD(n);
    const dk = (iso) => iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' + iso.slice(0, 4);
    const titel = P.von.slice(8) === '01' && P.bis === letzterTag(P.von) ? MON[Number(P.von.slice(5, 7)) - 1] + ' ' + P.von.slice(0, 4) : dk(P.von) + ' – ' + dk(P.bis);
    const el = $('#seite');
    el.innerHTML = `<div class="seite-steuer">
        <div class="reihe" style="justify-content:space-between"><button class="btn" id="pZu">‹ Zurück</button><b>Druckvorschau</b>
          <span class="reihe"><button class="btn" id="pCsv">Als Excel-Datei</button><button class="btn btn-main" id="pDruck">Drucken / PDF</button></span></div>
        <div class="reihe" style="margin-top:8px">
          <button class="pfeil" id="pVor" aria-label="Vormonat">‹</button>
          <label class="f" style="margin:0;flex:1"><span>Von</span><input type="date" id="pVon" value="${P.von}"></label>
          <label class="f" style="margin:0;flex:1"><span>Bis</span><input type="date" id="pBis" value="${P.bis}"></label>
          <button class="pfeil" id="pNach" aria-label="Nächster Monat">›</button>
        </div>
        <div class="reihe">
          <label class="check"><input type="checkbox" id="pGepl" ${P.mitGeplant ? 'checked' : ''}> geplante Schichten mit anzeigen</label>
          <label class="check"><input type="checkbox" id="pFrei" ${P.freieTage ? 'checked' : ''}> freie Tage mit anzeigen</label>
        </div>
      </div>
      <div class="blatt">
        <h1>Arbeitszeit und Verdienst · ${titel}</h1>
        <div class="tab-scroll"><table class="excel">
          <thead><tr><th></th><th>Datum</th><th>Tag</th><th>Schicht</th><th>Beginn</th><th>Ende</th><th class="r">Pause</th><th class="r">Std.</th><th>Art</th><th class="r">Lohn/Std.</th><th class="r">Zuschläge</th><th class="r">Spesen</th><th class="r">Betrag</th><th>Status</th><th>Notiz</th></tr></thead>
          <tbody>${z.map((r, i) => `<tr class="${r.frei ? 'frei' : ''} ${r.status === 'geplant' ? 'gepl' : ''}"><td class="nr">${i + 1}</td><td>${dk(r.datum)}</td><td>${r.wt}</td><td>${esc(r.schicht)}</td><td>${r.beginn || ''}</td><td>${r.ende || ''}</td>
            <td class="r">${r.pause == null ? '' : r.pause}</td><td class="r">${zahlZ(r.std)}</td><td>${esc(r.art || '')}</td><td class="r">${zahlZ(r.lohnStd, 1)}</td><td class="r">${zahlZ(r.zus, 1)}</td><td class="r">${zahlZ(r.spesen, 1)}</td><td class="r">${zahlZ(r.betrag, 1)}</td><td>${r.status || ''}</td><td>${esc(r.notiz || '')}</td></tr>`).join('')
            || '<tr><td></td><td colspan="14" class="leer">Keine Schichten in diesem Zeitraum.</td></tr>'}</tbody>
          <tfoot><tr><td></td><td colspan="6">Summe</td><td class="r">${STD(sum('std'))}</td><td></td><td></td><td class="r">${E(sum('zus'))}</td><td class="r">${E(sum('spesen'))}</td><td class="r">${E(sum('betrag'))}</td><td colspan="2"></td></tr></tfoot>
        </table></div>
        <table class="excel summe-tab"><tbody>
          <tr><td>Tage mit Schicht</td><td class="r">${B.tageAnz}</td></tr>
          <tr><td>Stunden</td><td class="r">${STD(B.stunden + B.pauschalStd)}</td></tr>
          <tr><td>Brutto gesamt (mit Spesen)</td><td class="r">${E(B.brutto)}</td></tr>
          ${B.nettoExtra ? `<tr><td>Netto-Beträge (nicht umgerechnet)</td><td class="r">${E(B.nettoExtra)}</td></tr>` : ''}
          <tr class="fett"><td>Netto ca. (alles zusammen)</td><td class="r">${E(nettoCa)}</td></tr>
        </tbody></table>
        <p class="fuss">${P.mitGeplant ? 'Mit geplanten Schichten (noch nicht gearbeitet).' : 'Nur gearbeitete Schichten.'} In der Spalte „Betrag“ stehen Pauschalen so, wie sie eingetragen sind (brutto oder netto). Netto ist eine Näherung. Erstellt am ${new Date().toLocaleDateString('de-DE')}.</p>
      </div>`;
    el.hidden = false; document.body.classList.add('seite-offen'); el.scrollTop = 0;
    $('#pZu').onclick = () => { el.hidden = true; document.body.classList.remove('seite-offen'); };
    $('#pDruck').onclick = () => window.print();
    $('#pCsv').onclick = () => csvExport(z, titel);
    $('#pVon').onchange = (e) => { if (e.target.value) { P.von = e.target.value; if (P.bis < P.von) P.bis = P.von; druckVorschau(); } };
    $('#pBis').onchange = (e) => { if (e.target.value) { P.bis = e.target.value; if (P.bis < P.von) P.von = P.bis; druckVorschau(); } };
    const mon = (n) => { const d = R.vonIso(P.von.slice(0, 8) + '01'); d.setMonth(d.getMonth() + n); P.von = R.iso(d); P.bis = letzterTag(P.von); druckVorschau(); };
    $('#pVor').onclick = () => mon(-1); $('#pNach').onclick = () => mon(1);
    $('#pGepl').onchange = (e) => { P.mitGeplant = e.target.checked; druckVorschau(); };
    $('#pFrei').onchange = (e) => { P.freieTage = e.target.checked; druckVorschau(); };
  }
  // CSV mit Semikolon und Komma-Dezimalen: öffnet sich in Excel und Numbers als Tabelle
  function csvExport(z, titel) {
    const f = (n) => n == null ? '' : (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
    const q = (t) => { t = String(t == null ? '' : t); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const kopfZ = ['Datum', 'Tag', 'Schicht', 'Beginn', 'Ende', 'Pause (Min.)', 'Stunden', 'Art', 'Lohn pro Std. (€)', 'Zuschläge (€)', 'Spesen (€)', 'Betrag (€)', 'Status', 'Notiz'];
    const dk = (iso) => iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' + iso.slice(0, 4);
    const rows = z.map(r => [dk(r.datum), r.wt, r.schicht, r.beginn, r.ende, r.pause == null ? '' : r.pause, f(r.std), r.art || '', f(r.lohnStd), f(r.zus), f(r.spesen), f(r.betrag), (r.status || '').replace('✓', 'erledigt'), r.notiz]);
    const text = '﻿' + [kopfZ, ...rows].map(r => r.map(q).join(';')).join('\r\n');
    laden(text, 'schichten-' + titel.replace(/[^\w\-äöüÄÖÜß]+/g, '-') + '.csv', 'text/csv;charset=utf-8');
    toast('Excel-Datei gespeichert');
  }
  function drucken() { P.von = praefix() + '-01'; P.bis = letzterTag(P.von); druckVorschau(); }

  render();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#sheet').hidden) render(); });
  setInterval(() => { if (!document.hidden && $('#sheet').hidden) render(); }, 5 * 60 * 1000);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
})();
