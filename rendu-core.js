// =====================================================================
//  Cœur de rendu BCMN — scène réaliste + navigation (orbite / visite)
//  Utilisé par le studio de rendu (rendu.html) ET par les pages HTML exportées.
//  Dépendances : three, OrbitControls, PointerLockControls, RoomEnvironment
// =====================================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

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
  addEventListener("keydown", e => { touches[e.code] = true; });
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
    liste.forEach(l => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(l.positions, 3));
      g.setIndex(new THREE.BufferAttribute(l.indices, 1));
      g.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(l.couleur), metalness: l.metal ?? 0.5, roughness: l.rugosite ?? 0.5,
        transparent: (l.opacite ?? 1) < 1, opacity: l.opacite ?? 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      const m = new THREE.Mesh(g, mat); m.castShadow = (l.opacite ?? 1) >= 1; m.receiveShadow = true; groupe.add(m);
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
      if (touches.Space) camera.position.y += v; if (touches.KeyC) camera.position.y = Math.max(boite.min.y + 0.3, camera.position.y - v);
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
    THREE, scene, renderer, camera, setMaillages, vue, setMode, capture,
    get mode() { return mode; },
    setOmbres(on) { renderer.shadowMap.enabled = on; groupe.children.forEach(m => m.material.needsUpdate = true); sol.material.needsUpdate = true; },
    setSilhouette(on) { if (silhouette) silhouette.visible = on; },
    setSoleil(az, haut) { const c = boite.getCenter(new THREE.Vector3()), r = boite.getSize(new THREE.Vector3()).length() || 10, a = az * Math.PI / 180, h = haut * Math.PI / 180;
      soleil.position.set(c.x + r * Math.cos(h) * Math.cos(a), c.y + r * Math.sin(h) + 1, c.z + r * Math.cos(h) * Math.sin(a)); soleil.target.position.copy(c); },
    setExposition(v) { renderer.toneMappingExposure = v; }
  };
}
