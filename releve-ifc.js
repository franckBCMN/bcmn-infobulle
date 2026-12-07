/* BCMN — Relevé du modèle Tekla affiché dans Trimble Connect → IFC simplifié (volumes) lisible par BCMN Chantier.
   La visionneuse donne, pour chaque pièce : GUID, propriétés (repère, profil, nuance, poids, phase) et boîte englobante.
   Elle ne donne pas la forme exacte : chaque pièce devient un prisme (droit si elle suit un axe, incliné sinon).
   Fait par : BCMN · Créé par : FMAN */
(function (global) {
  "use strict";
  const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  // GUID Tekla / Trimble (8-4-4-4-12 hexadécimal) → GlobalId IFC (22 caractères), comme l'export IFC de Tekla
  function guidIfc(g) {
    g = String(g || "").trim();
    if (/^[0-9A-Za-z_$]{22}$/.test(g)) return g;
    const hex = g.replace(/[{}\-]/g, "");
    if (!/^[0-9a-fA-F]{32}$/.test(hex)) return null;
    const oct = []; for (let i = 0; i < 32; i += 2) oct.push(parseInt(hex.substr(i, 2), 16));
    // 16 octets → 22 caractères : 2 bits puis 5 × 24 bits (4 caractères chacun)
    let s = B64[oct[0] >> 6] + B64[oct[0] & 63];
    for (let i = 1; i < 16; i += 3) { const n = (oct[i] << 16) | (oct[i + 1] << 8) | oct[i + 2]; s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63]; }
    return s;
  }
  function guidAleatoire() { let s = B64[Math.floor(Math.random() * 4)]; for (let i = 0; i < 21; i++) s += B64[Math.floor(Math.random() * 64)]; return s; }
  // texte IFC (STEP) : apostrophes doublées, caractères non ASCII encodés \X2\....\X0\
  function txt(v) {
    if (v == null || v === "") return "$";
    let o = "";
    for (const ch of String(v).slice(0, 250)) { const c = ch.codePointAt(0);
      if (ch === "'") o += "''"; else if (ch === "\\") o += "\\\\"; else if (c >= 32 && c < 127) o += ch;
      else if (c < 0x10000) o += "\\X2\\" + c.toString(16).toUpperCase().padStart(4, "0") + "\\X0\\"; }
    return "'" + o + "'";
  }
  const r = n => { const x = Math.round((+n || 0) * 1e6) / 1e6; return Number.isInteger(x) ? x.toFixed(1) : String(x); };
  const estTole = p => /^(TOLE|PL|FL|PLT|BL|T\d)/i.test(String(p || ""));

  /** assemblages : [{ guid, rep, phase, parts:[{ guid, rep, profil, nuance, kg, lg (mm), phase, boite:{min:{x,y,z},max:{x,y,z}} (m) }] }] */
  function ecrireIfc(assemblages, meta) {
    meta = meta || {};
    const L = []; let n = 0; const add = s => { L.push("#" + (++n) + "=" + s + ";"); return "#" + n; };
    const pt = (x, y, z) => add(`IFCCARTESIANPOINT((${r(x)},${r(y)},${r(z)}))`);
    const dir = (x, y, z) => add(`IFCDIRECTION((${r(x)},${r(y)},${r(z)}))`);
    const origine = pt(0, 0, 0), dz = dir(0, 0, 1), dx = dir(1, 0, 0);
    const pl0 = add(`IFCAXIS2PLACEMENT3D(${origine},${dz},${dx})`);
    const ctx = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.0E-05,${pl0},$)`);
    const sub = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
    const uL = add(`IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)`), uM = add(`IFCSIUNIT(*,.MASSUNIT.,.KILO.,.GRAM.)`);
    const unites = add(`IFCUNITASSIGNMENT((${uL},${uM}))`);
    const projet = add(`IFCPROJECT('${guidAleatoire()}',$,${txt(meta.projet || "Affaire")},${txt("BCMN-RELEVE : relevé du modèle Tekla dans la visionneuse Trimble Connect, géométrie simplifiée")},$,$,$,(${ctx}),${unites})`);
    const plSite = add(`IFCLOCALPLACEMENT($,${pl0})`);
    const site = add(`IFCSITE('${guidAleatoire()}',$,'Site',$,$,${plSite},$,$,.ELEMENT.,$,$,$,$,$)`);
    const bat = add(`IFCBUILDING('${guidAleatoire()}',$,'Bâtiment',$,$,${plSite},$,$,.ELEMENT.,$,$,$)`);
    const niv = add(`IFCBUILDINGSTOREY('${guidAleatoire()}',$,'Niveau 0',$,$,${plSite},$,$,.ELEMENT.,0.0)`);
    add(`IFCRELAGGREGATES('${guidAleatoire()}',$,$,$,${projet},(${site}))`);
    add(`IFCRELAGGREGATES('${guidAleatoire()}',$,$,$,${site},(${bat}))`);
    add(`IFCRELAGGREGATES('${guidAleatoire()}',$,$,$,${bat},(${niv}))`);
    const contenus = [], vus = new Set(), uniq = g => { let x = guidIfc(g) || guidAleatoire(); while (vus.has(x)) x = guidAleatoire(); vus.add(x); return x; };
    const pset = (nom, objs, props) => {
      const ps = props.filter(([, v]) => v !== "" && v != null && !(typeof v === "number" && !isFinite(v))).map(([k, v]) =>
        add(`IFCPROPERTYSINGLEVALUE(${txt(k)},$,${typeof v === "number" ? "IFCREAL(" + r(v) + ")" : "IFCLABEL(" + txt(v) + ")"},$)`));
      if (!ps.length) return;
      const s = add(`IFCPROPERTYSET('${guidAleatoire()}',$,${txt(nom)},$,(${ps.join(",")}))`);
      add(`IFCRELDEFINESBYPROPERTIES('${guidAleatoire()}',$,$,$,(${objs.join(",")}),${s})`);
    };
    let nbIncl = 0;
    for (const A of assemblages) {
      const ids = [];
      for (const p of A.parts) {
        const b = p.boite; if (!b || !b.min || !b.max) continue;
        const ex = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].map(v => Math.max(v, 0.002));
        const lg = (+p.lg || 0) / 1000, grand = Math.max(...ex), tri = ex.slice().sort((a, c) => a - c);
        let solide, classe;
        const droit = !lg || grand >= 0.9 * lg || estTole(p.profil);
        if (droit) {
          // prisme droit dans la boîte
          const prof = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,$,${r(ex[0])},${r(ex[1])})`);
          const pos = add(`IFCAXIS2PLACEMENT3D(${pt((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.min.z)},${dz},${dx})`);
          solide = add(`IFCEXTRUDEDAREASOLID(${prof},${pos},${dz},${r(ex[2])})`);
          classe = estTole(p.profil) ? "IFCPLATE" : (ex[2] === grand && ex[2] > 2 * Math.max(ex[0], ex[1])) ? "IFCCOLUMN" : "IFCBEAM";
        } else {
          // pièce inclinée : prisme le long d'une diagonale de la boîte (sens choisi par défaut : bas → haut, x croissant)
          nbIncl++;
          const s = Math.max(0.03, Math.min(tri[0], lg * 0.2));            // section approchée (épaisseur hors plan)
          const ax = ex.map((v, i) => i), petit = ex.indexOf(tri[0]);
          const d = [0, 1, 2].map(i => i === petit ? 0 : ex[i] - s); const ld = Math.hypot(...d) || lg;
          const u = d.map(v => v / ld);
          const a0 = [b.min.x + (petit === 0 ? ex[0] / 2 : s / 2), b.min.y + (petit === 1 ? ex[1] / 2 : s / 2), b.min.z + (petit === 2 ? ex[2] / 2 : s / 2)];
          // perpendiculaire à l'axe pour orienter la section
          let pp = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]; const dot = pp[0] * u[0] + pp[1] * u[1] + pp[2] * u[2];
          pp = pp.map((v, i) => v - dot * u[i]); const lp = Math.hypot(...pp) || 1; pp = pp.map(v => v / lp);
          const prof = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,$,${r(s)},${r(s)})`);
          const pos = add(`IFCAXIS2PLACEMENT3D(${pt(a0[0], a0[1], a0[2])},${dir(u[0], u[1], u[2])},${dir(pp[0], pp[1], pp[2])})`);
          solide = add(`IFCEXTRUDEDAREASOLID(${prof},${pos},${dz},${r(ld)})`);
          classe = "IFCMEMBER";
        }
        const rep = add(`IFCSHAPEREPRESENTATION(${sub},'Body','SweptSolid',(${solide}))`);
        const forme = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
        const plP = add(`IFCLOCALPLACEMENT(${plSite},${pl0})`);
        const piece = add(`${classe}('${uniq(p.guid)}',$,${txt(p.rep || p.profil || "Pièce")},$,${txt(p.profil)},${plP},${forme},${txt(p.rep)},$)`);
        pset("Tekla Common", [piece], [["Part mark", p.rep || ""], ["Profile", p.profil || ""], ["Material", p.nuance || ""], ["Phase", p.phase || A.phase || ""]]);
        pset("Tekla Quantity", [piece], [["Weight", +p.kg || ""], ["Length", +p.lg || ""]]);
        if (p.nuance) { const m = add(`IFCMATERIAL(${txt(p.nuance)},$,$)`); add(`IFCRELASSOCIATESMATERIAL('${guidAleatoire()}',$,$,$,(${piece}),${m})`); }
        ids.push(piece);
      }
      if (!ids.length) continue;
      if (A.parts.length > 1 || A.guid) {
        const plA = add(`IFCLOCALPLACEMENT(${plSite},${pl0})`);
        const asm = add(`IFCELEMENTASSEMBLY('${uniq(A.guid)}',$,${txt(A.rep || "Assemblage")},$,$,${plA},$,${txt(A.rep)},.NOTDEFINED.,.NOTDEFINED.)`);
        add(`IFCRELAGGREGATES('${guidAleatoire()}',$,$,$,${asm},(${ids.join(",")}))`);
        pset("Tekla Assembly", [asm], [["Assembly mark", A.rep || ""], ["Phase", A.phase || ""]]);
        contenus.push(asm);
      } else contenus.push(...ids);
    }
    if (contenus.length) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${guidAleatoire()}',$,$,$,(${contenus.join(",")}),${niv})`);
    const now = new Date().toISOString().slice(0, 19);
    const tete = ["ISO-10303-21;", "HEADER;", "FILE_DESCRIPTION(('ViewDefinition [ReferenceView]','BCMN-RELEVE geometrie simplifiee'),'2;1');",
      `FILE_NAME(${txt(meta.nom || "releve.ifc")},'${now}',('BCMN'),('BC MetalNord'),'BCMN Outils','BCMN releve visionneuse','');`, "FILE_SCHEMA(('IFC4'));", "ENDSEC;", "DATA;"];
    return { texte: tete.concat(L, ["ENDSEC;", "END-ISO-10303-21;", ""]).join("\n"), nbPieces: assemblages.reduce((s, A) => s + A.parts.filter(p => p.boite).length, 0), nbInclinees: nbIncl };
  }
  global.ReleveIFC = { guidIfc, ecrireIfc };
})(typeof window !== "undefined" ? window : globalThis);
