// Layered AR scene for the Avengers #57 artwork, built from the four supplied PNG layers.
// Units: artwork is 1 wide and ASPECT tall, centred on the tracked print, page surface at z = 0.
// Only the smoke on "background" and "front people" moves; Vision and the title stay still.

const ASPECT = 2800 / 1821;

// Depth of each layer, in artwork widths (0.1 = 2 cm on a 20 cm wide print).
// The background sits well BEHIND the paper, seen through the print like a window into a box;
// the other layers float clearly in front, nearest last. Each layer is shrunk or grown so that,
// seen straight on from a normal phone distance (VIEW_DIST), everything still lines up with the print.
export const VIEW_DIST = 2.0;   // phone about 2 artwork-widths away (40 cm from a 20 cm print)
export const LAYERS = [
  { name: 'background', z: -0.45, smoke: 'background_smoke', extra: 1.10 },
  { name: 'vision',     z:  0.14, shadow: true },
  { name: 'people',     z:  0.26, smoke: 'people_smoke', shadow: true },
  { name: 'title',      z:  0.38, shadow: true },
];

const vert = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Billowing smoke: the colour is sampled through a slowly moving displacement field, weighted by
// the smoke mask. If a displaced sample would land on a non-smoke pixel (a figure), the original
// pixel is kept, so figures never smear.
const frag = `
uniform sampler2D map; uniform sampler2D smoke; uniform float time; uniform float amp; uniform float opaque;
varying vec2 vUv;
vec2 flow(vec2 p, float t) {
  return vec2(
    sin(p.y * 17.0 + t * 0.55 + sin(p.x * 9.0 - t * 0.35) * 1.7) + 0.5 * sin(p.x * 29.0 - t * 0.8 + p.y * 11.0),
    cos(p.x * 13.0 - t * 0.45 + cos(p.y * 7.0 + t * 0.3) * 1.5) + 0.5 * cos(p.y * 25.0 + t * 0.7 - p.x * 5.0));
}
void main() {
  vec4 orig = texture2D(map, vUv);
  float m = texture2D(smoke, vUv).r;
  vec2 d = amp * m * flow(vUv, time);
  d.y += amp * 0.6 * m * sin(time * 0.25 + vUv.x * 4.0);   // slow upward-ish drift
  vec2 uv2 = clamp(vUv + d, 0.0, 1.0);
  vec4 moved = texture2D(map, uv2);
  float m2 = texture2D(smoke, uv2).r;
  vec4 c = mix(orig, moved, m2);
  if (opaque > 0.5) c.a = 1.0;
  gl_FragColor = c;
  #include <colorspace_fragment>
}`;

export async function createScene(THREE, base = './') {
  const loader = new THREE.TextureLoader();
  const load = (file, color = true) => new Promise((res, rej) => loader.load(base + 'layers/' + file, tx => {
    if (color) tx.colorSpace = THREE.SRGBColorSpace;
    tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false;
    res(tx);
  }, undefined, rej));

  const root = new THREE.Group();
  const shaders = [];

  // Occluder: a big invisible sheet at the paper surface with an artwork-sized hole, so the sunken
  // background is only ever seen through the print, never spilling past its edges.
  const shape = new THREE.Shape();
  shape.moveTo(-4, -4); shape.lineTo(4, -4); shape.lineTo(4, 4); shape.lineTo(-4, 4); shape.lineTo(-4, -4);
  const hole = new THREE.Path();
  hole.moveTo(-0.5, -ASPECT / 2); hole.lineTo(-0.5, ASPECT / 2); hole.lineTo(0.5, ASPECT / 2); hole.lineTo(0.5, -ASPECT / 2); hole.lineTo(-0.5, -ASPECT / 2);
  shape.holes.push(hole);
  const occ = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occ.renderOrder = -1; root.add(occ);

  // Dark walls of the box behind the paper, joining the print's edges to the sunken background.
  const bgZ = LAYERS[0].z;
  const wallTx = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#050208'); gr.addColorStop(1, '#3a0d12');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const hx = 0.5, hy = ASPECT / 2, corners = [[-hx, hy], [hx, hy], [hx, -hy], [-hx, -hy]];
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 4];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([ax, ay, 0, bx, by, 0, bx, by, bgZ, ax, ay, bgZ], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const w = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: wallTx, side: THREE.DoubleSide }));
    w.renderOrder = 0; root.add(w);
  }

  let order = 1;
  for (let i = 0; i < LAYERS.length; i++) {
    const L = LAYERS[i];
    const map = await load(L.name + '.webp');
    // size compensation so the layer lines up with the print when seen head-on
    const s = ((VIEW_DIST - L.z) / VIEW_DIST) * (L.extra || 1);
    if (L.shadow) {
      // soft shadow of this layer, cast onto whatever is just behind it
      const sh = await load(L.name + '_shadow.webp');
      const shZ = L.z - 0.06;
      const ss = ((VIEW_DIST - shZ) / VIEW_DIST);
      const shMesh = new THREE.Mesh(new THREE.PlaneGeometry(ss, ASPECT * ss), new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false }));
      shMesh.position.set(0.015, -0.02, shZ);
      shMesh.renderOrder = order++; root.add(shMesh);
    }
    let mat;
    if (L.smoke) {
      const smoke = await load(L.smoke + '.png', false);
      mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: map }, smoke: { value: smoke }, time: { value: 0 }, amp: { value: 0.006 }, opaque: { value: L.name === 'background' ? 1 : 0 } },
        vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
      });
      shaders.push(mat);
    } else {
      mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
    }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s, ASPECT * s), mat);
    mesh.position.z = L.z;
    mesh.renderOrder = order++;   // back to front
    root.add(mesh);
  }

  function update(seconds) { for (const m of shaders) m.uniforms.time.value = seconds; }
  return { root, update, aspect: ASPECT };
}
