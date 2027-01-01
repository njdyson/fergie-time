/**
 * What a camera does to the picture: bright lights glow, and with a long lens
 * whatever is far behind the man in focus goes soft. The stadium is drawn to
 * one side first, and then through here to the page. It can be drawn smaller
 * than the page and is then enlarged and sharpened, which is most of what
 * keeps a big screen moving on a small graphics chip.
 */
import * as T from 'three';

const FULL = 'varying vec2 uv_; void main(){ uv_ = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms: Record<string, T.IUniform>, body: string, more: T.ShaderMaterialParameters = {}): T.ShaderMaterial => new T.ShaderMaterial({ uniforms, vertexShader: FULL, fragmentShader: `varying vec2 uv_; ${body}`, depthTest: false, depthWrite: false, ...more });
const STEPS = 4;
/** A dot that came out as no number at all would spread through every blur, so it is thrown away. */
const SAFE = 'vec3 safe(vec3 c, float top){ return (c.r >= 0. && c.g >= 0. && c.b >= 0. && c.r + c.g + c.b < 1e5) ? min(c, vec3(top)) : vec3(0.); } ';

export class Lens {
  private main: T.WebGLRenderTarget; private down: T.WebGLRenderTarget[] = []; private far: [T.WebGLRenderTarget, T.WebGLRenderTarget];
  private tri = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
  private scene = new T.Scene(); private cam = new T.OrthographicCamera(); private size = new T.Vector2();
  private bright: T.ShaderMaterial; private shrink: T.ShaderMaterial; private grow: T.ShaderMaterial; private pick: T.ShaderMaterial; private soften: T.ShaderMaterial; private tone: T.ShaderMaterial; private out: T.ShaderMaterial; private page: T.WebGLRenderTarget;

  /** `slim` packs a dot into half the room, on devices that can. */
  constructor(slim: boolean) {
    const make = (o: T.RenderTargetOptions = {}): T.WebGLRenderTarget => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o });
    this.main = make({ depthBuffer: true, samples: 4, ...(slim ? { type: T.UnsignedInt101111Type, format: T.RGBFormat } : {}), depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) });
    for (let i = 0; i < STEPS; i++) this.down.push(make());
    this.far = [make(), make()]; this.page = make({ type: T.UnsignedByteType });
    const src = (): Record<string, T.IUniform> => ({ src: { value: null }, px: { value: new T.Vector2() } });
    const four = (r: string): string => `(texture2D(src, uv_ + px * vec2(-${r}, -${r})) + texture2D(src, uv_ + px * vec2(${r}, -${r})) + texture2D(src, uv_ + px * vec2(-${r}, ${r})) + texture2D(src, uv_ + px * vec2(${r}, ${r}))) * .25`;
    // only what is brighter than white glows: lamps, and the odd glint. One stray dot must not flicker.
    this.bright = pass(src(), `uniform sampler2D src; uniform vec2 px; ${SAFE} vec3 one(vec2 o){ vec3 c = safe(texture2D(src, uv_ + px * o).rgb, 12.); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(1.9, 3.6, l) / (1. + l * .25); }
      void main(){ gl_FragColor = vec4((one(vec2(-1., -1.)) + one(vec2(1., -1.)) + one(vec2(-1., 1.)) + one(vec2(1., 1.))) * .25, 1.); }`);
    this.shrink = pass(src(), `uniform sampler2D src; uniform vec2 px; void main(){ gl_FragColor = ${four('1.')}; }`);
    this.grow = pass(src(), `uniform sampler2D src; uniform vec2 px; void main(){ gl_FragColor = (${four('.9')} + texture2D(src, uv_)) * .5; }`, { blending: T.AdditiveBlending, transparent: true });
    // how blurred a thing is depends on how far past the man in focus it is
    const coc = 'uniform sampler2D deep; uniform vec4 lens; float coc(vec2 at){ float z = texture2D(deep, at).r * 2. - 1., d = 2. * lens.x * lens.y / (lens.y + lens.x - z * (lens.y - lens.x)); return clamp((d - lens.z * 1.9) / (lens.z * 3.5), 0., 1.) * lens.w; }';
    const eye = (): Record<string, T.IUniform> => ({ deep: { value: this.main.depthTexture }, lens: { value: new T.Vector4() } });
    // what is in focus is left out, so it does not smear into what is behind it
    this.pick = pass({ ...src(), ...eye() }, `uniform sampler2D src; uniform vec2 px; ${SAFE} ${coc} void main(){ vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec2 at = uv_ + px * vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.); float k = coc(at) + 1e-4; s += vec4(safe(texture2D(src, at).rgb, 1.3), 1.) * k; } gl_FragColor = s * .25; }`);
    this.soften = pass({ ...src(), turn: { value: 0 } }, `uniform sampler2D src; uniform vec2 px; uniform float turn; void main(){ vec4 s = texture2D(src, uv_); float n = 1., mid = s.a; for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996 + turn, r = sqrt((float(i) + .5) / 12.) * mix(.4, 2.6, clamp(mid, 0., 1.)); s += texture2D(src, uv_ + px * r * vec2(cos(a), sin(a))); n += 1.; } gl_FragColor = s / n; }`);
    // everything that needs the full range of light is done here, at the size the stadium was drawn
    this.tone = pass({ src: { value: null }, px: { value: new T.Vector2() }, glow: { value: this.down[0]!.texture }, blur: { value: this.far[1].texture }, ...eye(), time: { value: 0 } }, `uniform sampler2D src, glow, blur; uniform vec2 px; uniform float time; ${SAFE} ${coc}
      #include <tonemapping_pars_fragment>
      void main(){
        ivec2 at = ivec2(gl_FragCoord.xy); vec3 raw = texelFetch(src, at, 0).rgb, c = safe(raw, 60.);
        // a dot that is not a number is filled in from the ones beside it
        if (!(raw.r + raw.g + raw.b >= 0.)) { vec4 s = vec4(0.); ivec2 n = textureSize(src, 0) - 1; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 b = texelFetch(src, clamp(at + ivec2(i, j), ivec2(0), n), 0).rgb; if (b.r + b.g + b.b >= 0.) s += vec4(min(b, vec3(60.)), 1.); } c = s.rgb / max(s.a, 1.); }
        if (lens.w > 0.) { vec4 b = texture2D(blur, uv_); float k = smoothstep(0., .3, coc(uv_)); if (b.a > 1e-3) c = mix(c, b.rgb / b.a, k); }
        c += texture2D(glow, uv_).rgb * .2;
        vec2 v = uv_ - .5; c *= 1. - dot(v, v) * .4;
        gl_FragColor = vec4(ACESFilmicToneMapping(c), 1.);
        gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(.2126, .7152, .0722))), gl_FragColor.rgb, 1.06);
        gl_FragColor = sRGBTransferOETF(gl_FragColor);
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.;
      }`);
    // and then it is enlarged onto the page, with what that took off the edges put back, never past what is either side
    this.out = pass({ src: { value: null }, px: { value: new T.Vector2() }, sharp: { value: 0 } }, `uniform sampler2D src; uniform vec2 px; uniform float sharp;
      void main(){ vec3 m = texture2D(src, uv_).rgb, l = texture2D(src, uv_ - vec2(px.x, 0.)).rgb, r = texture2D(src, uv_ + vec2(px.x, 0.)).rgb, u = texture2D(src, uv_ + vec2(0., px.y)).rgb, d = texture2D(src, uv_ - vec2(0., px.y)).rgb;
        gl_FragColor = vec4(clamp(m + (m - (l + r + u + d) * .25) * sharp, min(m, min(min(l, r), min(u, d))), max(m, max(max(l, r), max(u, d)))), 1.); }`);
    this.tri.frustumCulled = false; this.scene.add(this.tri);
  }

  private fit(w: number, h: number): void {
    if (this.size.x === w && this.size.y === h) return;
    this.size.set(w, h); this.main.setSize(w, h); this.page.setSize(w, h);
    this.down.forEach((d, i) => d.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2)))); for (const f of this.far) f.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
  }
  private run(gl: T.WebGLRenderer, m: T.ShaderMaterial, from: T.WebGLRenderTarget | null, to: T.WebGLRenderTarget | null): void {
    if (from) { m.uniforms.src!.value = from.texture; (m.uniforms.px!.value as T.Vector2).set(1 / from.width, 1 / from.height); }
    this.tri.material = m; gl.setRenderTarget(to); gl.render(this.scene, this.cam);
  }

  /** `focus` is how far off the man in focus is, in metres, and `soft` how much the rest gives way, 0 to 1. `scale` is how big to draw it, next to the page. */
  draw(gl: T.WebGLRenderer, scene: T.Scene, cam: T.PerspectiveCamera, focus: number, soft: number, time: number, scale: number): void {
    const s = gl.getDrawingBufferSize(SIZE); this.fit(Math.round(s.x * scale), Math.round(s.y * scale)); this.out.uniforms.sharp!.value = scale < 0.98 ? 0.55 + (1 - scale) * 0.9 : 0.25;
    // how far off everything is only matters when something is going to be blurred
    this.main.resolveDepthBuffer = soft > 0.01; gl.setRenderTarget(this.main); gl.render(scene, cam);
    const clear = gl.autoClear; gl.autoClear = false;
    this.run(gl, this.bright, this.main, this.down[0]!);
    for (let i = 1; i < STEPS; i++) this.run(gl, this.shrink, this.down[i - 1]!, this.down[i]!);
    for (let i = STEPS - 1; i > 0; i--) this.run(gl, this.grow, this.down[i]!, this.down[i - 1]!);
    for (const m of [this.pick, this.tone]) (m.uniforms.lens!.value as T.Vector4).set(cam.near, cam.far, focus, soft);
    if (soft > 0.01) { this.run(gl, this.pick, this.main, this.far[0]); this.soften.uniforms.turn!.value = 0; this.run(gl, this.soften, this.far[0], this.far[1]); this.soften.uniforms.turn!.value = 1.3; this.run(gl, this.soften, this.far[1], this.far[0]); this.tone.uniforms.blur!.value = this.far[0].texture; }
    else (this.tone.uniforms.lens!.value as T.Vector4).w = 0;
    this.tone.uniforms.time!.value = (time * 60) % 97; this.run(gl, this.tone, this.main, this.page); this.run(gl, this.out, this.page, null);
    gl.autoClear = clear;
  }
  close(): void { for (const t of [this.main, this.page, ...this.down, ...this.far]) t.dispose(); this.main.depthTexture?.dispose(); for (const m of [this.bright, this.shrink, this.grow, this.pick, this.soften, this.tone, this.out]) m.dispose(); this.tri.geometry.dispose(); }
}
const SIZE = new T.Vector2();
