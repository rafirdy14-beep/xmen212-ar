// Layered AR scene for the Avengers #57 artwork, built from the four supplied PNG layers.
// Units: artwork is 1 wide and ASPECT tall, centred on the tracked print, page surface at z = 0.
// Only the smoke on "background" and "front people" moves; Vision and the title stay still.

const ASPECT = 2800 / 1821;

// Layer depths taken from Nelson's Adobe Aero project (Project 1.real, SCENE_JSON):
// all four planes are the same size (0.47 m x 0.72 m in Aero) and are only pushed forward in z:
//   background 0, title 4.41 cm, Vision 12.32 cm, front people 17.84 cm.
// Here 1 unit = the artwork width (Aero's 0.4699 m), so those become the z values below.
// As in Aero, layers are not resized for distance, and nothing is shadowed or tinted.
const AERO_WIDTH = 0.4699;
export const LAYERS = [
  { name: 'background', z: 0,                    smoke: 'background_smoke' },
  { name: 'title',      z: 0.0441319 / AERO_WIDTH },
  { name: 'vision',     z: 0.123233 / AERO_WIDTH },
  { name: 'people',     z: 0.178419 / AERO_WIDTH, smoke: 'people_smoke' },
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

  let order = 1;
  for (let i = 0; i < LAYERS.length; i++) {
    const L = LAYERS[i];
    const map = await load(L.name + '.webp');
    const s = 1;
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
