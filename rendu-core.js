// =====================================================================
//  Cœur de rendu BCMN — scène réaliste + navigation (orbite / visite)
//  Utilisé par le studio de rendu (rendu.html) ET par les pages HTML exportées.
//  Dépendances : three, OrbitControls, PointerLockControls, RoomEnvironment
// =====================================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// ---------------------------------------------------------------------
//  Rendu matière : textures procédurales raccordables (aucun fichier externe)
// ---------------------------------------------------------------------
const MATIERES = {
  // Peintures : surface lisse et nette (pas de grain), vernis léger pour le thermolaqué
  peinture:   { lib: "Acier peint",            metal: 0.10, rugo: 0.42, lisse: true, vernis: 0.25, teinte: true },
  thermo:     { lib: "Acier thermolaqué",      metal: 0.05, rugo: 0.28, lisse: true, vernis: 0.8,  teinte: true },
  galva:      { lib: "Galvanisé à chaud",      metal: 0.85, rugo: 0.40, bump: 0.0008, teinte: false, echelle: 0.45 },
  calamine:   { lib: "Acier brut (calamine)",  metal: 0.65, rugo: 0.55, bump: 0.0010, teinte: false, echelle: 1.2 },
  rouille:    { lib: "Acier rouillé / Corten", metal: 0.15, rugo: 0.92, bump: 0.0030, teinte: false, echelle: 1.0 },
  inox:       { lib: "Inox brossé",            metal: 1.00, rugo: 0.30, bump: 0.0004, teinte: false, echelle: 0.5 }
};
function alea(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function toile(n = 512) { const c = document.createElement("canvas"); c.width = c.height = n; return c; }
/** taches douces raccordables : dessinées 9 fois (décalages ±n) puis floutées */
function taches(ctx, n, nb, rMin, rMax, couleurs, rnd, flou) {
  ctx.save(); if (flou) ctx.filter = `blur(${flou}px)`;
  for (let i = 0; i < nb; i++) {
    const x = rnd() * n, y = rnd() * n, r = rMin + rnd() * (rMax - rMin); ctx.fillStyle = couleurs[Math.floor(rnd() * couleurs.length)];
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { ctx.beginPath(); ctx.ellipse(x + dx, y + dy, r, r * (0.5 + rnd() * 0.8), rnd() * 3.14, 0, 6.283); ctx.fill(); }
  }
  ctx.restore();
}
function grain(ctx, n, nb, a, rnd, sombre = true) {
  for (let i = 0; i < nb; i++) { const v = Math.floor(rnd() * 255); ctx.fillStyle = sombre ? `rgba(${v},${v},${v},${a})` : `rgba(255,255,255,${a})`; ctx.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 1.5, 1 + rnd() * 1.5); }
}
const cacheTex = {};
function texturesMatiere(nom) {
  if (cacheTex[nom]) return cacheTex[nom];
  const n = 512, rnd = alea(nom.length * 7919 + 17);
  const coul = toile(n), cc = coul.getContext("2d"), rug = toile(n), rc = rug.getContext("2d");
  if (nom === "peinture" || nom === "thermo") {
    cc.fillStyle = "#f4f4f4"; cc.fillRect(0, 0, n, n);
    taches(cc, n, 900, 2, 7, ["rgba(225,225,225,.5)", "rgba(255,255,255,.6)"], rnd, 2);
    grain(cc, n, nom === "thermo" ? 2500 : 6000, 0.05, rnd);
    rc.fillStyle = "#808080"; rc.fillRect(0, 0, n, n);
    taches(rc, n, 1400, 2, nom === "thermo" ? 4 : 8, ["#6a6a6a", "#999", "#8a8a8a"], rnd, 1.5);           // peau d'orange
  } else if (nom === "galva") {
    // Fleurage : cellules de Voronoï raccordables, facettes plus ou moins brillantes
    const N = 110, pts = Array.from({ length: N }, () => [rnd() * n, rnd() * n, 172 + rnd() * 38, rnd() * 6.28]);
    const img = cc.createImageData(n, n), imr = rc.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let best = 1e9, b2 = 1e9, k = 0;
      for (let i = 0; i < N; i++) { let dx = Math.abs(x - pts[i][0]), dy = Math.abs(y - pts[i][1]); if (dx > n / 2) dx = n - dx; if (dy > n / 2) dy = n - dy; const d = dx * dx + dy * dy; if (d < best) { b2 = best; best = d; k = i; } else if (d < b2) b2 = d; }
      const p = pts[k], bord = Math.sqrt(b2) - Math.sqrt(best) < 1.2 ? -12 : 0;
      const facette = Math.cos(p[3] + (x - p[0]) * 0.02 + (y - p[1]) * 0.015) * 5;
      const v = Math.max(0, Math.min(255, p[2] + facette + bord)), o = (y * n + x) * 4;
      img.data[o] = v - 4; img.data[o + 1] = v; img.data[o + 2] = v + 5; img.data[o + 3] = 255;
      const r = 255 - v * 0.8 + (bord ? 40 : 0); imr.data[o] = imr.data[o + 1] = imr.data[o + 2] = Math.max(0, Math.min(255, r)); imr.data[o + 3] = 255;
    }
    cc.putImageData(img, 0, 0); rc.putImageData(imr, 0, 0); grain(cc, n, 2000, 0.04, rnd);
  } else if (nom === "calamine") {
    cc.fillStyle = "#43494f"; cc.fillRect(0, 0, n, n);
    taches(cc, n, 260, 10, 46, ["rgba(70,78,88,.55)", "rgba(52,56,62,.6)", "rgba(88,96,104,.45)", "rgba(60,66,80,.5)"], rnd, 9);
    grain(cc, n, 9000, 0.08, rnd);
    rc.fillStyle = "#7a7a7a"; rc.fillRect(0, 0, n, n); taches(rc, n, 260, 10, 40, ["#5e5e5e", "#9a9a9a"], rnd, 8);
  } else if (nom === "rouille") {
    cc.fillStyle = "#7a3f1d"; cc.fillRect(0, 0, n, n);
    taches(cc, n, 380, 6, 40, ["rgba(140,72,30,.6)", "rgba(96,48,22,.6)", "rgba(166,92,42,.5)", "rgba(70,36,18,.55)"], rnd, 6);
    taches(cc, n, 900, 1, 4, ["rgba(50,26,12,.7)", "rgba(190,110,50,.6)"], rnd, 0.6);
    grain(cc, n, 12000, 0.1, rnd);
    rc.fillStyle = "#e0e0e0"; rc.fillRect(0, 0, n, n); taches(rc, n, 500, 2, 14, ["#c8c8c8", "#f4f4f4", "#b0b0b0"], rnd, 2);
  } else if (nom === "inox") {
    cc.fillStyle = "#c9cdd1"; cc.fillRect(0, 0, n, n); rc.fillStyle = "#505050"; rc.fillRect(0, 0, n, n);
    for (let i = 0; i < 2600; i++) { const y = rnd() * n, l = 40 + rnd() * 300, x = rnd() * n, v = 170 + rnd() * 70, g = 50 + rnd() * 60;
      for (const dx of [-n, 0]) { cc.fillStyle = `rgba(${v},${v + 3},${v + 6},.35)`; cc.fillRect(x + dx, y, l, 1); rc.fillStyle = `rgba(${g},${g},${g},.4)`; rc.fillRect(x + dx, y, l, 1); } }
  }
  const fabrique = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return (cacheTex[nom] = { map: fabrique(coul, true), rough: fabrique(rug, false), ...MATIERES[nom] });
}
/** Coordonnées de texture par projection cubique (la géométrie IFC n'en a pas) */
function uvCubique(g, echelle) {
  const p = g.attributes.position, nrm = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / echelle; uv[i * 2 + 1] = v / echelle;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}
/** Texture importée (image / jeu PBR) : { id, map, normal, rough, metalMap, echelle, metal, rugo, teinte, dx } en dataURL */
const cachePerso = {};
const chargeur = new THREE.TextureLoader();
function texturePerso(t) {
  if (cachePerso[t.id]) return cachePerso[t.id];
  const charge = (url, srgb) => { if (!url) return null; const x = chargeur.load(url); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x; };
  return (cachePerso[t.id] = { map: charge(t.map, true), normal: charge(t.normal), rough: charge(t.rough), metal: charge(t.metalMap) });
}
export const LISTE_MATIERES = Object.fromEntries(Object.entries(MATIERES).map(([k, v]) => [k, v.lib]));

export function creerScene(conteneur, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(conteneur.clientWidth, conteneur.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  conteneur.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  // Ciel en dégradé
  const ciel = document.createElement("canvas"); ciel.width = 2; ciel.height = 256;
  const cg = ciel.getContext("2d"), grad = cg.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#9cc3e6"); grad.addColorStop(0.55, "#dfeaf4"); grad.addColorStop(1, "#f4f1ea");
  cg.fillStyle = grad; cg.fillRect(0, 0, 2, 256);
  const texCiel = new THREE.CanvasTexture(ciel); texCiel.colorSpace = THREE.SRGBColorSpace;
  scene.background = texCiel;

  const camera = new THREE.PerspectiveCamera(50, conteneur.clientWidth / conteneur.clientHeight, 0.05, 5000);
  camera.position.set(30, 20, 30);

  const hemi = new THREE.HemisphereLight(0xdfeaf4, 0x5a5146, 0.35); scene.add(hemi);
  const soleil = new THREE.DirectionalLight(0xfff1dc, 3.2);
  soleil.castShadow = true; soleil.shadow.mapSize.set(4096, 4096); soleil.shadow.bias = -0.0004; soleil.shadow.normalBias = 0.02;
  scene.add(soleil); scene.add(soleil.target);

  // Sol : dalle béton avec quadrillage léger
  const solCan = document.createElement("canvas"); solCan.width = solCan.height = 512;
  const sc = solCan.getContext("2d"); sc.fillStyle = "#aeaaa1"; sc.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) { const v = 150 + Math.random() * 50; sc.fillStyle = `rgba(${v},${v - 3},${v - 8},0.25)`; sc.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  sc.strokeStyle = "rgba(90,90,90,0.25)"; sc.lineWidth = 2; sc.strokeRect(0, 0, 512, 512);
  const texSol = new THREE.CanvasTexture(solCan); texSol.colorSpace = THREE.SRGBColorSpace; texSol.wrapS = texSol.wrapT = THREE.RepeatWrapping;
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: texSol, roughness: 0.95, metalness: 0 }));
  sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; scene.add(sol);

  const groupe = new THREE.Group(); scene.add(groupe);
  let silhouette = null, boite = new THREE.Box3(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 5, 5));

  // Navigation
  const orbite = new OrbitControls(camera, renderer.domElement);
  orbite.enableDamping = true; orbite.dampingFactor = 0.08; orbite.maxPolarAngle = Math.PI * 0.495;
  const visite = new PointerLockControls(camera, renderer.domElement);
  let mode = "orbite"; const touches = {}; let vitesse = 2.5;
  addEventListener("keydown", e => {
    touches[e.code] = true;
    // En visite, Espace / Page haut / Page bas ne doivent pas « cliquer » le bouton qui a le focus ni faire défiler la page
    if (mode === "visite" && ["Space", "PageUp", "PageDown", "ArrowUp", "ArrowDown"].includes(e.code)) { e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
  });
  addEventListener("keyup", e => { touches[e.code] = false; });
  renderer.domElement.addEventListener("click", () => { if (mode === "visite" && !visite.isLocked) visite.lock(); });
  visite.addEventListener("unlock", () => { if (opts.surSortieVisite) opts.surSortieVisite(); });

  function cadrer() {
    const c = boite.getCenter(new THREE.Vector3()), t = boite.getSize(new THREE.Vector3()), r = Math.max(t.x, t.y, t.z) || 10;
    const s = Math.max(t.x, t.z) * 3 + 40;
    sol.scale.set(s, s, 1); sol.position.set(c.x, boite.min.y - 0.002, c.z);
    texSol.repeat.set(s / 6, s / 6);
    soleil.position.set(c.x + r * 0.9, boite.max.y + r * 1.4, c.z + r * 0.6); soleil.target.position.copy(c);
    const sh = soleil.shadow.camera, e = r * 1.1;
    sh.left = -e; sh.right = e; sh.top = e; sh.bottom = -e; sh.near = 0.1; sh.far = r * 6; sh.updateProjectionMatrix();
    scene.fog = new THREE.Fog(0xe4ebf2, r * 2.5, r * 9);
    camera.near = Math.max(0.05, r / 2000); camera.far = r * 50; camera.updateProjectionMatrix();
    vitesse = Math.max(1.5, r / 25);
  }
  function vue(nom) {
    const c = boite.getCenter(new THREE.Vector3()), t = boite.getSize(new THREE.Vector3()), r = Math.max(t.x, t.y, t.z) || 10;
    if (mode === "visite") setMode("orbite");
    const pos = { iso: [r * 0.62, r * 0.42, r * 0.72], face: [0, t.y * 0.4, r * 1.4], cote: [r * 1.4, t.y * 0.4, 0], dessus: [0.001, r * 1.6, 0] }[nom] || [r, r * 0.6, r];
    camera.position.set(c.x + pos[0], c.y + pos[1], c.z + pos[2]); orbite.target.copy(c); orbite.update();
  }
  function setMode(m) {
    mode = m;
    if (m === "visite") {
      orbite.enabled = false;
      const c = boite.getCenter(new THREE.Vector3());
      camera.position.set(c.x, boite.min.y + 1.7, boite.max.z + 6); camera.lookAt(c.x, boite.min.y + 1.7, c.z);
      visite.lock();
    } else { if (visite.isLocked) visite.unlock(); orbite.enabled = true; orbite.target.copy(boite.getCenter(new THREE.Vector3())); }
  }

  /** maillages : [{ couleur:"#rrggbb", metal, rugosite, opacite, positions:Float32Array, indices:Uint32Array }] */
  function setMaillages(liste, recadrer = true) {
    groupe.children.slice().forEach(m => { m.geometry.dispose(); m.material.dispose(); groupe.remove(m); });
    liste.forEach((l, k) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(l.positions, 3));
      g.setIndex(new THREE.BufferAttribute(l.indices, 1));
      g.computeVertexNormals();
      const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(l.couleur), metalness: l.metal ?? 0.5, roughness: l.rugosite ?? 0.5,
        transparent: (l.opacite ?? 1) < 1, opacity: l.opacite ?? 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      if (l.tex && l.tex.map) {
        const t = texturePerso(l.tex);
        uvCubique(g, l.tex.echelle || 1);
        mat.map = t.map; mat.color.set(l.tex.teinte || "#ffffff");
        if (t.normal) { mat.normalMap = t.normal; if (l.tex.dx) mat.normalScale.set(1, -1); }
        if (t.rough) { mat.roughnessMap = t.rough; mat.roughness = 1; } else mat.roughness = l.tex.rugo ?? 0.6;
        if (t.metal) { mat.metalnessMap = t.metal; mat.metalness = 1; } else mat.metalness = l.tex.metal ?? 0.3;
        mat.needsUpdate = true;
      } else if (l.matiere && MATIERES[l.matiere] && MATIERES[l.matiere].lisse) {
        const m0 = MATIERES[l.matiere];
        mat.metalness = m0.metal; mat.roughness = m0.rugo; mat.clearcoat = m0.vernis; mat.clearcoatRoughness = 0.18;
        mat.needsUpdate = true;
      } else if (l.matiere && MATIERES[l.matiere]) {
        const t = texturesMatiere(l.matiere);
        uvCubique(g, t.echelle);
        mat.map = t.map; mat.roughnessMap = t.rough; mat.bumpMap = t.rough; mat.bumpScale = t.bump * 400;
        mat.metalness = t.metal; mat.roughness = 1;
        if (!t.teinte) mat.color.set(0xffffff);
        mat.roughness = t.rugo / 0.5;   // la carte de rugosité est centrée sur ~0,5
        mat.needsUpdate = true;
      }
      const m = new THREE.Mesh(g, mat); m.castShadow = (l.opacite ?? 1) >= 1; m.receiveShadow = true; m.userData.k = k; groupe.add(m);
    });
    if (recadrer) { boite = new THREE.Box3().setFromObject(groupe); if (boite.isEmpty()) boite.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 5, 5)); cadrer(); vue("iso"); placerSilhouette(); }
  }
  function placerSilhouette() {
    if (silhouette) scene.remove(silhouette);
    silhouette = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.8 });
    const gilet = new THREE.MeshStandardMaterial({ color: 0xf28c28, roughness: 0.7 });
    const casque = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; silhouette.add(o); };
    add(new THREE.CylinderGeometry(0.09, 0.09, 0.85, 12), mat, -0.1, 0.43, 0); add(new THREE.CylinderGeometry(0.09, 0.09, 0.85, 12), mat, 0.1, 0.43, 0);
    add(new THREE.CapsuleGeometry(0.2, 0.45, 6, 12), gilet, 0, 1.18, 0);
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 10), gilet, -0.29, 1.12, 0); add(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 10), gilet, 0.29, 1.12, 0);
    add(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd9a77e, roughness: 0.8 }), 0, 1.63, 0);
    add(new THREE.SphereGeometry(0.135, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), casque, 0, 1.67, 0);
    silhouette.position.set(boite.max.x + 1.2, boite.min.y, boite.max.z + 1.2);
    silhouette.visible = opts.silhouette !== false;
    scene.add(silhouette);
  }

  // Sélection à la souris : renvoie { k : n° du maillage, face : n° de triangle } ou null
  const rayon = new THREE.Raycaster();
  function choisir(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    rayon.setFromCamera(p, camera);
    const hit = rayon.intersectObjects(groupe.children, false)[0];
    return hit ? { k: hit.object.userData.k, face: hit.faceIndex } : null;
  }
  // Surbrillance des pièces sélectionnées (calque jaune translucide par-dessus)
  let surb = null;
  function setSurbrillance(parts) {
    if (surb) { scene.remove(surb); surb.geometry.dispose(); surb = null; }
    if (!parts || !parts.length) return;
    let nv = 0, ni = 0; parts.forEach(p => { nv += p.positions.length; ni += p.indices.length; });
    const pos = new Float32Array(nv), idx = new Uint32Array(ni); let ov = 0, oi = 0;
    parts.forEach(p => { pos.set(p.positions, ov); const b = ov / 3; for (let i = 0; i < p.indices.length; i++) idx[oi + i] = p.indices[i] + b; ov += p.positions.length; oi += p.indices.length; });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    surb = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffc400, transparent: true, opacity: 0.55, depthTest: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    surb.renderOrder = 2; scene.add(surb);
  }

  const horloge = new THREE.Clock();
  function boucle() {
    requestAnimationFrame(boucle);
    const dt = Math.min(horloge.getDelta(), 0.1);
    if (mode === "visite" && visite.isLocked) {
      const v = vitesse * (touches.ShiftLeft || touches.ShiftRight ? 3 : 1) * dt;
      if (touches.KeyW || touches.KeyZ || touches.ArrowUp) visite.moveForward(v);
      if (touches.KeyS || touches.ArrowDown) visite.moveForward(-v);
      if (touches.KeyA || touches.KeyQ || touches.ArrowLeft) visite.moveRight(-v);
      if (touches.KeyD || touches.ArrowRight) visite.moveRight(v);
      // Altitude : Espace / Page haut / R = monter · C / Page bas / F = descendre
      if (touches.Space || touches.PageUp || touches.KeyR) camera.position.y += v;
      if (touches.KeyC || touches.PageDown || touches.KeyF) camera.position.y = Math.max(boite.min.y + 0.3, camera.position.y - v);
      if (opts.surAltitude) opts.surAltitude(camera.position.y - boite.min.y);
    } else orbite.update();
    renderer.render(scene, camera);
  }
  boucle();
  new ResizeObserver(() => { const w = conteneur.clientWidth, h = conteneur.clientHeight; if (!w || !h) return; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }).observe(conteneur);

  /** Capture HD (PNG) : rendu à facteur × la taille d'affichage */
  function capture(facteur = 2) {
    const w = conteneur.clientWidth, h = conteneur.clientHeight, pr = renderer.getPixelRatio();
    renderer.setPixelRatio(facteur); renderer.setSize(w, h, false); renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL("image/png");
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
    return url;
  }
  return {
    THREE, scene, renderer, camera, setMaillages, vue, setMode, capture, choisir, setSurbrillance,
    get mode() { return mode; },
    setOmbres(on) { renderer.shadowMap.enabled = on; groupe.children.forEach(m => m.material.needsUpdate = true); sol.material.needsUpdate = true; },
    setSilhouette(on) { if (silhouette) silhouette.visible = on; },
    setSoleil(az, haut) { const c = boite.getCenter(new THREE.Vector3()), r = boite.getSize(new THREE.Vector3()).length() || 10, a = az * Math.PI / 180, h = haut * Math.PI / 180;
      soleil.position.set(c.x + r * Math.cos(h) * Math.cos(a), c.y + r * Math.sin(h) + 1, c.z + r * Math.cos(h) * Math.sin(a)); soleil.target.position.copy(c); },
    setExposition(v) { renderer.toneMappingExposure = v; },
    getCamera() { return { pos: camera.position.toArray(), cible: orbite.target.toArray() }; },
    setCamera(c) { if (!c || !c.pos) return; if (mode === "visite") setMode("orbite"); camera.position.fromArray(c.pos); orbite.target.fromArray(c.cible || [0, 0, 0]); orbite.update(); }
  };
}
