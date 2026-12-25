// 3D表示。軽さのため、動かない物は1つの形にまとめ、影は丸い板、材質は最も軽いものを使う。
import * as T from '../vendor/three.slim.js';
import { CFG } from './config.js';
import { ballRadius } from './sim.js';

const lerp = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new T.Vector3(x, y, z);

// 色つきの部品をまとめて1つの形にする。部品 = [形, 色, 位置, 回転, 拡大]
function merge(parts) {
  const pos = [], nor = [], col = [], m = new T.Matrix4(), q = new T.Quaternion(), c = new T.Color();
  for (const [geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m.compose(V(...p), q.setFromEuler(new T.Euler(...r)), V(...s)));
    c.set(color);
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(col), 3));
  return g;
}
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const ball = (r, a = 14, b = 10) => new T.SphereGeometry(r, a, b);
const cyl = (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n);
const SNOW = '#f3f8ff', SHADE = '#c9dcf2';
const TEAM = { blue: ['#1f6fe0', '#123f8c', '#ffd23e'], red: ['#e2382f', '#8f1d1d', '#ffffff'] };

function scenery() {
  const p = [];
  // 校舎
  p.push([box(26, 7.5, 3), '#f0dfc0', [-3, 3.7, -27]], [box(26.8, 0.7, 3.8), SNOW, [-3, 7.7, -27]]);
  p.push([box(4.2, 10, 3.6), '#e6cfa6', [-3, 5, -26.6]], [box(4.8, 0.8, 4.2), SNOW, [-3, 10.3, -26.6]]);
  p.push([cyl(1, 1, 0.2, 24), '#ffffff', [-3, 8.3, -24.75], [Math.PI / 2, 0, 0]], [box(0.12, 0.75, 0.05), '#33445c', [-3, 8.6, -24.6]], [box(0.55, 0.12, 0.05), '#33445c', [-2.75, 8.3, -24.6]]);
  p.push([box(2.2, 2.6, 0.2), '#5a7fa3', [-3, 1.3, -24.75]]);
  for (let y = 0; y < 2; y++) for (let i = 0; i < 8; i++) {
    const x = -14.4 + i * 2.5 + (i > 3 ? 5 : 0);
    p.push([box(1.7, 1.6, 0.1), '#5f8fbd', [x, 2.1 + y * 3.2, -25.46]], [box(1.9, 0.16, 0.3), SNOW, [x, 1.24 + y * 3.2, -25.4]]);
  }
  // 雪山と木
  for (const [x, z, s] of [[-9, -17, 1.5], [9, -19, 2], [13, -12, 1.5], [-13, -9, 1.7]]) p.push([ball(1, 10, 6), '#e4effc', [x, 0, z], [0, x, 0], [2.4 * s, 0.7 * s, 1.5 * s]]);
  for (const [x, z, s] of [[-7.5, -15, 1.1], [7.2, -16, 1.35], [10, -10, 1.1], [-10, -8, 1.25], [5.2, -21, 1], [-6, -2, 1.05], [7, -3, 1.15], [13, -22, 1.5]]) {
    p.push([cyl(0.18, 0.24, 1.2, 6), '#7a5238', [x, 0.6 * s, z], [0, 0, 0], [s, s, s]]);
    for (let k = 0; k < 3; k++) {
      p.push([new T.ConeGeometry(1.35 - k * 0.33, 1.5, 8), '#2f7d5b', [x, (1.7 + k * 0.95) * s, z], [0, k, 0], [s, s, s]]);
      p.push([new T.ConeGeometry(1.0 - k * 0.26, 0.95, 8), SNOW, [x, (2.02 + k * 0.95) * s, z], [0, k, 0], [s, s, s]]);
    }
  }
  // 鉄棒
  for (const x of [3.1, 4.5, 5.9]) p.push([cyl(0.06, 0.06, 1.9, 6), '#e36a2c', [x, 0.95, -10.5]]);
  p.push([cyl(0.045, 0.045, 2.8, 6), '#8fa3b8', [4.5, 1.85, -10.5], [0, 0, Math.PI / 2]]);
  // 雪の壁。ブロックを積んだ形
  for (const side of [1, -1]) for (const w of CFG.field.walls) {
    const rows = w.h > 0.9 ? 3 : 2, bh = w.h / rows;
    for (let r = 0; r < rows; r++) {
      const n = 3 + r % 2, bw = w.w / n;
      for (let i = 0; i < n; i++) p.push([box(bw - 0.04, bh - 0.03, w.d - (r % 2) * 0.04), (i + r) % 2 ? '#dbe9f9' : '#eaf3fd', [side * w.x - w.w / 2 + bw * (i + 0.5), bh * (r + 0.5), side * w.z]]);
    }
    p.push([box(w.w - 0.06, w.h - 0.06, w.d - 0.12), '#a9c4e2', [side * w.x, w.h / 2, side * w.z]]);
    p.push([ball(0.5, 12, 6), '#ffffff', [side * w.x, 0, side * w.z], [0, 0, 0], [w.w * 1.15, 0.24, 1.1]]);
  }
  return merge(p);
}
// 影と校庭の線（光の影響を受けない平らな板）
function decals() {
  const p = [], flat = [-Math.PI / 2, 0, 0];
  for (const side of [1, -1]) for (const w of CFG.field.walls) p.push([new T.CircleGeometry(1, 20), '#a9c6e8', [side * w.x + 0.45, 0.012, side * w.z - 0.25], flat, [w.w * 0.68, 0.62, 1]]);
  for (const z of [0]) p.push([new T.PlaneGeometry(8, 0.09), '#ff8a5c', [0, 0.011, z], flat]);
  for (const x of [-4, 4]) p.push([new T.PlaneGeometry(0.09, 15), '#8fb4de', [x, 0.01, 0], flat]);
  return merge(p);
}

class Fighter {
  constructor(scene, team, side, mats) {
    const [main, dark, trim] = TEAM[team];
    this.side = side;
    this.root = new T.Group(); this.root.position.z = side * CFG.field.z;
    if (side < 0) this.root.rotation.y = Math.PI;
    this.body = new T.Group(); this.root.add(this.body);
    const add = (geo, mat = mats.lambert, to = this.body) => { const m = new T.Mesh(geo, mat); to.add(m); return m; };
    // 正面は -z。顔はゴーグルと襟巻きで隠し、体とヘルメットだけが見える
    add(merge([
      [cyl(0.25, 0.34, 0.62, 12), main, [0, 0.98, 0]], [cyl(0.345, 0.35, 0.1, 12), dark, [0, 0.7, 0]],
      [box(0.09, 0.56, 0.02), trim, [0, 0.98, -0.3], [-0.14, 0, 0]],
      [box(0.36, 0.4, 0.16), dark, [0, 1.02, 0.3]],
      [ball(0.17), trim, [0, 1.27, 0], [0, 0, 0], [1.45, 0.6, 1.4]], [box(0.13, 0.36, 0.06), trim, [0.13, 1.1, -0.31], [-0.2, 0, 0.1]],
      [ball(0.235, 16, 12), '#f6cfae', [0, 1.47, -0.01]],
      [new T.SphereGeometry(0.275, 18, 10, 0, 6.2832, 0, 1.75), main, [0, 1.5, 0.02]],
      [box(0.08, 0.05, 0.5), trim, [0, 1.76, 0.03]], [box(0.42, 0.14, 0.12), '#1b2c44', [0, 1.49, -0.2]], [box(0.34, 0.05, 0.02), '#7fd0ff', [0, 1.515, -0.265]],
    ]));
    this.legs = add(merge([[cyl(0.12, 0.11, 0.6, 8), dark, [-0.15, 0.4, 0]], [cyl(0.12, 0.11, 0.6, 8), dark, [0.15, 0.4, 0]], [box(0.2, 0.16, 0.34), '#33302e', [-0.15, 0.08, -0.05]], [box(0.2, 0.16, 0.34), '#33302e', [0.15, 0.08, -0.05]]]), mats.lambert, this.root);
    const arm = merge([[cyl(0.1, 0.085, 0.9, 8), main, [0, 0, 0.45], [Math.PI / 2, 0, 0]], [ball(0.12, 8, 6), trim, [0, 0, 0.94]]]);
    this.arms = [add(arm), add(arm)];
    this.snow = [];
    for (const list of [
      [[0, 1.78, 0.02, 0.2], [0.2, 1.68, 0.05, 0.13], [-0.27, 1.22, 0, 0.14], [0.05, 1.08, -0.27, 0.13]],
      [[0.27, 1.25, 0.02, 0.17], [-0.16, 1.73, 0.1, 0.16], [-0.16, 0.92, -0.27, 0.15], [0.1, 1.2, 0.35, 0.17], [-0.12, 1.0, 0.38, 0.14]],
      [[0, 1.85, 0, 0.26], [0.2, 1.02, -0.24, 0.18], [-0.3, 1.02, 0, 0.17], [0.3, 0.95, 0.05, 0.17], [0, 1.22, 0.36, 0.2], [0, 1.27, -0.22, 0.2]],
    ]) { const m = add(merge(list.map(([x, y, z, r]) => [ball(r, 9, 7), '#ffffff', [x, y, z], [x * 9, y * 5, 0], [1.2, 0.85, 1]]))); m.visible = false; this.snow.push(m); }
    this.ball = new T.Group();
    this.ball.add(new T.Mesh(mats.ballGeo, mats.ball), new T.Mesh(mats.ballGeo, mats.outline)); this.ball.children[1].scale.setScalar(1.17);
    this.body.add(this.ball);
    this.shadow = new T.Mesh(mats.disc, mats.shadow); this.shadow.position.set(0.2 * side, 0.016, side * CFG.field.z - 0.1); this.shadow.scale.set(0.6, 0.42, 1);
    scene.add(this.root, this.shadow);
    this.bp = V(0.4, 0.8, -0.2); this.swing = 0; this.hitT = 9; this.cheer = 0;
    this.tmp = V(0, 0, 0); this.q = V(0, 0, 1);
  }
  setSnow(n) { this.snow.forEach((m, i) => { m.visible = i < n; }); }
  reach(arm, sx, x, y, z) {
    arm.position.set(sx, 1.18, 0);
    const d = this.tmp.set(x - sx, y - 1.18, z), len = Math.max(0.2, d.length());
    arm.scale.z = Math.min(1.05, len);
    arm.quaternion.setFromUnitVectors(this.q, d.normalize());
  }
  update(a, time, dt) {
    const s = a.stance; this.hitT += dt;
    this.body.position.y = lerp(-0.78, 0, s); this.legs.scale.y = lerp(0.35, 1, s);
    this.swing = a.state === 'recover' ? 1 : Math.max(0, this.swing - dt * 5);
    let x = 0.42, y = 1.02, z = -0.32;                                   // 握る位置
    if (a.state === 'grip') { const k = Math.sin(time * 24) * 0.025; x += k; y += Math.abs(k) + 0.1; }
    else if (a.state === 'windup') { const k = Math.min(1, a.t / a.windupTime * 1.6); x = lerp(x, 0.46, k); y = lerp(y, 1.93, k); z = lerp(z, 0.24, k); }
    const f = Math.min(1, dt * 22);
    this.bp.x += (x - this.bp.x) * f; this.bp.y += (y - this.bp.y) * f; this.bp.z += (z - this.bp.z) * f;
    const has = a.hold > 0.02;
    this.ball.visible = has;
    if (has) { this.ball.position.copy(this.bp); this.ball.scale.setScalar(ballRadius(a.hold)); }
    if (this.cheer) {
      const j = Math.abs(Math.sin(time * 7)); this.root.position.y = j * 0.2;
      this.reach(this.arms[0], 0.27, 0.5, 2.0, 0); this.reach(this.arms[1], -0.27, -0.5, 2.0, 0);
    } else {
      this.root.position.y = 0;
      if (this.swing > 0) this.reach(this.arms[0], 0.27, 0.05, 0.85 + (1 - this.swing) * 0.2, -0.6);
      else this.reach(this.arms[0], 0.27, this.bp.x + 0.08, this.bp.y - 0.07, this.bp.z + 0.04);
      if (a.state === 'windup' || this.swing > 0) this.reach(this.arms[1], -0.27, -0.3, 1.25, -0.6);
      else this.reach(this.arms[1], -0.27, this.bp.x - 0.12, this.bp.y - 0.05, this.bp.z - 0.02);
    }
    const h = this.hitT < 0.9 ? Math.sin(this.hitT / 0.9 * Math.PI) : 0;
    this.body.rotation.x = (a.state === 'windup' ? 0.14 : 0) - this.swing * 0.22 + h * 0.32;
    this.body.rotation.z = h ? Math.sin(this.hitT * 34) * 0.07 * h : 0;
  }
}

export class View {
  constructor(canvas, light) {
    this.light = light; this.canvas = canvas;
    this.r = new T.WebGLRenderer({ canvas, antialias: !light, powerPreference: 'high-performance', stencil: false });
    this.maxRatio = Math.min(window.devicePixelRatio || 1, light ? 1.5 : 2);
    this.minRatio = Math.min(this.maxRatio, 0.8);
    this.ratio = this.maxRatio;
    const s = this.scene = new T.Scene();
    s.background = new T.Color('#79bdf0'); s.fog = new T.Fog('#b9dcf7', 22, 60);
    s.add(new T.HemisphereLight('#e8f4ff', '#bcd2ee', 2.6));
    const sun = new T.DirectionalLight('#fff0d2', 1.9); sun.position.set(-5, 9, 6); s.add(sun);
    this.cam = new T.PerspectiveCamera(50, 1, 0.1, 80);
    const mats = {
      lambert: new T.MeshLambertMaterial({ vertexColors: true }),
      ball: new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#5f7590' }),
      outline: new T.MeshBasicMaterial({ color: '#173a6b', side: T.BackSide, fog: false }),
      shadow: new T.MeshBasicMaterial({ color: '#9dbde2' }),
      ballGeo: ball(1, 12, 9), disc: new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2),
    };
    mats.disc.rotateX(0);
    const ground = new T.Mesh(new T.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#e6f0fb' }));
    s.add(ground, new T.Mesh(decals(), new T.MeshBasicMaterial({ vertexColors: true })), new T.Mesh(scenery(), mats.lambert));
    this.me = new Fighter(s, 'blue', 1, mats); this.foe = new Fighter(s, 'red', -1, mats);
    this.me.shadow.scale.set(0.6, 1, 0.42); this.foe.shadow.scale.set(0.6, 1, 0.42);
    // 飛んでいる玉。同時に出るのは多くて4つ
    this.flying = Array.from({ length: 4 }, () => {
      const g = new T.Group(), o = new T.Mesh(mats.ballGeo, mats.outline); o.scale.setScalar(1.17);
      const sh = new T.Mesh(mats.disc, mats.shadow); sh.position.y = 0.02; sh.visible = false;
      g.add(new T.Mesh(mats.ballGeo, mats.ball), o); g.visible = false; s.add(g, sh); return { g, sh };
    });
    // 前ぶれの「！」
    this.mark = new T.Mesh(merge([[cyl(0.13, 0.06, 0.42, 8), '#ff7a00', [0, 0.36, 0]], [ball(0.09, 8, 6), '#ff7a00', [0, 0, 0]]]), new T.MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.mark.visible = false; s.add(this.mark);
    // 雪のかけら
    this.max = light ? 60 : 140; this.bits = [];
    this.puff = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#4c6078' }), this.max);
    this.puff.frustumCulled = false; this.puff.count = 0; s.add(this.puff);
    this.m4 = new T.Matrix4(); this.v = V(0, 0, 0); this.shake = 0; this.slow = 0; this.avg = 16;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    s.traverse(o => { if (o.isMesh && !o.parent?.isGroup && o !== this.mark && o !== this.puff && !this.flying.some(f => f.sh === o)) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.w = w; this.h = h;
    this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.fov = w / h < 0.62 ? 45 : 44;
    this.cam.updateProjectionMatrix();
  }
  /** 遅い端末では、画面の細かさを段階的に下げて動きを優先する */
  adapt(ms) {
    if (ms > 120) return;
    this.avg += (ms - this.avg) * 0.05;
    this.slow = this.avg > 21 ? this.slow + 1 : 0;
    if (this.slow > 45 && this.ratio > this.minRatio) { this.ratio = Math.max(this.minRatio, this.ratio - 0.25); this.slow = 0; this.avg = 16; this.resize(); }
  }
  burst(x, y, z, n, power, dirZ = 0) {
    if (this.light) n = Math.ceil(n * 0.5);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, p = power * (0.4 + Math.random() * 0.6);
      this.bits.push({ x, y, z, vx: Math.cos(a) * p, vy: Math.random() * p + 0.6, vz: Math.sin(a) * p + dirZ, s: 0.03 + Math.random() * 0.075, t: 0, life: 0.6 + Math.random() * 0.5 });
    }
    if (this.bits.length > this.max) this.bits.splice(0, this.bits.length - this.max);
  }
  project(x, y, z) { this.v.set(x, y, z).project(this.cam); return [(this.v.x + 1) / 2 * this.w, (1 - this.v.y) / 2 * this.h]; }
  draw(match, time, dt) {
    this.me.update(match.player, time, dt); this.foe.update(match.enemy, time, dt);
    this.flying.forEach(({ g, sh }, i) => {
      const b = match.balls[i]; g.visible = sh.visible = !!b;
      if (b) { g.position.set(b.x, b.y, b.z); g.scale.setScalar(b.r); sh.position.set(b.x, 0.02, b.z); sh.scale.set(b.r, 1, b.r); }
    });
    const e = match.enemy; this.mark.visible = e.state === 'windup';
    if (this.mark.visible) this.mark.position.set(0.55, 1.75 + Math.sin(time * 30) * 0.03, -CFG.field.z);
    let n = 0;
    this.bits = this.bits.filter(b => (b.t += dt) < b.life);
    for (const b of this.bits) {
      b.vy -= 7 * dt; b.vx *= 0.97; b.vz *= 0.97; b.x += b.vx * dt; b.y = Math.max(0.03, b.y + b.vy * dt); b.z += b.vz * dt;
      const s = b.s * (1 - (b.t / b.life) ** 3); this.m4.makeScale(s, s, s).setPosition(b.x, b.y, b.z); this.puff.setMatrixAt(n++, this.m4);
    }
    this.puff.count = n; this.puff.visible = n > 0; if (n) this.puff.instanceMatrix.needsUpdate = true;
    this.shake = this.calm ? 0 : Math.max(0, this.shake - dt * 2.5);
    const k = this.shake * 0.12;
    this.cam.position.set(0.55 + Math.sin(time * 60) * k, 3.15 + Math.cos(time * 47) * k, 9.9); this.cam.lookAt(0.12, 0.8, -1);
    this.r.render(this.scene, this.cam);
  }
}
