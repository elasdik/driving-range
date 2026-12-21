/* Small helpers for growing things: a seeded random number, a triangle accumulator and a tube along a path. The trees are in js/trees.js. */
(() => {
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const V = (x, y, z) => new THREE.Vector3(x, y, z);
class Geo { // tiny triangle accumulator with vertex colours
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  v(p, n, c, u = 0, w = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c[0], c[1], c[2]); this.u.push(u, w); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; }
}
function tube(g, pts, rad, col, seg = 14, vScale = 1) { // swept tube along points
  let prev = null, len = 0;
  pts.forEach((p, k) => {
    const t = (pts[Math.min(k + 1, pts.length - 1)].clone().sub(pts[Math.max(k - 1, 0)])).normalize(), a = V(1, 0, 0).addScaledVector(t, -t.x).normalize(), b = t.clone().cross(a), ring = []; if (k) len += p.distanceTo(pts[k - 1]);
    for (let s = 0; s <= seg; s++) { const th = s / seg * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th)); ring.push(g.v(p.clone().addScaledVector(n, rad(k / (pts.length - 1))), n, col(k / (pts.length - 1)), s / seg * 2, len * vScale)); }
    if (prev) for (let s = 0; s < seg; s++) { g.tri(prev[s], ring[s], prev[s + 1]); g.tri(prev[s + 1], ring[s], ring[s + 1]); } prev = ring;
  });
}
window.Flora = { rng, Geo, tube };
})();
