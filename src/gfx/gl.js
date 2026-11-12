// The renderer. Everything is drawn at a low virtual resolution (240 px wide) into a small G-buffer:
//
//   sprites ──> albedo  ┐
//   sprites ──> normals ┴─> lighting (ambient + point lights, N·L per pixel) ──> + additive particles
//                                                   └─> bright pass ─> blur ─┐
//                                                                 CRT pass <─┴─> screen
//
// The CRT pass bends the picture like a thick tube, adds scanlines, an aperture grille, bloom, vignette and noise.
// WebGL 1 only, so it runs on any phone.

export const VW = 240;
const MAX_QUADS = 6000, STRIDE = 11, MAX_LIGHTS = 12;

const VS_SPRITE = `
attribute vec2 aPos; attribute vec2 aUv; attribute vec4 aCol; attribute vec3 aFx;
uniform vec2 uRes; varying vec2 vUv; varying vec4 vCol; varying vec3 vFx;
void main(){ vUv=aUv; vCol=aCol; vFx=aFx; gl_Position=vec4(aPos.x/uRes.x*2.-1., 1.-aPos.y/uRes.y*2., 0., 1.); }`;
const FS_ALBEDO = `precision mediump float;
uniform sampler2D uTex; varying vec2 vUv; varying vec4 vCol; varying vec3 vFx;
void main(){ vec4 t=texture2D(uTex,vUv); vec3 c=mix(t.rgb*vCol.rgb, vec3(1.), vFx.z); float a=t.a*vCol.a; gl_FragColor=vec4(c*a,a); }`;
const FS_NORMAL = `precision mediump float;
uniform sampler2D uTex; uniform sampler2D uTexN; varying vec2 vUv; varying vec4 vCol; varying vec3 vFx;
void main(){ float a=texture2D(uTex,vUv).a*vCol.a; if(a<0.5) discard; vec4 n=texture2D(uTexN,vUv);
  n.x=mix(n.x,1.-n.x,vFx.y); gl_FragColor=vec4(n.rgb, max(n.a,vFx.x)); }`;
const VS_QUAD = `attribute vec2 aPos; varying vec2 vUv; void main(){ vUv=aPos*.5+.5; gl_Position=vec4(aPos,0.,1.); }`;
const FS_LIGHT = `precision mediump float;
uniform sampler2D uAlbedo; uniform sampler2D uNormal; uniform vec2 uRes; uniform vec3 uAmbient;
uniform vec4 uLP[${MAX_LIGHTS}]; uniform vec3 uLC[${MAX_LIGHTS}]; varying vec2 vUv;
void main(){
  vec4 a=texture2D(uAlbedo,vUv); vec4 nn=texture2D(uNormal,vUv);
  vec3 n=normalize(nn.rgb*2.-1.); vec2 px=vec2(vUv.x,1.-vUv.y)*uRes;
  vec3 light=uAmbient;
  for(int i=0;i<${MAX_LIGHTS};i++){
    vec3 d=vec3(uLP[i].xy-px, uLP[i].z); float dist=length(d.xy);
    float att=clamp(1.-dist/uLP[i].w,0.,1.); att*=att;
    light+=uLC[i]*att*max(dot(n,normalize(d)),0.);
  }
  // quantise the light a little, with ordered dither, so shading stays pixel art
  float dth=mod(floor(px.x)+floor(px.y)*2.,4.)/4.-.375;
  light=floor(light*7.+dth+.5)/7.;
  gl_FragColor=vec4(mix(a.rgb*light, a.rgb, nn.a),1.);
}`;
const FS_BRIGHT = `precision mediump float; uniform sampler2D uTex; varying vec2 vUv;
void main(){ vec3 c=texture2D(uTex,vUv).rgb; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.55,.95,l),1.); }`;
const FS_BLUR = `precision mediump float; uniform sampler2D uTex; uniform vec2 uDir; varying vec2 vUv;
void main(){ vec3 c=texture2D(uTex,vUv).rgb*.227;
  c+=(texture2D(uTex,vUv+uDir*1.385).rgb+texture2D(uTex,vUv-uDir*1.385).rgb)*.316;
  c+=(texture2D(uTex,vUv+uDir*3.231).rgb+texture2D(uTex,vUv-uDir*3.231).rgb)*.07; gl_FragColor=vec4(c,1.); }`;
const FS_CRT = `precision highp float;
uniform sampler2D uScene; uniform sampler2D uBloom; uniform vec2 uSrc; uniform vec2 uOut; uniform float uTime;
uniform float uCurve; uniform float uScan; uniform float uMask; uniform float uBloomAmt; uniform float uGlitch; uniform vec2 uShake; uniform float uFade;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  // a thick tube: the picture is flat, but its corners curl away into the bezel
  // only the corners bend: the centre and the middle of each edge stay straight
  vec2 c=vUv*2.-1.; float r2=dot(c,c);
  c*=1.+uCurve*c.x*c.x*c.y*c.y; vec2 uv=c*.5+.5;
  uv.x+=uGlitch*(hash(vec2(floor(uv.y*60.),floor(uTime*30.)))-.5)*.08;
  uv+=uShake/uSrc;
  vec2 edge=smoothstep(vec2(0.),vec2(.012,.012*uSrc.x/uSrc.y),uv)*smoothstep(vec2(0.),vec2(.012,.012*uSrc.x/uSrc.y),1.-uv);
  float inside=edge.x*edge.y;
  // sharp-bilinear: crisp pixels without shimmer under the curve
  vec2 p=vec2(uv.x,1.-uv.y)*uSrc; vec2 f=fract(p); vec2 k=uOut/uSrc;
  vec2 t=floor(p)+clamp((f-.5)*k,-.5,.5)+.5; vec2 s=vec2(t.x,uSrc.y-t.y)/uSrc;
  vec2 ab=c*.6/uSrc;                       // slight colour fringing towards the edges
  vec3 col=vec3(texture2D(uScene,s+ab).r, texture2D(uScene,s).g, texture2D(uScene,s-ab).b);
  col+=texture2D(uBloom,uv).rgb*uBloomAmt;
  float scan=.5+.5*cos(6.2831853*p.y);     // one dark line between every two rows of pixels
  col*=1.-uScan*(1.-scan)*min(1.,k.y/3.);
  float m=mod(gl_FragCoord.x,3.);          // aperture grille
  col*=1.-uMask+uMask*3.*vec3(step(m,1.),step(1.,m)*step(m,2.),step(2.,m))*.62+uMask*.38;
  col*=1.-.22*pow(r2*.5,1.8);              // vignette
  col*=.97+.03*sin(uTime*7.)+.035*(hash(uv*uOut+uTime)-.5);
  col+=.035*smoothstep(.9,.0,length(vUv-vec2(.22,.84)))*inside;  // the glass catches a little light
  gl_FragColor=vec4(col*1.22*inside*uFade,1.);
}`;

function program(gl, vs, fs) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src); return s; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL is not available');
  const P = { albedo: program(gl, VS_SPRITE, FS_ALBEDO), normal: program(gl, VS_SPRITE, FS_NORMAL), light: program(gl, VS_QUAD, FS_LIGHT),
              bright: program(gl, VS_QUAD, FS_BRIGHT), blur: program(gl, VS_QUAD, FS_BLUR), crt: program(gl, VS_QUAD, FS_CRT) };
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const vbo = gl.createBuffer(), ibo = gl.createBuffer();
  const idx = new Uint16Array(MAX_QUADS * 6);
  for (let i = 0; i < MAX_QUADS; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  const mkTex = (w, h, data, filter) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const mkFbo = (w, h, filter) => { const tex = mkTex(w, h, null, filter), fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { fbo, tex, w, h }; };

  const R = {
    gl, W: VW, H: 480, view: { x: 0, y: 0, w: 1, h: 1 },
    ambient: [0.5, 0.5, 0.6], fx: { curve: 0.022, scan: 0.3, mask: 0.16, bloom: 0.8, glitch: 0, shake: [0, 0], fade: 1, crt: true },
    lights: [],
  };
  let F = null;
  const layers = [{ v: new Float32Array(MAX_QUADS * 4 * STRIDE), n: 0, cmds: [] }, { v: new Float32Array(1500 * 4 * STRIDE), n: 0, cmds: [] }];

  /** Upload a sculpted image ({w,h,albedo,normal}) as a lit texture pair. */
  R.texture = img => ({ a: mkTex(img.w, img.h, img.albedo, gl.NEAREST), n: mkTex(img.w, img.h, img.normal, gl.NEAREST), w: img.w, h: img.h });
  R.updateTexture = (t, img) => { for (const [tex, d] of [[t.a, img.albedo], [t.n, img.normal]]) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, img.w, img.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); } t.w = img.w; t.h = img.h; };
  R.freeTexture = t => { if (t) { gl.deleteTexture(t.a); gl.deleteTexture(t.n); } };

  /** Fit the canvas to its CSS box. The virtual height follows the aspect ratio, within sane limits. */
  R.resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1), cw = Math.max(1, Math.round(canvas.clientWidth * dpr)), ch = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const H = Math.max(400, Math.min(540, Math.round(VW * ch / cw)));
    const scale = Math.min(cw / VW, ch / H), vw = Math.round(VW * scale), vh = Math.round(H * scale);
    R.view = { x: Math.floor((cw - vw) / 2), y: Math.floor((ch - vh) / 2), w: vw, h: vh };
    if (!F || R.H !== H) {
      R.H = H;
      F = { albedo: mkFbo(VW, H, gl.NEAREST), normal: mkFbo(VW, H, gl.NEAREST), lit: mkFbo(VW, H, gl.LINEAR), b1: mkFbo(VW >> 1, H >> 1, gl.LINEAR), b2: mkFbo(VW >> 1, H >> 1, gl.LINEAR) };
    }
  };

  function push(L, tex, x0, y0, x1, y1, x2, y2, x3, y3, u0, v0, u1, v1, c, emit, flip, white) {
    if (L.n >= (L.v.length / (4 * STRIDE))) return;
    const last = L.cmds[L.cmds.length - 1];
    if (!last || last.tex !== tex) L.cmds.push({ tex, start: L.n, count: 1 }); else last.count++;
    const v = L.v; let o = L.n * 4 * STRIDE;
    const r = c[0], g = c[1], b = c[2], a = c[3] ?? 1;
    const put = (x, y, u, w) => { v[o++] = x; v[o++] = y; v[o++] = u; v[o++] = w; v[o++] = r; v[o++] = g; v[o++] = b; v[o++] = a; v[o++] = emit; v[o++] = flip; v[o++] = white; };
    put(x0, y0, u0, v0); put(x1, y1, u1, v0); put(x2, y2, u0, v1); put(x3, y3, u1, v1);
    L.n++;
  }
  const WHITE = [1, 1, 1, 1];
  /**
   * Draw part of a texture. o: { color, emit (0 lit .. 1 unlit), flip, white (hit flash), add (additive layer),
   * rot (radians, about the centre), skew (px, shifts the top edge: cast shadows) }
   */
  R.sprite = (tex, sx, sy, sw, sh, dx, dy, dw = sw, dh = sh, o = {}) => {
    let u0 = sx / tex.w, u1 = (sx + sw) / tex.w; const v0 = sy / tex.h, v1 = (sy + sh) / tex.h;
    if (o.flip) { const t = u0; u0 = u1; u1 = t; }
    let x0 = dx, y0 = dy, x1 = dx + dw, y1 = dy, x2 = dx, y2 = dy + dh, x3 = dx + dw, y3 = dy + dh;
    if (o.skew) { x0 += o.skew; x1 += o.skew; }
    if (o.rot) {
      const cx = dx + dw / 2, cy = dy + dh / 2, c = Math.cos(o.rot), s = Math.sin(o.rot);
      const r = (x, y) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
      [x0, y0] = r(x0, y0); [x1, y1] = r(x1, y1); [x2, y2] = r(x2, y2); [x3, y3] = r(x3, y3);
    }
    push(layers[o.add ? 1 : 0], tex, x0, y0, x1, y1, x2, y2, x3, y3, u0, v0, u1, v1, o.color || WHITE, o.emit || 0, o.flip ? 1 : 0, o.white || 0);
  };
  R.light = (x, y, z, radius, color) => { if (R.lights.length < MAX_LIGHTS) R.lights.push([x, y, z, radius, color[0], color[1], color[2]]); };

  function drawLayer(L, prog, withNormal) {
    if (!L.n) return;
    gl.useProgram(prog.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, L.v.subarray(0, L.n * 4 * STRIDE), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    const B = STRIDE * 4, at = (name, size, off) => { const l = gl.getAttribLocation(prog.p, name); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, B, off * 4); } };
    at('aPos', 2, 0); at('aUv', 2, 2); at('aCol', 4, 4); at('aFx', 3, 8);
    gl.uniform2f(prog.u.uRes, R.W, R.H); gl.uniform1i(prog.u.uTex, 0);
    if (withNormal) gl.uniform1i(prog.u.uTexN, 1);
    for (const c of L.cmds) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.tex.a);
      if (withNormal) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.tex.n); }
      gl.drawElements(gl.TRIANGLES, c.count * 6, gl.UNSIGNED_SHORT, c.start * 12);
    }
  }
  function fullscreen(prog, target, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const l = gl.getAttribLocation(prog.p, 'aPos'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };

  /** Render everything queued since the last call. */
  R.frame = time => {
    const [main, add] = layers;
    // 1. albedo
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.albedo.fbo); gl.viewport(0, 0, R.W, R.H);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    drawLayer(main, P.albedo, false);
    // 2. normals (+ emission in alpha)
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.normal.fbo);
    gl.clearColor(0.5, 0.5, 1, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);
    drawLayer(main, P.normal, true);
    // 3. lighting
    gl.useProgram(P.light.p);
    bind(0, F.albedo.tex); bind(1, F.normal.tex);
    gl.uniform1i(P.light.u.uAlbedo, 0); gl.uniform1i(P.light.u.uNormal, 1); gl.uniform2f(P.light.u.uRes, R.W, R.H);
    gl.uniform3fv(P.light.u.uAmbient, R.ambient);
    const lp = new Float32Array(MAX_LIGHTS * 4), lc = new Float32Array(MAX_LIGHTS * 3);
    R.lights.forEach((l, i) => { lp.set(l.slice(0, 4), i * 4); lc.set(l.slice(4), i * 3); });
    for (let i = R.lights.length; i < MAX_LIGHTS; i++) lp[i * 4 + 3] = 1;
    gl.uniform4fv(P.light.u.uLP, lp); gl.uniform3fv(P.light.u.uLC, lc);
    fullscreen(P.light, F.lit.fbo, R.W, R.H);
    // 4. additive effects on top of the lit scene
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    drawLayer(add, P.albedo, false);
    gl.disable(gl.BLEND);
    // 5. bloom
    gl.useProgram(P.bright.p); bind(0, F.lit.tex); gl.uniform1i(P.bright.u.uTex, 0); fullscreen(P.bright, F.b1.fbo, F.b1.w, F.b1.h);
    gl.useProgram(P.blur.p); gl.uniform1i(P.blur.u.uTex, 0);
    for (let i = 0; i < 2; i++) {
      bind(0, F.b1.tex); gl.uniform2f(P.blur.u.uDir, (1 + i) / F.b1.w, 0); fullscreen(P.blur, F.b2.fbo, F.b2.w, F.b2.h);
      bind(0, F.b2.tex); gl.uniform2f(P.blur.u.uDir, 0, (1 + i) / F.b1.h); fullscreen(P.blur, F.b1.fbo, F.b1.w, F.b1.h);
    }
    // 6. CRT to the screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.02, 0.016, 0.03, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const u = P.crt.u, fx = R.fx, on = fx.crt ? 1 : 0;
    gl.useProgram(P.crt.p); bind(0, F.lit.tex); bind(1, F.b1.tex);
    gl.uniform1i(u.uScene, 0); gl.uniform1i(u.uBloom, 1);
    gl.uniform2f(u.uSrc, R.W, R.H); gl.uniform2f(u.uOut, R.view.w, R.view.h); gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uCurve, fx.curve * on); gl.uniform1f(u.uScan, fx.scan * on); gl.uniform1f(u.uMask, fx.mask * on);
    gl.uniform1f(u.uBloomAmt, fx.bloom); gl.uniform1f(u.uGlitch, fx.glitch); gl.uniform2f(u.uShake, fx.shake[0], fx.shake[1]); gl.uniform1f(u.uFade, fx.fade);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const l = gl.getAttribLocation(P.crt.p, 'aPos'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(R.view.x, canvas.height - R.view.y - R.view.h, R.view.w, R.view.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    for (const L of layers) { L.n = 0; L.cmds.length = 0; }
    R.lights.length = 0;
  };

  /** Client coordinates to virtual pixels, through the same curve the CRT pass applies. */
  R.toVirtual = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect(), sx = canvas.width / rect.width;
    const ux = ((clientX - rect.left) * sx - R.view.x) / R.view.w, uy = ((clientY - rect.top) * sx - R.view.y) / R.view.h;
    let cx = ux * 2 - 1, cy = uy * 2 - 1;
    const k = R.fx.crt ? R.fx.curve : 0, s = 1 + k * cx * cx * cy * cy;
    cx *= s; cy *= s;
    return [(cx * 0.5 + 0.5) * R.W, (cy * 0.5 + 0.5) * R.H];
  };
  R.resize();
  return R;
}
