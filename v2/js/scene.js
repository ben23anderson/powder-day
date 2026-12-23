// The picture: renderer, sky, sun, the snow surface, the forest and falling snow.
import * as T from '../vendor/three.js';
import { bumpSize } from './runs.js';
import { cameraControls } from './camera.js';
import { terrain, land, lineAt, SIZE, N, CELL, HALF, COLS, ROW, EAST, FAR_CELL, heightAt, gradeAt, shape, noise, rng, clamp, lerp, smooth, grip, share } from './terrain.js';
import { outBy } from './areas.js';

const V = N + 1;
const MAP = 1200;                    // rows in the surface texture, 2 m per pixel
const wide = () => COLS * CELL / SIZE * MAP;     // and pixels across

export const view = {};              // renderer, scene, camera, controls, sun, and shared shader values
const shared = { uNight: { value: 0 }, uFresh: { value: 0.4 }, uTime: { value: 0 }, uHeat: { value: null }, uHeatOn: { value: 0 }, uMap: { value: null }, uSpan: { value: new T.Vector2() }, uGrid: { value: new T.Vector2() } };
export function heatOn(tex, on) { shared.uHeat.value = tex; shared.uHeatOn.value = on ? 1 : 0; }

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;

export function setupScene(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xbfd2e4, 0.00016);
  const camera = new T.PerspectiveCamera(42, 1, 4, 16000);
  const controls = cameraControls(camera, canvas);
  const sun = new T.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(Math.min(innerWidth, innerHeight) < 600 ? 1536 : 3072);
  sun.shadow.normalBias = 2.2;
  const sky = new T.HemisphereLight(0xbcd6f5, 0x8f9db0, 1);
  scene.add(sun, sun.target, sky);
  Object.assign(view, { renderer, scene, camera, controls, sun, sky, shadowAge: 99 });
  addSkyDome();
  addSnowfall();
  resize();
  addEventListener('resize', resize);
}

export function resize() {
  const { renderer, camera } = view, el = renderer.domElement.parentElement;
  renderer.setSize(el.clientWidth, el.clientHeight, false);
  camera.aspect = el.clientWidth / el.clientHeight;
  camera.fov = camera.aspect < 0.8 ? 58 : 42;
  camera.updateProjectionMatrix();
}

// ------------------------------------------------------------ sky and light
/** @private */
function addSkyDome() {
  const u = { uTop: { value: new T.Color() }, uLow: { value: new T.Color() }, uSun: { value: new T.Vector3() }, uGlow: { value: new T.Color() }, uCloud: { value: 0 }, uNight: shared.uNight, uTime: shared.uTime };
  const dome = new T.Mesh(new T.SphereGeometry(12000, 32, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vD;uniform vec3 uTop,uLow,uSun,uGlow;uniform float uCloud,uNight,uTime;${NOISE}
    void main(){vec3 d=normalize(vD);float up=max(d.y,0.);
      vec3 c=mix(uLow,uTop,pow(smoothstep(0.,.55,up),.7));
      float s=max(dot(d,uSun),0.);c+=uGlow*(pow(s,8.)*.22+pow(s,160.)*.6+smoothstep(.9993,.9997,s)*3.*(1.-uCloud));
      vec2 q=d.xz/(up+.12);float f=fbm(q*1.3+uTime*.004)+.18*fbm(q*5.);
      float k=smoothstep(.72-uCloud*.5,1.05-uCloud*.4,f)*smoothstep(.02,.2,up);
      c=mix(c,mix(uLow*1.12,vec3(dot(uLow,vec3(.4))),uCloud*.35),k*.8);
      float st=step(.9975,h21(floor(d.xz/(up+.4)*260.)));c+=st*uNight*(1.-uCloud)*smoothstep(.1,.4,up)*.7;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  dome.frustumCulled = false;
  view.scene.add(dome);
  view.dome = dome;
}

// Light through the day: hour, sun height, sky top, horizon, sun colour, sun strength, sky strength.
const LIGHT = [
  [5, -0.3, '#0b1630', '#1b2a47', '#9db8ff', 0.95, 0.7],
  [7, 0.05, '#4d76ad', '#f0b595', '#ffb27a', 1.4, 0.8],
  [9, 0.34, '#3f7cc4', '#c6dcf0', '#fff0d8', 3.1, 1.05],
  [12.5, 0.62, '#2f74c4', '#c9e0f4', '#fffaf0', 3.5, 1.15],
  [15, 0.36, '#3f7cc0', '#d9deea', '#ffe6bf', 3.1, 1.0],
  [16.6, 0.13, '#46639c', '#f3b48c', '#ff9f5e', 2.3, 0.8],
  [17.6, 0.03, '#23345f', '#c5788a', '#ff8566', 0.8, 0.6],
  [19, -0.3, '#0b1630', '#1b2a47', '#9db8ff', 0.95, 0.7]
];

/** @private */
function lightAt(hour) {
  const h = clamp(hour, 5, 19);
  const i = Math.min(LIGHT.length - 2, LIGHT.findIndex((l, n) => n === LIGHT.length - 1 || LIGHT[n + 1][0] >= h));
  const a = LIGHT[i], b = LIGHT[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
  const mix = (n) => new T.Color(a[n]).lerp(new T.Color(b[n]), t);
  return { high: lerp(a[1], b[1], t), top: mix(2), low: mix(3), sun: mix(4), power: lerp(a[5], b[5], t), fill: lerp(a[6], b[6], t) };
}

export function updateSky(hour, cloud, snowing, seconds, dt) {
  const { sun, sky, scene, dome, camera, controls, renderer } = view, L = lightAt(hour);
  const night = 1 - smooth(-0.05, 0.16, L.high);
  const grey = new T.Color().setScalar(L.low.r * 0.3 + L.low.g * 0.5 + L.low.b * 0.2);
  L.top.lerp(grey, cloud * 0.75); L.low.lerp(grey, cloud * 0.55);
  // The winter sun tracks east to west behind the viewer; after dark it stands in for the moon.
  const swing = clamp((hour - 12.5) / 5, -1, 1), high = night > 0.95 ? 0.7 : Math.max(L.high, 0.06);
  const dir = new T.Vector3(-swing * 0.95 + 0.12, high, 0.42 + 0.25 * (1 - Math.abs(swing))).normalize();
  sun.color.copy(L.sun); sun.intensity = L.power * 1.25 * (1 - cloud * 0.72);
  sky.color.copy(L.top).lerp(new T.Color(1, 1, 1), 0.22); sky.groundColor.copy(L.low).multiplyScalar(0.55);
  view.treeMat.emissiveIntensity = 0.22 * (1 - night);
  sky.intensity = L.fill * (0.72 + cloud * 0.75);
  scene.fog.color.copy(L.low);
  scene.fog.density = snowing ? 0.00052 : 0.00011 + cloud * 0.0001;
  shared.uNight.value = night; shared.uTime.value = seconds;
  const u = dome.material.uniforms;
  u.uTop.value.copy(L.top); u.uLow.value.copy(L.low); u.uGlow.value.copy(L.sun).multiplyScalar(1 - night); u.uCloud.value = cloud;
  u.uSun.value.copy(dir);
  dome.position.copy(camera.position);
  view.snow.visible = snowing;
  view.snow.material.uniforms.uEye.value.copy(camera.position);
  // Shadows are redrawn a few times a second and cover only what the camera is looking at.
  view.shadowAge += dt;
  if (view.shadowAge > (view.idle ? 90 : 0.3)) {
    view.shadowAge = 0;
    detailForest();
    const reach = clamp(camera.position.distanceTo(controls.target) * 0.95, 160, 1500), cam = sun.shadow.camera;
    sun.target.position.copy(controls.target);
    sun.position.copy(controls.target).addScaledVector(dir, 3500);
    cam.left = cam.bottom = -reach; cam.right = cam.top = reach; cam.near = 500; cam.far = 6500;
    cam.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }
  return night;
}

/** @private Flakes live in a box that moves with the camera, so a few thousand fill the view. */
function addSnowfall() {
  const n = 5000, p = new Float32Array(n * 3), rnd = rng(5);
  for (let i = 0; i < p.length; i++) p[i] = rnd() * 300;
  const g = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(p, 3));
  view.snow = new T.Points(g, new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uEye: { value: new T.Vector3() }, uTime: shared.uTime },
    vertexShader: `uniform vec3 uEye;uniform float uTime;varying float vA;void main(){
      vec3 q=mod(position+vec3(uTime*6.+sin(uTime+position.y)*2.,-uTime*22.,uTime*3.)-uEye,300.)-150.;
      vec4 m=viewMatrix*vec4(q+uEye,1.);vA=smoothstep(150.,60.,-m.z);gl_PointSize=clamp(260./-m.z,1.5,7.);gl_Position=projectionMatrix*m;}`,
    fragmentShader: 'varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,1.,1.,smoothstep(.5,.1,d)*vA*.85);}'
  }));
  view.snow.frustumCulled = false;
  view.scene.add(view.snow);
}

// ------------------------------------------------------------ ground
/** @private One snow shader for both the playable ground and the far ranges. */
function snowMaterial(surface) {
  const m = new T.MeshStandardMaterial({ roughness: 0.82, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = (surface ? '#define NEAR\n' : '') + s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aux;varying vec2 vAux;varying vec3 vW,vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAux=aux;vW=position;vUp=normal;');
    s.fragmentShader = (surface ? '#define NEAR\n' : '') + s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vAux;varying vec3 vW,vUp;uniform float uNight,uFresh,uHeatOn;uniform sampler2D uMap,uHeat;uniform vec2 uSpan,uGrid;${NOISE}
        float gRock,gRun,gSide,gPlaza,gTar;`)
      .replace('#include <color_fragment>', `
        vec3 up=normalize(vUp);float far=length(vViewPosition);
        gRun=0.;gSide=0.;gPlaza=0.;gTar=0.;
        #ifdef NEAR
          vec4 sf=texture2D(uMap,(vW.xz+${HALF.toFixed(1)})/uSpan);gRun=sf.r;gSide=sf.g;gPlaza=sf.b;gTar=sf.a;
        #endif
        float n1=fbm(vW.xz*.018),n2=fbm(vW.xz*.11),steep=1.-up.y;
        float run=smoothstep(.2,.55,gRun+(n2-.5)*.25);
        gRock=smoothstep(.235,.34,steep+(n1-.5)*.2+(n2-.5)*.13-uFresh*.035)*(1.-run);
        vec3 snow=mix(vec3(.66,.74,.85),vec3(.82,.87,.94),n1*1.1);
        snow*=1.-clamp(vAux.x,0.,1.)*.38;snow+=clamp(-vAux.x,0.,1.)*.10;
        float strata=sin(vW.y*.42+n1*9.+vW.x*.02)*.5+.5;
        vec3 rock=mix(vec3(.17,.165,.17),vec3(.33,.30,.275),strata*.55+n2*.5);
        rock=mix(rock,snow,smoothstep(.45,.62,fbm(vec2(vW.x*.035+vW.z*.02,vW.y*.05)+n1*2.))*.8);
        diffuseColor.rgb=mix(snow,rock,gRock);
        float floor_=vAux.y*(1.-run)*(1.-gRock);
        #ifdef NEAR
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.42,.47),floor_*.6);
        #else
          float tr=vAux.y*smoothstep(.35,.6,fbm(vW.xz*.03))*(1.-gRock);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.13,.13)*(.8+n2*.5),tr*.92);
        #endif
        float cat=smoothstep(.88,.98,gRun)*step(gRun,1.1),worn=1.-smoothstep(.8,.87,gRun)*step(gRun,1.1),bump=clamp(gRun-1.2,0.,1.3);
        float pass_=sin(gSide*1.047)*.5+.5;
        vec3 piste=vec3(.97,.98,.99)*(.93+.07*mix(.5,smoothstep(.35,.65,pass_),cat));
        piste*=1.-cat*.10*smoothstep(260.,40.,far)*(sin(gSide*7.)*.5+.5);
        piste*=1.-worn*.13*smoothstep(.45,.75,fbm(vW.xz*.16));
        piste*=1.-bump*.24*smoothstep(700.,200.,far)*(.5-.5*sin(vW.x*.9)*sin(vW.z*.9));
        diffuseColor.rgb=mix(diffuseColor.rgb,piste,run);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.61,.62)*(.8+.4*n2),smoothstep(.15,.6,gPlaza+(n2-.5)*.3)*.8);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.47,.40,.35)*(.85+.3*n2),smoothstep(1.05,1.45,gPlaza)*.9);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.21,.23)*(.8+.5*n2),smoothstep(.4,.6,gTar)*(1.-.3*smoothstep(.55,.7,n2)));
        #ifdef NEAR
          vec4 heat=texture2D(uHeat,((vW.xz+${HALF.toFixed(1)})/${CELL.toFixed(1)}+.5)/uGrid);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*.85,uHeatOn*.7);
          diffuseColor.rgb=mix(diffuseColor.rgb,heat.rgb,heat.a*uHeatOn);
        #endif`)
      .replace('#include <normal_fragment_maps>', `
        { float amp=(1.-run)*(.55+gRock*2.6)*smoothstep(1500.,120.,length(vViewPosition));vec2 e=vec2(1.3,0.);
          float a=fbm(vW.xz*.13),dx=fbm((vW.xz+e.xy)*.13)-a,dz=fbm((vW.xz+e.yx)*.13)-a;
          normal=normalize(normal-(viewMatrix*vec4(dx,0.,dz,0.)).xyz*amp*3.);
          float hump=clamp(gRun-1.2,0.,1.3)*smoothstep(900.,200.,length(vViewPosition));
          normal=normalize(normal-(viewMatrix*vec4(cos(vW.x*.9)*sin(vW.z*.9),0.,sin(vW.x*.9)*cos(vW.z*.9),0.)).xyz*hump*.6);
          float fine=smoothstep(260.,20.,length(vViewPosition));float q=vn(vW.xz*1.7);
          normal=normalize(normal-(viewMatrix*vec4(vn((vW.xz+vec2(.3,0.))*1.7)-q,0.,vn((vW.xz+vec2(0.,.3))*1.7)-q,0.)).xyz*fine*.55*(1.-gTar)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.86,.66,run*step(.95,gRun)*step(gRun,1.1)),.97,gRock);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.62,.28)*uNight*min(gPlaza*gPlaza,1.4)*(.05+.07*n2);');
  };
  m.customProgramCacheKey = () => (surface ? 'near' : 'far');
  return m;
}

export function buildGround() {
  view.ground = new T.Mesh(new T.BufferGeometry(), snowMaterial(true));
  view.ground.receiveShadow = view.ground.castShadow = true;
  view.ground.frustumCulled = false;
  view.far = new T.Mesh(new T.BufferGeometry(), snowMaterial(false));
  view.scene.add(view.ground, view.far);
}
/** @private The playable ground's mesh and surface texture, made again only when the map changes width. */
function sizeGround() {
  if (view.across === COLS) return;
  view.across = COLS;
  const g = new T.BufferGeometry(), index = new Uint32Array(COLS * N * 6), W = wide();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(ROW * V * 3), 3));
  g.setAttribute('normal', new T.BufferAttribute(new Float32Array(ROW * V * 3), 3));
  g.setAttribute('aux', new T.BufferAttribute(new Float32Array(ROW * V * 2), 2));
  for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < COLS; i++) {
    const a = j * ROW + i;
    index.set([a, a + ROW, a + 1, a + 1, a + ROW, a + ROW + 1], q); q += 6;
  }
  g.setIndex(new T.BufferAttribute(index, 1));
  const data = new Uint16Array(W * MAP * 4), tex = new T.DataTexture(data, W, MAP, T.RGBAFormat, T.HalfFloatType);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  view.ground.geometry.dispose(); view.surface?.tex.dispose(); view.heat?.tex.dispose();
  view.ground.geometry = g; view.surface = { data, tex }; view.dist = view.joins = view.heat = null;
  shared.uMap.value = tex; shared.uSpan.value.set(COLS * CELL, SIZE); shared.uGrid.value.set(ROW, V);
}

// The far ranges, with a square hole where the playable ground sits. A new mountain needs a new backdrop and forest.
export function buildRanges() {
  sizeGround();
  woods = null; view.could = null;
  const K = 140, W = K + 1, p = [], aux = [], idx = [];
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i - K / 2) * FAR_CELL, z = (j - K / 2) * FAR_CELL, y = shape(x, z);
    p.push(x, y, z);
    aux.push(0, forestAt(x, z, y, 0.3));
    if (i < K && j < K && !(x >= -HALF && x < EAST && z >= -HALF && z < HALF)) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  }
  const f = new T.BufferGeometry();
  f.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  f.setAttribute('aux', new T.Float32BufferAttribute(aux, 2));
  f.setIndex(idx); f.computeVertexNormals();
  view.far.geometry.dispose(); view.far.geometry = f;
}

// How wooded a spot is, 0 to 1: thick on lower slopes, thinning to nothing at the tree line.
const thick = (x, z) => smooth(0.3 - land.wood, 0.52 - land.wood, noise(x / 170 + 3, z / 170 - 8) * 0.65 + noise(x / 60, z / 60) * 0.35);
const treeLine = (x, z) => lineAt(x) + (noise(x / 240, z / 240) - 0.5) * 130;
export function forestAt(x, z, y, grade, wood = thick(x, z), line = treeLine(x, z)) {
  return clamp(wood * smooth(line, line - 90, y) * smooth(1.15, 0.75, grade) * (0.35 + 0.65 * smooth(4, 45, y)), 0, 1);
}

let woods;   // the two noise maps behind the forest, worked out once because they never change
export function refreshGround() {
  woods ||= Array.from({ length: ROW * V }, (_, k) => { const x = (k % ROW) * CELL - HALF, z = ((k / ROW) | 0) * CELL - HALF; return [thick(x, z), treeLine(x, z)]; });
  const { h, ao } = terrain, g = view.ground.geometry;
  const p = g.attributes.position.array, n = g.attributes.normal.array, a = g.attributes.aux.array;
  for (let j = 0; j < V; j++) for (let i = 0; i < ROW; i++) {
    const k = j * ROW + i, x = i * CELL - HALF, z = j * CELL - HALF;
    const l = h[k - (i > 0 ? 1 : 0)], r = h[k + (i < COLS ? 1 : 0)], t = h[k - (j > 0 ? ROW : 0)], b = h[k + (j < N ? ROW : 0)];
    const nx = l - r, nz = t - b, ny = 2 * CELL, len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    p[k * 3] = x; p[k * 3 + 1] = h[k]; p[k * 3 + 2] = z;
    n[k * 3] = nx / len; n[k * 3 + 1] = ny / len; n[k * 3 + 2] = nz / len;
    a[k * 2] = ao[k]; a[k * 2 + 1] = forestAt(x, z, h[k], Math.sqrt(nx * nx + nz * nz) / ny, woods[k][0], woods[k][1]);
  }
  for (const key of ['position', 'normal', 'aux']) g.attributes[key].needsUpdate = true;
  g.computeBoundingSphere();
}

// Paint what lies on the ground. Channels: run (1 groomed, 0.8 not, 1.2 to 2.5 for moguls by size), metres across the run, village paving, asphalt.
const UNSEEN = 1e9;
export function paintSurface(trails, plazas, roads, paths, areas = []) {
  const { data, tex } = view.surface, px = SIZE / MAP, W = wide(), half = T.DataUtils.toHalfFloat;
  data.fill(0);
  const dist = view.dist ||= new Float32Array(W * MAP);
  const strip = (line, reach, fn) => {
    let west = 1e9, north = 1e9, east = -1e9, south = -1e9;
    for (const [x, z] of line) { west = Math.min(west, x); east = Math.max(east, x); north = Math.min(north, z); south = Math.max(south, z); }
    const cell = (v, most) => clamp(((v + HALF) / px) | 0, 0, most - 1), a = cell(west - reach, W), b = cell(east + reach, W) + 1;
    for (let j = cell(north - reach, MAP); j <= cell(south + reach, MAP); j++) dist.fill(UNSEEN, j * W + a, j * W + b);
    for (let s = 0; s < line.length - 1; s++) {
      const [ax, az] = line[s], [bx, bz] = line[s + 1], dx = bx - ax, dz = bz - az, ll = dx * dx + dz * dz || 1, l = Math.sqrt(ll);
      const i0 = Math.max(0, ((Math.min(ax, bx) - reach + HALF) / px) | 0), i1 = Math.min(W - 1, ((Math.max(ax, bx) + reach + HALF) / px) | 0);
      const j0 = Math.max(0, ((Math.min(az, bz) - reach + HALF) / px) | 0), j1 = Math.min(MAP - 1, ((Math.max(az, bz) + reach + HALF) / px) | 0);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * px - HALF, z = (j + 0.5) * px - HALF, t = clamp(((x - ax) * dx + (z - az) * dz) / ll, 0, 1);
        const ox = x - ax - dx * t, oz = z - az - dz * t, d = Math.sqrt(ox * ox + oz * oz), k = j * W + i;
        if (d > reach || d >= dist[k]) continue;
        const first = dist[k] === UNSEEN;
        dist[k] = d;
        fn(k * 4, d, ((x - ax) * dz - (z - az) * dx) / l, s + t, first);
      }
    }
  };
  // For each spot: the firmest grip on it, the kind of snow, how much is run, and how close it is to a join.
  const [held, kind, cover, fade, sides, along] = view.joins ||= Array.from({ length: 6 }, () => new Float32Array(W * MAP));
  for (const a of [held, kind, cover, fade]) a.fill(0);
  // Snow areas are packed smooth. They hold the ground lightly, so runs blend into them.
  for (const { box, line } of areas) for (let j = Math.max(0, ((box[1] - 5 + HALF) / px) | 0); j < Math.min(MAP, (box[3] + 5 + HALF) / px); j++) for (let i = Math.max(0, ((box[0] - 5 + HALF) / px) | 0); i < Math.min(W, (box[2] + 5 + HALF) / px); i++) {
    const on = 1 - smooth(0, 4, outBy(line, (i + 0.5) * px - HALF, (j + 0.5) * px - HALF)), c = j * W + i;
    if (on > cover[c]) { kind[c] = 0.88; cover[c] = on; held[c] = 0.15; data[c * 4] = half(0.88 * on); }
  }
  for (const t of trails) {
    const top = t.style === 'mogul' ? 1.2 + bumpSize(t) : t.smooth ? 1 : 0.8, reach = t.width / 2 + 3, spots = [];
    strip(t.line, reach, (k, d, side, s, first) => { if (first) spots.push(k / 4); sides[k / 4] = side; along[k / 4] = s; });
    // Where runs meet, the snow changes from one to the other gradually, and the cat tracks fade out along the join.
    for (const c of spots) {
      const mine = grip(dist[c], reach, along[c], t.line), part = share(mine, held[c]);
      kind[c] = lerp(kind[c], top, part); cover[c] = Math.max(cover[c], 1 - smooth(reach - 4, reach, dist[c]));
      if (part > 0.5) data[c * 4 + 1] = half(sides[c]);
      held[c] = Math.max(held[c], mine);
      fade[c] = Math.max(4 * part * (1 - part), fade[c] * (1 - part));
      data[c * 4] = half((kind[c] - (kind[c] > 0.9 && kind[c] < 1.1 ? 0.12 * fade[c] : 0)) * cover[c]);
    }
  }
  for (const r of roads) strip(r.line, r.width / 2 + 2, (k, d) => { data[k + 3] = Math.max(data[k + 3], half(1 - smooth(r.width / 2 - 1, r.width / 2 + 2, d))); });
  // Paths share the paving channel, at up to 2, so they still show where they cross the plaza.
  const lane = (p) => strip(p.line, p.width / 2 + 2, (k, d) => { data[k + 2] = Math.max(data[k + 2], half(2 * (1 - smooth(p.width / 2 - 1, p.width / 2 + 2, d)))); });
  for (const p of plazas) for (let j = 0; j < MAP; j++) {
    const z = (j + 0.5) * px - HALF;
    if (Math.abs(z - p.z) > p.r * 1.25) continue;
    for (let i = Math.max(0, ((p.x - p.r * 1.25 + HALF) / px) | 0); i < Math.min(W, (p.x + p.r * 1.25 + HALF) / px); i++) {
      const x = (i + 0.5) * px - HALF, ox = x - p.x, oz = z - p.z, cos = Math.cos(p.rot || 0), sin = Math.sin(p.rot || 0);
      const d = p.square ? Math.max(Math.abs(ox * cos - oz * sin), Math.abs(ox * sin + oz * cos) * 1.5) : Math.hypot(ox, oz);
      const q = (j * W + i) * 4 + (p.square ? 3 : 2);
      if (d < p.r) data[q] = Math.max(data[q], half(1 - smooth(p.r * (p.square ? 0.95 : 0.55), p.r, d)));   // positive half floats sort like integers
    }
  }
  paths.forEach(lane);
  tex.needsUpdate = true;
}

/** @private True where a run, building pad or road covers the ground. */
function cleared(x, z) {
  const W = wide(), i = clamp(((x + HALF) / SIZE * MAP) | 0, 0, W - 1), j = clamp(((z + HALF) / SIZE * MAP) | 0, 0, MAP - 1), d = view.surface.data, k = (j * W + i) * 4;
  return d[k] > 11000 || d[k + 2] || d[k + 3];
}

// ------------------------------------------------------------ forest
/** @private A spruce: stacked cones with snow-white tips, so the snow costs no extra triangles. */
function treeGeometry(cones, sides, rows, tip) {
  const parts = cones.map(([r, h, y]) => {
    const g = new T.ConeGeometry(r, h, sides, rows, true).toNonIndexed(), p = g.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + h / 2) / h, k = t > 0.75 ? tip : t > 0.3 ? 0.12 : 0;
      c.push(lerp(0.034, 0.72, k), lerp(0.098, 0.8, k), lerp(0.076, 0.86, k));
    }
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    return g.translate(0, y + h / 2, 0);
  });
  return T.mergeGeometries(parts);
}

const TILES = 8, PATCH = SIZE / TILES;   // the forest is split into 8 x 8 patches, so off-screen ones are skipped and an edit replants only its own
// The second peak's patches, and its squares of the tree brush's grid, come after all the first mountain's, so old ones keep their numbers.
const FIRST = TILES * TILES, HALF_ROW = TILES / 2;
export const TREE_CELL = 12, TREES = 60000;
export function treeSpot(x, z) {
  const i = Math.floor((x + HALF) / TREE_CELL), j = Math.floor((z + HALF) / TREE_CELL);
  return i < 0 || j < 0 || j >= 200 || i >= (EAST + HALF) / TREE_CELL ? -1 : i < 200 ? j * 200 + i : 40000 + j * 100 + i - 200;
}
// `trees` is the player's brushwork on a 12 m grid. `box` limits the work to the patches it touches: [x0, z0, x1, z1].
export function plantForest(trees, box) {
  const gap = innerWidth < 700 ? 12 : 9, o = new T.Object3D(), c = new T.Color();
  view.treeNear ||= treeGeometry([[2.9, 5.2, 1.4], [2.3, 4.6, 4.2], [1.6, 4.2, 7]], 7, 2, 0.62);
  view.treeFar ||= treeGeometry([[2.8, 7, 1.4], [1.9, 6, 5.2]], 5, 1, 0.3);
  view.treeMat ||= new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, emissive: '#1a3a4a', emissiveIntensity: 0.12 });
  if (!view.forest) { view.forest = new T.Group(); view.patches = []; view.scene.add(view.forest); }
  const count = EAST > HALF ? FIRST * 1.5 : FIRST;
  for (let n = count; n < view.patches.length; n++) if (view.patches[n]) { view.forest.remove(view.patches[n]); view.patches[n].dispose(); view.patches[n] = null; }
  for (let n = 0; n < count; n++) {
    const m = n - FIRST, old = m < 0, x0 = old ? (n % TILES) * PATCH - HALF : HALF + (m % HALF_ROW) * PATCH, z0 = (old ? n / TILES | 0 : m / HALF_ROW | 0) * PATCH - HALF, most = (old ? HALF : EAST) - 8, rnd = rng(77 + n * 131), spots = [];
    if (box && (box[0] > x0 + PATCH || box[2] < x0 || box[1] > z0 + PATCH || box[3] < z0)) continue;
    if (view.patches[n]) { view.forest.remove(view.patches[n]); view.patches[n].dispose(); view.patches[n] = null; }
    // Where trees could stand never changes, so it is worked out once: x, z, size, a die roll and how wooded it is.
    const could = (view.could ||= [])[n] ||= [];
    if (!could.length) for (let z = z0; z < z0 + PATCH; z += gap) for (let x = x0; x < x0 + PATCH; x += gap) {
      const px = clamp(x + (rnd() - 0.5) * gap * 1.3, 8 - HALF, most), pz = clamp(z + (rnd() - 0.5) * gap * 1.3, 8 - HALF, HALF - 8), size = 0.75 + rnd() * 0.75, roll = rnd();
      could.push([px, pz, size, roll, forestAt(px, pz, heightAt(px, pz, terrain.raw), gradeAt(px, pz, terrain.raw)) * 0.95]);
    }
    for (const [px, pz, size, roll, wooded] of could) {
      const own = trees[treeSpot(px, pz)];
      if (own === 1 || roll > (own === 2 ? 0.75 : wooded)) continue;
      if (!cleared(px, pz) && !view.keepClear(px, pz)) spots.push([px, pz, size, roll]);
    }
    // Glades keep their own trees, unless the player's brush cleared them.
    for (const q of view.glades || []) if (q[0] >= x0 && q[0] < x0 + PATCH && q[1] >= z0 && q[1] < z0 + PATCH && trees[treeSpot(q[0], q[1])] !== 1) spots.push(q);
    if (!spots.length) continue;
    const mesh = view.patches[n] = new T.InstancedMesh(view.treeFar, view.treeMat, spots.length);
    spots.forEach(([x, z, s, roll], i) => {
      o.position.set(x, heightAt(x, z) - 1.5, z); o.rotation.y = roll * 40; o.scale.set(s, s * (0.95 + roll * 0.4), s); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.setScalar(0.8 + ((roll * 97) % 1) * 0.4));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.userData.at = mesh.boundingSphere.center.clone();
    view.forest.add(mesh);
  }
}

/** @private Close patches get the detailed tree, distant ones a simpler one. */
function detailForest() {
  for (const m of view.forest.children) m.geometry = m.userData.at.distanceTo(view.camera.position) < 620 ? view.treeNear : view.treeFar;
}

// Where a screen point meets the ground: walk along the ray until it dips under the snow.
export function pickGround(cx, cy) {
  const { camera, renderer } = view, r = renderer.domElement.getBoundingClientRect(), ray = new T.Raycaster();
  ray.setFromCamera(new T.Vector2((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2), camera);
  const { origin: o, direction: d } = ray.ray;
  let was = 0;
  for (let t = 5; t < 6000; t += 4 + t * 0.004) {
    const x = o.x + d.x * t, z = o.z + d.z * t;
    if (x > 30 - HALF && x < EAST - 30 && Math.abs(z) < HALF - 30 && o.y + d.y * t < heightAt(x, z)) {
      let lo = was, hi = t;
      for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (o.y + d.y * m < heightAt(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; }
      return { x: o.x + d.x * hi, z: o.z + d.z * hi };
    }
    was = t;
  }
  return null;
}

// A small picture of what is on screen, for the list of saved resorts.
export function snapshot() {
  const { renderer, scene, camera } = view, el = renderer.domElement, c = document.createElement('canvas'), w = 320, h = 180, k = Math.max(w / el.width, h / el.height);
  c.width = w; c.height = h;
  renderer.render(scene, camera);
  c.getContext('2d').drawImage(el, (w - el.width * k) / 2, (h - el.height * k) / 2, el.width * k, el.height * k);
  return c.toDataURL('image/jpeg', 0.7);
}
