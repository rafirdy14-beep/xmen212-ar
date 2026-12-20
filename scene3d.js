// Layered 3D "pop-up" scene for the X-Men #212 artwork.
// Units: the artwork is 1 wide and ASPECT tall, centred on the anchor, page surface at z = 0.
//   - an invisible occluder with a hole the size of the art, so the background can sink INTO the page
//   - background plate pushed back to z = -DEPTH, with dark walls (a box behind the page)
//   - the X-MEN logo floating a little in front of the page
//   - Wolverine cut out and standing well in front of the page, lunging forward
//   - claw slashes and glints on the frontmost layer
import { createOverlay } from './overlay.js';

const ASPECT = 666 / 432;
const DEPTH = 0.38;          // how far the background sinks into the page
const LOGO_Z = 0.09;
const FIG_Z = 0.22;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const seg = (t, a, b) => ease((t - a) / (b - a));

export async function createScene(THREE, artImg, base = './') {
  const loader = new THREE.TextureLoader();
  const load = url => new Promise((res, rej) => loader.load(base + url, tx => { tx.colorSpace = THREE.SRGBColorSpace; res(tx); }, undefined, rej));
  const [bgTx, figTx, logoTx] = await Promise.all([load('layers/bg.jpg'), load('layers/figure.webp'), load('layers/logo.webp')]);

  const root = new THREE.Group();
  const layerMat = (map, order) => {
    const m = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false });
    return m;
  };
  const plane = (mat, order, w = 1, h = ASPECT) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.renderOrder = order; root.add(mesh); return mesh;
  };

  // 1. Occluder: a huge sheet at the page surface with an art-sized hole. Writes depth only,
  //    so anything behind the page is visible only through the "window" of the artwork.
  const shape = new THREE.Shape();
  shape.moveTo(-4, -4); shape.lineTo(4, -4); shape.lineTo(4, 4); shape.lineTo(-4, 4); shape.lineTo(-4, -4);
  const hole = new THREE.Path();
  hole.moveTo(-0.5, -ASPECT / 2); hole.lineTo(-0.5, ASPECT / 2); hole.lineTo(0.5, ASPECT / 2); hole.lineTo(0.5, -ASPECT / 2); hole.lineTo(-0.5, -ASPECT / 2);
  shape.holes.push(hole);
  const occ = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occ.renderOrder = -1; root.add(occ);

  // 2. Background plate + box walls behind the page.
  const bgMat = layerMat(bgTx);
  const bg = plane(bgMat, 1);
  const wallTx = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#0b0820'); gr.addColorStop(1, '#3b2a8a');   // dark at the back, lighter at the page edge
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  // Four walls joining the window edges to the sunken background; their vertices move as the box opens.
  const walls = [];
  const mkWall = () => {
    const m = new THREE.MeshBasicMaterial({ map: wallTx, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));  // front edge v=1, back edge v=0
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.frustumCulled = false; root.add(mesh); walls.push(mesh);
    return mesh;
  };
  const hx = 0.5, hy = ASPECT / 2;
  const corners = [[-hx, hy], [hx, hy], [hx, -hy], [-hx, -hy]];
  for (let i = 0; i < 4; i++) mkWall();
  function layoutWalls(depth) {
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 4];
      const p = walls[i].geometry.attributes.position;
      p.setXYZ(0, ax, ay, 0); p.setXYZ(1, bx, by, 0); p.setXYZ(2, bx, by, -depth); p.setXYZ(3, ax, ay, -depth);
      p.needsUpdate = true;
    }
  }

  // 3. Logo and figure cut-outs in front of the page.
  const logoMat = layerMat(logoTx);
  const logo = plane(logoMat, 3);
  const figMat = layerMat(figTx);
  const fig = plane(figMat, 4);

  // 4. Effects layer (claw slashes + glints), frontmost.
  const fx = createOverlay(artImg, { flood: false });
  const fxTx = new THREE.CanvasTexture(fx.canvas); fxTx.colorSpace = THREE.SRGBColorSpace;
  const fxMat = new THREE.MeshBasicMaterial({ map: fxTx, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const fxMesh = plane(fxMat, 5);

  function update(seconds) {
    const t = seconds;
    const fade = seg(t, 0, 0.7);                 // colour layers appear on top of the print
    const open = seg(t, 0.5, 1.9);               // then the page opens up in depth
    const depth = DEPTH * open;
    bg.position.z = -depth;
    layoutWalls(Math.max(depth, 0.0001));
    // idle motion after the intro
    const idle = t > 1.9 ? (t - 1.9) : 0;
    const breathe = Math.sin(idle * 1.6);
    // lunge toward the viewer when the claws slash (repeats every 9 s)
    const cyc = (t - 2.4) % 9;
    const lunge = t > 2.4 ? seg(cyc, 0, 0.25) * (1 - seg(cyc, 0.6, 1.6)) : 0;
    logo.position.z = LOGO_Z * open + 0.012 * Math.sin(idle * 1.1);
    fig.position.z = FIG_Z * open + 0.012 * breathe + 0.12 * lunge;
    fig.position.y = 0.006 * breathe;
    fig.scale.setScalar(1 + 0.04 * lunge);
    fxMesh.position.copy(fig.position); fxMesh.position.z += 0.02; fxMesh.scale.copy(fig.scale);
    bgMat.opacity = figMat.opacity = logoMat.opacity = fade;
    walls.forEach(w => { w.material.opacity = open; });
    // effects use their own 9 s loop, offset so the slash lands with the lunge
    fx.draw(t > 2.4 ? (cyc + 2.6) : 0);
    fxTx.needsUpdate = true;
  }

  update(0);
  return { root, update, aspect: ASPECT };
}
