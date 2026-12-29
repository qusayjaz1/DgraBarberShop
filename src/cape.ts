/** The opening: the page is under a barber's cape. The lamp comes on, the face from the logo gleams on the satin, and the cape is whipped off.
 *  The cape is real cloth: points held together by threads, moved by gravity, air and one hand. */
export const LONG = 2.8, ARRIVE = 1.6, PULL = 1.2
const GRAB = 1.05, GO = 1.3, STEP = 1 / 120, EYE = 3.4
const clamp = (x: number) => Math.min(1, Math.max(0, x)), part = (t: number, a: number, b: number) => clamp((t - a) / (b - a)), soft = (x: number) => x * x * (3 - 2 * x)

const VERTEX = `attribute vec3 at, face; attribute vec2 cloth; attribute float deep; uniform vec4 view; varying vec3 n, p; varying vec2 uv; varying float hollow;
void main() { n = face; p = at; uv = cloth; hollow = deep; float w = ${EYE} - at.z; vec2 q = at.xy; float z = .5 - at.z * .1;
  if (view.y > 0.) { q += vec2(.014, -.021) * view.y; w = ${EYE}; z = .98 - view.y * .01; } // the shadow it throws on the page
  gl_Position = vec4(q.x * ${EYE} / view.x, q.y * ${EYE}, z * w, w); }`
const PIXEL = `precision highp float; varying vec3 n, p; varying vec2 uv; varying float hollow; uniform vec4 view; uniform vec2 whole, light; uniform float side; uniform sampler2D badge;
void main() {
  if (view.y > 0.) { gl_FragColor = vec4(0., 0., 0., .045); return; }
  vec3 N = normalize(n), V = normalize(vec3(0., 0., ${EYE}) - p); bool front = dot(N, V) > 0.; if (!front) N = -N;
  float rim = min(min(uv.x, whole.x - uv.x), min(uv.y, whole.y - uv.y));
  // The logo is stitched on: raised at its edges, with lines of thread across it.
  vec2 spot = (uv - whole * .5) / .86 + .5; float e = .004, sewn = 0.; vec2 slope = vec2(0.);
  if (front && spot.x > 0. && spot.x < 1. && spot.y > 0. && spot.y < 1.) { vec2 b = spot; sewn = texture2D(badge, b).r; slope = vec2(texture2D(badge, b + vec2(e, 0.)).r - texture2D(badge, b - vec2(e, 0.)).r, texture2D(badge, b - vec2(0., e)).r - texture2D(badge, b + vec2(0., e)).r); }
  vec3 base = front ? vec3(.016, .022, .085) : vec3(.34, .020, .024); float gloss = front ? 42. : 24., metal = 0.;
  float hem = 0.; if (rim < .010 || (rim > .098 && rim < .108)) { base = vec3(.42, .25, .08); metal = 1.; } else if (rim < .098) { hem = 1.; float k = (rim - .010) / .088; base = k < .34 ? vec3(.62, .035, .03) : k < .67 ? vec3(.46, .38, .29) : vec3(.035, .13, .40); }
  float thread = sin((uv.x + uv.y) * 900.) * .5 + .5;
  if (sewn > 0.) { base = mix(base, vec3(.86, .52, .16) * (.72 + .4 * thread), sewn); metal = max(metal, sewn); N = normalize(N - vec3(slope * .9, 0.) * sewn + vec3(.10, .10, 0.) * (thread - .5) * sewn); }
  // One warm lamp above, a cool window behind, and the evening along the bottom.
  vec3 L = normalize(vec3(light.x * side, 1.5, 1.5) - p), H = normalize(L + V); float lit = max(dot(N, L), 0.), around = max(dot(N, normalize(vec3(.9 * side, .2, .35))), 0.);
  float shine = pow(max(dot(N, H), 0.), gloss), broad = pow(max(dot(N, H), 0.), 6.), edge = pow(1. - max(dot(N, V), 0.), 3.), shade = clamp(1. - hollow * 9., .35, 1.15);
  vec3 warm = vec3(1., .80, .58), cool = vec3(.36, .50, 1.);
  vec3 c = base * (.20 + 1.9 * lit * warm + .55 * around * cool) * shade;
  c += mix(front ? vec3(.13, .13, .26) : vec3(.26, .06, .05), base * 1.7, max(metal, hem * .2)) * (shine * 1.35 + broad * .14) * warm * shade + mix(vec3(.10, .13, .30), base, metal) * pow(around, 3.) * .9 * cool + edge * vec3(.20, .08, .07);
  c *= mix(.16, 1., light.y) * (1. - .28 * dot(p.xy / vec2(view.x, 1.), p.xy / vec2(view.x, 1.)) * step(abs(p.z), .5) * .8);
  c = c / (1. + c * mix(.35, mix(5., 1.9, max(metal, hem)), view.z)); // calmer once it moves, so the folds that rush past never flicker
   gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`

export interface Cape { draw(t: number, shadow?: boolean): void; end(): void }
/** `side` is 1 when the page reads from left to right, and -1 when it reads from right to left. Null without a graphics chip: then the page just opens. */
export function cape(canvas: HTMLCanvasElement, badge: Path2D, side: 1 | -1): Cape | null {
  const g = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: true, alpha: true }); if (!g || !g.getExtension('OES_element_index_uint')) return null
  const make = (kind: number, text: string) => { const s = g.createShader(kind)!; g.shaderSource(s, text); g.compileShader(s); return s }
  const prog = g.createProgram()!; g.attachShader(prog, make(g.VERTEX_SHADER, VERTEX)); g.attachShader(prog, make(g.FRAGMENT_SHADER, PIXEL)); g.linkProgram(prog)
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) { console.warn(g.getProgramInfoLog(prog)); return null }
  g.useProgram(prog); const at = (n: string) => g.getUniformLocation(prog, n)
  { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); x.scale(2, 2); x.fillStyle = '#fff'; x.filter = 'blur(.6px)'; x.fill(badge, 'evenodd')
    g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE) }

  // The screen is 2 high and 2A wide. The cape is bigger, and hangs in soft folds.
  const A = canvas.width / canvas.height, GONE = 2.42 + .15 * clamp(1.2 - A), W = 2 * A + .75, H = 2.75, gap = Math.max(.052, Math.sqrt(W * H / 3600)), nx = Math.ceil(W / gap) + 1, ny = Math.ceil(H / gap) + 1, N = nx * ny, dx = W / (nx - 1), dy = H / (ny - 1)
  const P = new Float32Array(N * 3), Q = new Float32Array(N * 3), norm = new Float32Array(N * 3), uv = new Float32Array(N * 2), deep = new Float32Array(N)
  let long = 0
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = (j * nx + i) * 3, x = -W / 2 + i * dx, y = H / 2 - j * dy, d = j / ny, u = x + .16 * Math.sin(y * 1.1 + x * .7)
    P[k] = Q[k] = x; P[k + 1] = Q[k + 1] = y; P[k + 2] = Q[k + 2] = (.034 * Math.sin(u * 8.3 + .6) + .024 * Math.sin(u * 14.7 + 2.1 + y * .5) + .03 * Math.sin(u * 3.1 - y * .6)) * (.65 + .6 * d)
  }
  // Cloth is measured along its folds, so the logo and the hem do not stretch.
  for (let j = 0; j < ny; j++) { let far = 0; for (let i = 0; i < nx; i++) { const k = j * nx + i; if (i) far += Math.hypot(P[k * 3] - P[k * 3 - 3], P[k * 3 + 2] - P[k * 3 - 1]); uv[k * 2] = far; uv[k * 2 + 1] = j * dy } if (far > long) long = far; for (let i = 0; i < nx; i++) uv[(j * nx + i) * 2] /= far }
  for (let k = 0; k < N; k++) uv[k * 2] *= long
  const A1: number[] = [], B1: number[] = [], bend: number[] = [], tie = (i: number, j: number, a: number, b: number, s: number) => { if (i + a < nx && j + b < ny && i + a >= 0) { A1.push(j * nx + i); B1.push((j + b) * nx + i + a); bend.push(s) } }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { tie(i, j, 1, 0, 1); tie(i, j, 0, 1, 1); tie(i, j, 1, 1, .35); tie(i, j, -1, 1, .35); tie(i, j, 2, 0, .12); tie(i, j, 0, 2, .12) }
  const from = Int32Array.from(A1, x => x * 3), to = Int32Array.from(B1, x => x * 3), stiff = Float32Array.from(bend), rest = Float32Array.from(from, (a, q) => Math.hypot(P[a] - P[to[q]], P[a + 1] - P[to[q] + 1], P[a + 2] - P[to[q] + 2])), M = from.length
  const tri = new Uint32Array((nx - 1) * (ny - 1) * 6); { let q = 0; for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; tri.set((i + j) % 2 ? [a, c, b, b, c, d] : [a, c, d, a, d, b], q); q += 6 } }

  // The hand takes the cape near the edge where reading starts, a little above the middle.
  const hi = side > 0 ? Math.round(.16 / dx) + 2 : nx - 3 - Math.round(.16 / dx), hj = Math.round(ny * .40), held: number[] = [], off: number[] = []
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = ((hj + j) * nx + hi + i) * 3; held.push(k); off.push(P[k] - P[(hj * nx + hi) * 3], P[k + 1] - P[(hj * nx + hi) * 3 + 1], P[k + 2] - P[(hj * nx + hi) * 3 + 2]) }
  const h0 = [P[held[4]], P[held[4] + 1], P[held[4] + 2]], hand = (t: number) => { const a = soft(part(t, GRAB, GO)), b = part(t, GO, GONE) ** 1.7, reach = 2 * A + 3.6; return [h0[0] + side * (.10 * a + reach * b), h0[1] + .10 * a + .75 * Math.sin(Math.min(1, b * 1.5) * Math.PI * .5), h0[2] + .22 * a + .75 * Math.sin(Math.min(1, b * 1.6) * Math.PI)] }
  let now = 0
  const step = () => {
    now += STEP; const t = now, free = t > GO + .06, pull = t > GRAB, drag = free ? .012 : .02
    normals()
    for (let k = 0; k < N; k++) {
      const a = k * 3, vx = P[a] - Q[a], vy = P[a + 1] - Q[a + 1], vz = P[a + 2] - Q[a + 2], x = norm[a], y = norm[a + 1], z = norm[a + 2]
      // Air pushes against the cloth only where the cloth moves flat against it, which is what makes it billow.
      const breeze = free ? 0 : .000035 * Math.sin(t * 5 + P[a] * 2.2 + P[a + 1] * 1.4), press = (vx * x + vy * y + (vz - breeze * 40) * z) * (free ? .16 : .05)
      Q[a] = P[a]; Q[a + 1] = P[a + 1]; Q[a + 2] = P[a + 2]
      P[a] += vx * (1 - drag) - press * x; P[a + 1] += vy * (1 - drag) - press * y - (free ? 5.5 : 0) * STEP * STEP; P[a + 2] += vz * (1 - drag) - press * z
    }
    const h = pull ? hand(t) : null
    for (let round = 0; round < (free ? 9 : 4); round++) {
      for (let q = 0; q < M; q++) {
        const a = from[q], b = to[q], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6, s = stiff[q]
        if (s < .2 && l > rest[q]) continue // the long threads only stop it from folding too sharply
        const m = (l - rest[q]) / l * .5 * s; P[a] += x * m; P[a + 1] += y * m; P[a + 2] += z * m; P[b] -= x * m; P[b + 1] -= y * m; P[b + 2] -= z * m
      }
      if (h) for (let q = 0; q < held.length; q++) for (let c = 0; c < 3; c++) P[held[q] + c] = h[c] + off[q * 3 + c]
      if (!free) for (let i = 0; i < nx; i++) for (const j of [0, ny - 1]) { const a = (j * nx + i) * 3; P[a] = Q[a]; P[a + 1] = Q[a + 1]; P[a + 2] = Q[a + 2] }
      for (let k = 2; k < N * 3; k += 3) if (P[k] < -.12) P[k] = -.12 // the page is behind it
    }
  }
  function normals() {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3, l = i ? k - 3 : k, r = i < nx - 1 ? k + 3 : k, u = j ? k - nx * 3 : k, d = j < ny - 1 ? k + nx * 3 : k, ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[u] - P[d], by = P[u + 1] - P[d + 1], bz = P[u + 2] - P[d + 2]
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const m = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); x *= m; y *= m; z *= m; norm[k] = x; norm[k + 1] = y; norm[k + 2] = z
      deep[k / 3] = ((P[l] + P[r] + P[u] + P[d]) / 4 - P[k]) * x + ((P[l + 1] + P[r + 1] + P[u + 1] + P[d + 1]) / 4 - P[k + 1]) * y + ((P[l + 2] + P[r + 2] + P[u + 2] + P[d + 2]) / 4 - P[k + 2]) * z
    }
  }
  const feed = (name: string, size: number, data: Float32Array, still = false) => { const b = g.createBuffer(), a = g.getAttribLocation(prog, name); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, still ? g.STATIC_DRAW : g.DYNAMIC_DRAW); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, size, g.FLOAT, false, 0, 0); return () => { g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferSubData(g.ARRAY_BUFFER, 0, data) } }
  normals(); feed('cloth', 2, uv, true); const send = [feed('at', 3, P), feed('face', 3, norm), feed('deep', 1, deep)]
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, tri, g.STATIC_DRAW)
  g.enable(g.DEPTH_TEST); g.depthFunc(g.LESS); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.clearColor(0, 0, 0, 0); g.uniform2f(at('whole'), long, H); g.uniform1f(at('side'), side)
  const view = at('view'), light = at('light')
  return {
    draw(t, shadow = true) {
      while (now < t) step()
      normals(); for (const f of send) f()
      g.viewport(0, 0, canvas.width, canvas.height); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
      // The lamp comes on once and swings a little, so its shine runs over the satin and the gold.
      g.uniform2f(light, -1.5 + 2.1 * soft(part(t, .1, 1.5)), soft(part(t, .05, .75)))
      if (t > GO && shadow) for (const far of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) { g.uniform4f(view, A, far, 0, 0); g.drawElements(g.TRIANGLES, tri.length, g.UNSIGNED_INT, 0) }
      g.uniform4f(view, A, 0, part(t, GO, GO + .3), 0); g.drawElements(g.TRIANGLES, tri.length, g.UNSIGNED_INT, 0)
    },
    end() { g.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
