// Rechenkern der Schichten-App: Stunden, Verdienst, Feiertage, Lohnsteuer (Näherung 2026)
(function (G) {
  'use strict';
  const R = {};

  // ---------- Werte 2026 (Quellen: § 32a EStG, BMF, Sozialversicherung 2026) ----------
  R.W = {
    jahr: 2026,
    GFB: 12348,          // Grundfreibetrag
    ANP: 1230,           // Arbeitnehmer-Pauschbetrag
    SAP: 36,             // Sonderausgaben-Pauschbetrag
    EBA: 4260,           // Entlastungsbetrag Alleinerziehende (Klasse II)
    KFB_ELTERNTEIL: 3414 + 1464, // Kinderfreibetrag + BEA je Elternteil
    SOLI_FG: 20350,      // Soli-Freigrenze (Klasse III: doppelt)
    KV: 14.6, KV_ERM: 14.0, KV_ZUSATZ_SCHNITT: 2.9,
    PV: 3.6, PV_KINDERLOS: 0.6, PV_ABSCHLAG: 0.25,
    RV: 18.6, AV: 2.6,
    BBG_KV: 5812.5, BBG_RV: 8450,   // je Monat
    MIDI_BIS: 2000, MINI_BIS: 603
  };

  // Tarif § 32a Abs. 1 EStG ab VZ 2026
  R.est = function (x) {
    x = Math.floor(Math.max(0, x));
    if (x <= 12348) return 0;
    if (x <= 17799) { const y = (x - 12348) / 1e4; return Math.floor((914.51 * y + 1400) * y); }
    if (x <= 69878) { const z = (x - 17799) / 1e4; return Math.floor((173.10 * z + 2397) * z + 1034.87); }
    if (x <= 277825) return Math.floor(0.42 * x - 11135.63);
    return Math.floor(0.45 * x - 19470.38);
  };

  function steuerNachKlasse(zve, kl) {
    if (zve <= 0) return 0;
    if (kl === 3) return 2 * R.est(zve / 2);
    if (kl === 5 || kl === 6) {
      // § 39b Abs. 2 Satz 7 EStG, vereinfacht (ohne Stufengrenzen)
      const t = 2 * (R.est(zve * 1.25) - R.est(zve * 0.75));
      return Math.floor(Math.max(t, zve * 0.14));
    }
    return R.est(zve);
  }

  // ---------- Netto-Rechner (Monat) ----------
  // brutto: steuer- und SV-pflichtiger Monatsbetrag; frei: steuer-/SV-freie Teile (werden voll addiert)
  // st: Steuerangaben, null-Werte = unbekannt
  R.netto = function (brutto, st) {
    const W = R.W, hin = [];
    st = st || {};
    const kl = st.klasse || 1;
    if (!st.klasse) hin.push('Steuerklasse fehlt, gerechnet mit Klasse I.');
    const kinder = st.kinder == null ? 0 : Number(st.kinder);
    if (st.kinder == null) hin.push('Kinderfreibeträge fehlen, gerechnet ohne Kinder. Das betrifft vor allem Pflegeversicherung, Soli und Kirchensteuer.');
    const kirche = st.kirche == null ? false : !!st.kirche;
    if (st.kirche == null) hin.push('Kirchensteuer unbekannt, gerechnet ohne Kirchensteuer.');
    const zusatz = st.kvZusatz == null ? W.KV_ZUSATZ_SCHNITT : Number(st.kvZusatz);
    if (st.kvZusatz == null) hin.push('Krankenkasse fehlt, gerechnet mit dem Durchschnitts-Zusatzbeitrag von ' + fmtP(W.KV_ZUSATZ_SCHNITT) + '. Das kann ein paar Euro abweichen.');
    const bl = st.bundesland || null;
    if (!bl && kirche) hin.push('Bundesland fehlt, Kirchensteuer mit 9 % gerechnet (in Bayern und Baden-Württemberg 8 %).');
    const kvPrivat = !!st.privat;
    const frei = st.freibetrag == null ? 0 : Number(st.freibetrag) || 0;
    const kinderU25 = st.kinderU25 == null ? (kinder > 0 ? 1 : 0) : Number(st.kinderU25);

    // Sozialversicherung (Arbeitnehmeranteil)
    const mKV = Math.min(brutto, W.BBG_KV), mRV = Math.min(brutto, W.BBG_RV);
    let pvSatz = W.PV / 2;
    if (kinderU25 === 0 && kinder === 0) pvSatz += W.PV_KINDERLOS;
    if (kinderU25 >= 2) pvSatz -= W.PV_ABSCHLAG * (Math.min(kinderU25, 5) - 1);
    if (bl === 'SN') pvSatz += 0.5;
    const sv = {
      kv: kvPrivat ? 0 : mKV * (W.KV / 2 + zusatz / 2) / 100,
      pv: kvPrivat ? 0 : mKV * pvSatz / 100,
      rv: mRV * (W.RV / 2) / 100,
      av: mRV * (W.AV / 2) / 100
    };
    if (kvPrivat) hin.push('Privat versichert: Kranken- und Pflegeversicherung sind nicht abgezogen. Deinen eigenen Beitrag musst du selbst abziehen.');
    if (brutto > W.MINI_BIS && brutto <= W.MIDI_BIS) hin.push('Brutto unter 2.000 €: Bleibt der ganze Monat darunter (Midijob), sind die Sozialabgaben in Wirklichkeit etwas niedriger.');
    if (brutto > 0 && brutto <= W.MINI_BIS) hin.push('Bisher erst bis 603 € brutto. Ist das dein ganzer Monatslohn (Minijob), gelten andere Regeln und die Rechnung passt nicht.');

    // Lohnsteuer: Monat hochgerechnet aufs Jahr
    const J = brutto * 12;
    const vorsorge = 12 * ((Math.min(brutto, W.BBG_RV) * W.RV / 2 / 100) +
      (kvPrivat ? 0 : mKV * (W.KV_ERM / 2 + zusatz / 2) / 100 + mKV * pvSatz / 100) +
      (Math.min(brutto, W.BBG_RV) * W.AV / 2 / 100));
    let zve = J - vorsorge - frei * 1;
    if (kl !== 6) zve -= W.ANP + W.SAP;
    if (kl === 2) zve -= W.EBA;
    zve = Math.max(0, zve);
    const lstJ = steuerNachKlasse(zve, kl);
    // Soli und Kirchensteuer mit Kinderfreibeträgen
    const kfb = (kl === 4 ? 1 : 2) * W.KFB_ELTERNTEIL * kinder;
    const zveK = Math.max(0, zve - (kl === 5 || kl === 6 ? 0 : kfb));
    const lstK = steuerNachKlasse(zveK, kl);
    const fg = kl === 3 ? 2 * W.SOLI_FG : W.SOLI_FG;
    const soliJ = lstK > fg ? Math.min(lstK * 0.055, (lstK - fg) * 0.119) : 0;
    const kiSatz = (bl === 'BY' || bl === 'BW') ? 8 : 9;
    const kistJ = kirche ? lstK * kiSatz / 100 : 0;
    if (kl === 5 || kl === 6) hin.push('Steuerklasse ' + (kl === 5 ? 'V' : 'VI') + ' wird vereinfacht gerechnet, hier sind größere Abweichungen möglich.');
    if (frei) hin.push('Freibetrag aus deinen Lohnsteuermerkmalen ist berücksichtigt.');

    const st_ = { lst: lstJ / 12, soli: soliJ / 12, kist: kistJ / 12 };
    const abzug = sv.kv + sv.pv + sv.rv + sv.av + st_.lst + st_.soli + st_.kist;
    return { brutto, sv, steuer: st_, abzug, netto: brutto - abzug, hinweise: hin };
  };

  function fmtP(n) { return String(n).replace('.', ',') + ' %'; }

  // ---------- Datum und Feiertage ----------
  R.iso = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  R.vonIso = function (s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  R.montag = function (iso) { const d = R.vonIso(iso); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return R.iso(d); };
  // Ende einer Schicht als Datum (Nachtschicht: am Folgetag)
  R.ende = function (s) {
    if (!s.beginn || !s.ende) { const d = R.vonIso(R.plusTage(s.datum, 1)); return d; }
    const [a, b] = R.intervall(s); const d = R.vonIso(s.datum); d.setMinutes(b); return d;
  };
  R.plusTage = function (s, n) { const d = R.vonIso(s); d.setDate(d.getDate() + n); return R.iso(d); };

  function ostern(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mon = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mon - 1, tag);
  }
  const fCache = {};
  R.feiertage = function (y, bl) {
    const key = y + (bl || '');
    if (fCache[key]) return fCache[key];
    const o = ostern(y), f = {};
    const add = (d, n) => { f[typeof d === 'string' ? d : R.iso(d)] = n; };
    const os = (n) => { const d = new Date(o); d.setDate(d.getDate() + n); return d; };
    const has = (...l) => bl && l.includes(bl);
    add(y + '-01-01', 'Neujahr');
    if (has('BW', 'BY', 'ST')) add(y + '-01-06', 'Heilige Drei Könige');
    if (has('BE', 'MV')) add(y + '-03-08', 'Frauentag');
    add(os(-2), 'Karfreitag');
    if (has('BB')) add(o, 'Ostersonntag');
    add(os(1), 'Ostermontag');
    add(y + '-05-01', 'Tag der Arbeit');
    add(os(39), 'Christi Himmelfahrt');
    if (has('BB')) add(os(49), 'Pfingstsonntag');
    add(os(50), 'Pfingstmontag');
    if (has('BW', 'BY', 'HE', 'NW', 'RP', 'SL')) add(os(60), 'Fronleichnam');
    if (has('SL')) add(y + '-08-15', 'Mariä Himmelfahrt');
    if (has('TH')) add(y + '-09-20', 'Weltkindertag');
    add(y + '-10-03', 'Tag der Deutschen Einheit');
    if (has('BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH')) add(y + '-10-31', 'Reformationstag');
    if (has('BW', 'BY', 'NW', 'RP', 'SL')) add(y + '-11-01', 'Allerheiligen');
    if (has('SN')) { const d = new Date(y, 10, 22); while (d.getDay() !== 3) d.setDate(d.getDate() - 1); add(d, 'Buß- und Bettag'); }
    add(y + '-12-25', '1. Weihnachtstag');
    add(y + '-12-26', '2. Weihnachtstag');
    return (fCache[key] = f);
  };
  R.feiertag = function (iso, bl) { return R.feiertage(Number(iso.slice(0, 4)), bl)[iso] || null; };

  // ---------- Zeiten ----------
  const minVon = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  R.minVon = minVon;

  // Intervall der Schicht in Minuten ab Mitternacht des Schicht-Datums
  R.intervall = function (s) {
    const a = minVon(s.beginn), b0 = minVon(s.ende);
    const b = b0 <= a ? b0 + 1440 : b0;
    return [a, b];
  };
  R.stunden = function (s) {
    if (!s.beginn || !s.ende) return 0;
    const [a, b] = R.intervall(s);
    return Math.max(0, (b - a - (Number(s.pause) || 0)) / 60);
  };

  // Minuten der Schicht, die in tägliche Fenster [von, bis) fallen
  function minutenImFenster(a, b, von, bis) {
    let sum = 0;
    for (let tag = -1; tag <= 2; tag++) {
      const o = tag * 1440, v = o + minVon(von);
      let e = o + minVon(bis);
      if (e <= v) e += 1440;
      sum += Math.max(0, Math.min(b, e) - Math.max(a, v));
    }
    return sum;
  }
  // Minuten auf Tagen, für die test(isoDatum) wahr ist
  function minutenAnTagen(datum, a, b, test) {
    let sum = 0;
    for (let tag = 0; tag <= 1; tag++) {
      const v = tag * 1440, e = v + 1440;
      const m = Math.max(0, Math.min(b, e) - Math.max(a, v));
      if (m && test(R.plusTage(datum, tag))) sum += m;
    }
    return sum;
  }

  // ---------- Regeln aus Zeiträumen ----------
  R.regelnAm = function (datum, zeitraeume) {
    return (zeitraeume || []).filter(z => (!z.von || z.von <= datum) && (!z.bis || z.bis >= datum))
      .sort((x, y) => (x.von || '').localeCompare(y.von || ''));
  };
  function letzte(regeln, feld) {
    for (let i = regeln.length - 1; i >= 0; i--) { const v = regeln[i][feld]; if (v != null && v !== '') return { wert: v, regel: regeln[i] }; }
    return null;
  }

  // ---------- Verdienst einer Schicht ----------
  // opt.lohnOverride: Was-wäre-wenn-Stundenlohn
  R.schichtWert = function (s, daten, opt) {
    opt = opt || {};
    const e = daten.einst || {}, bl = e.bundesland || null;
    const regeln = R.regelnAm(s.datum, daten.zeitraeume);
    const std = R.stunden(s);
    const r = {
      stunden: std, lohnStd: 0, lohn: 0, ueStd: 0, ueZuschlag: 0, ueOffen: false, ueUnbezahltStd: 0,
      zuschlaege: [], zuschlagFrei: 0, zuschlagPfl: 0,
      spesen: 0, spesenFrei: true, pauschal: 0, pauschalArt: null, art: 'stunden', regeln
    };
    if (s.status === 'frei') { r.art = 'frei'; return r; }

    // Spesen
    if (s.spesen != null && s.spesen !== '') {
      r.spesen = Number(s.spesen) || 0;
      const sr = letzte(regeln, 'spesen'); r.spesenFrei = sr ? sr.regel.spesenFrei !== false : true;
    } else {
      const sr = letzte(regeln, 'spesen');
      if (sr) { r.spesen = Number(sr.wert) || 0; r.spesenFrei = sr.regel.spesenFrei !== false; }
    }

    // Abrechnungsart
    let art = s.abrechnung || 'auto';
    let pb = null, pa = 'brutto';
    if (art === 'pauschal') { pb = Number(s.pauschal) || 0; pa = s.pauschalArt || 'brutto'; }
    else if (art === 'auto') {
      const pr = letzte(regeln, 'pauschal');
      if (pr) { art = 'pauschal'; pb = Number(pr.wert) || 0; pa = pr.regel.pauschalArt || 'brutto'; }
      else art = 'stunden';
    }
    if (art === 'pauschal') {
      r.art = 'pauschal'; r.pauschal = pb; r.pauschalArt = pa;
      return r;
    }

    // Stundenlohn
    let lohn;
    if (opt.lohnOverride != null) lohn = opt.lohnOverride;
    else if (s.stundenlohn != null && s.stundenlohn !== '') lohn = Number(s.stundenlohn);
    else {
      const lr = letzte(regeln, 'stundenlohn');
      if (lr) lohn = Number(lr.wert);
      else { lohn = Number(e.stundenlohn) || 0; r.lohnNetto = e.lohnArt === 'netto'; }
    }
    r.lohnStd = lohn;

    // Überstunden
    const ur = letzte(regeln, 'ueAb');
    let bezahlt = std;
    if (ur && std > Number(ur.wert)) {
      const ab = Number(ur.wert);
      r.ueStd = std - ab;
      if (s.ueBezahlt === false) { bezahlt = ab; r.ueUnbezahltStd = r.ueStd; r.ueStd = 0; }
      else {
        if (s.ueBezahlt == null && ur.regel.ueFragen !== false && !s.auto) r.ueOffen = true;
        r.ueZuschlag = r.ueStd * lohn * (Number(ur.regel.ueProzent) || 0) / 100;
      }
    }
    r.lohn = bezahlt * lohn;

    // Zuschläge
    if (s.beginn && s.ende) {
      const [a, b] = R.intervall(s);
      const dauer = b - a, faktor = dauer > 0 ? Math.max(0, dauer - (Number(s.pause) || 0)) / dauer : 0;
      regeln.forEach(rg => (rg.zuschlaege || []).forEach(z => {
        let min = 0;
        if (z.art === 'nacht' || z.art === 'zeit') min = minutenImFenster(a, b, z.von || '20:00', z.bis || '06:00');
        else if (z.art === 'sonntag') min = minutenAnTagen(s.datum, a, b, d => R.vonIso(d).getDay() === 0);
        else if (z.art === 'samstag') min = minutenAnTagen(s.datum, a, b, d => R.vonIso(d).getDay() === 6);
        else if (z.art === 'feiertag') min = minutenAnTagen(s.datum, a, b, d => !!R.feiertag(d, bl));
        else if (z.art === 'tag') min = dauer;
        const h = min * faktor / 60;
        if (h <= 0) return;
        const betrag = h * lohn * (Number(z.prozent) || 0) / 100;
        const frei = z.steuerfrei !== false;
        r.zuschlaege.push({ name: z.name || ZNAME[z.art] || 'Zuschlag', stunden: h, betrag, frei });
        if (frei) r.zuschlagFrei += betrag; else r.zuschlagPfl += betrag;
      }));
    }
    return r;
  };
  const ZNAME = { nacht: 'Nachtzuschlag', sonntag: 'Sonntagszuschlag', samstag: 'Samstagszuschlag', feiertag: 'Feiertagszuschlag', zeit: 'Zeitzuschlag', tag: 'Tageszuschlag' };
  R.ZNAME = ZNAME;

  // ---------- Monatssumme ----------
  // opt.mitGeplant: geplante Schichten mitrechnen (Vorschau); opt.lohnOverride
  R.monat = function (jahr, monat, daten, opt) {
    const pre = jahr + '-' + String(monat).padStart(2, '0');
    return R.summe((daten.schichten || []).filter(s => s.datum.startsWith(pre)), daten, opt);
  };
  // Summe für Schichten zwischen von und bis (je einschließlich, ISO-Datum)
  R.bereich = function (von, bis, daten, opt) {
    return R.summe((daten.schichten || []).filter(s => s.datum >= von && s.datum <= bis), daten, opt);
  };
  R.summe = function (sch, daten, opt) {
    opt = opt || {};
    const S = {
      tage: new Set(), tageGeplant: new Set(), stunden: 0, stundenGeplant: 0, lohn: 0, ue: 0, ueStd: 0, ueOffen: 0, ueUnbezahltStd: 0,
      zuschlagFrei: 0, zuschlagPfl: 0, zuschlagListe: {}, spesenFrei: 0, spesenPfl: 0, spesenTage: new Set(),
      pauschalBrutto: 0, pauschalNetto: 0, pauschalTage: 0, pauschalStd: 0, schichten: 0, offen: 0,
      lohnNetto: 0, stundenNetto: 0, ohneLohn: 0
    };
    sch.forEach(s => {
      if (s.status === 'frei') return;
      const gearbeitet = s.status === 'gearbeitet';
      if (!gearbeitet) { S.tageGeplant.add(s.datum); S.stundenGeplant += R.stunden(s); if (s.datum < R.iso(new Date())) S.offen++; }
      if (!gearbeitet && !opt.mitGeplant) return;
      const w = R.schichtWert(s, daten, opt);
      S.schichten++;
      S.tage.add(s.datum);
      if (w.spesen) { if (!S.spesenTage.has(s.datum)) { S.spesenTage.add(s.datum); if (w.spesenFrei) S.spesenFrei += w.spesen; else S.spesenPfl += w.spesen; } }
      if (w.art === 'pauschal') {
        S.pauschalTage++; S.pauschalStd += w.stunden;
        if (w.pauschalArt === 'netto') S.pauschalNetto += w.pauschal; else S.pauschalBrutto += w.pauschal;
        return;
      }
      if (!w.lohnStd && w.stunden) S.ohneLohn++;
      if (w.lohnNetto) {
        // Netto-Stundenlohn: wird nicht versteuert, kommt so aufs Netto
        S.stunden += w.stunden; S.stundenNetto += w.stunden; S.ueStd += w.ueStd; S.ueUnbezahltStd += w.ueUnbezahltStd;
        if (w.ueOffen && gearbeitet) S.ueOffen++;
        S.lohnNetto += w.lohn + w.ueZuschlag + w.zuschlagFrei + w.zuschlagPfl;
        return;
      }
      S.stunden += w.stunden; S.lohn += w.lohn; S.ue += w.ueZuschlag; S.ueStd += w.ueStd; S.ueUnbezahltStd += w.ueUnbezahltStd;
      if (w.ueOffen && gearbeitet) S.ueOffen++;
      S.zuschlagFrei += w.zuschlagFrei; S.zuschlagPfl += w.zuschlagPfl;
      w.zuschlaege.forEach(z => { const k = z.name + (z.frei ? '' : ' (steuerpflichtig)'); S.zuschlagListe[k] = (S.zuschlagListe[k] || 0) + z.betrag; });
    });
    S.bruttoPfl = S.lohn + S.ue + S.zuschlagPfl + S.spesenPfl + S.pauschalBrutto;
    S.bruttoFrei = S.zuschlagFrei + S.spesenFrei;
    S.brutto = S.bruttoPfl + S.bruttoFrei;
    S.nettoExtra = S.pauschalNetto + S.lohnNetto;
    S.tageAnz = S.tage.size;
    S.auto = sch.filter(s => s.status === 'gearbeitet' && s.auto).length;
    return S;
  };

  // Netto nach gewählter Methode
  R.nettoMonat = function (S, einst) {
    const e = einst || {}, m = e.nettoMethode || 'rechner';
    const hin = [];
    let netto, detail = null;
    if (m === 'quote') {
      const q = Number(e.nettoQuote) || 0;
      if (!q) hin.push('Netto-Quote fehlt. Trag sie in den Einstellungen ein (netto ÷ brutto von deinem Lohnzettel).');
      netto = S.bruttoPfl * q / 100 + S.bruttoFrei;
      hin.push('Gerechnet mit deiner Quote von ' + String(q).replace('.', ',') + ' %. Ändert sich dein Lohn stark, stimmt die Quote nicht mehr genau.');
    } else if (m === 'stunde') {
      const n = Number(e.nettoStunde) || 0;
      if (!n) hin.push('Netto-Stundenlohn fehlt. Trag ihn in den Einstellungen ein.');
      netto = S.stunden * n + S.bruttoFrei;
      hin.push('Gerechnet mit ' + String(n).replace('.', ',') + ' € netto pro Stunde. Überstunden- und steuerpflichtige Zuschläge sind darin nicht extra enthalten.');
      if (S.pauschalBrutto) hin.push('Brutto-Pauschalen sind bei dieser Methode nicht eingerechnet.');
    } else {
      detail = R.netto(S.bruttoPfl, e.steuer);
      netto = detail.netto + S.bruttoFrei;
      hin.push(...detail.hinweise);
      hin.push('Lohnsteuer ist eine Näherung: Der Monat wird aufs Jahr hochgerechnet. Schwankt dein Lohn, gleicht sich das teils erst über den Jahresausgleich aus.');
    }
    if (S.zuschlagFrei) hin.push('Zuschläge sind als steuer- und beitragsfrei angenommen. Beitragsfrei sind sie nur bis 25 € Grundlohn pro Stunde, steuerfrei bis 50 €.');
    if (S.spesenFrei) hin.push('Spesen sind als steuerfrei angenommen und voll im Netto enthalten.');
    netto += S.pauschalNetto + (S.lohnNetto || 0);
    if (S.pauschalNetto) hin.push('Netto-Pauschalen (' + R.euro(S.pauschalNetto) + ') sind ohne Abzug dazugezählt.');
    if (S.lohnNetto) hin.push('Netto-Stundenlohn (' + R.euro(S.lohnNetto) + ') ist ohne Abzug dazugezählt.');
    return { netto, detail, hinweise: hin };
  };

  R.verbergen = false;
  R.euro = function (n) { if (R.verbergen) return '••• €'; return (Math.round((n || 0) * 100) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'; };
  R.std = function (n) { return (Math.round((n || 0) * 100) / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 }); };

  G.R = R;
  if (typeof module !== 'undefined') module.exports = R;
})(typeof window !== 'undefined' ? window : globalThis);
