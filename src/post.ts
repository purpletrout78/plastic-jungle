import * as T from 'three';

/** The lens: shade gathers where things meet, light spills a little, and distance goes soft, like a photo of toys. */
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DEPTH = 'uniform sampler2D tD; uniform float uNear, uFar; float zAt(vec2 p){ float d = textureLod(tD, p, 0.).r; return uNear * uFar / (uFar - d * (uFar - uNear)); }\n';
export class Post {
  /** Off means no shade and no soft distance. The scene still goes through the same target: drawing it straight to the screen would make the graphics card rebuild every shader, a freeze of many seconds on a busy machine. */
  on = true; private plain!: T.ShaderMaterial; private rt: T.WebGLRenderTarget; private ao: T.WebGLRenderTarget; private quad: T.Mesh; private s = new T.Scene(); private c = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); private shade: T.ShaderMaterial; private out: T.ShaderMaterial; private sz = new T.Vector2();
  constructor(private r: T.WebGLRenderer) {
    this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) });
    this.ao = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, format: T.RGFormat, depthBuffer: false });
    const u = { tD: { value: this.rt.depthTexture }, uNear: { value: 0.1 }, uFar: { value: 660 } };
    this.shade = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...u, uP: { value: new T.Vector2() }, uPx: { value: new T.Vector2() } }, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform vec2 uP, uPx; ${DEPTH}
      vec3 at(vec2 p){ float z = zAt(p); return vec3((p*2.-1.) * uP * z, -z); }
      void main(){ vec3 p = at(vUv); float z = -p.z; if (z > 150.) { gl_FragColor = vec4(1., z, 0., 1.); return; }
        vec3 r = at(vUv+vec2(uPx.x,0.)), l = at(vUv-vec2(uPx.x,0.)), t = at(vUv+vec2(0.,uPx.y)), b = at(vUv-vec2(0.,uPx.y));
        vec3 dx = abs(r.z-p.z) < abs(l.z-p.z) ? r-p : p-l, dy = abs(t.z-p.z) < abs(b.z-p.z) ? t-p : p-b, n = normalize(cross(dx, dy));
        float R = mix(.75, 2.6, smoothstep(6., 60., z)), a0 = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))*6.2832, s = 0.; vec2 k = min(vec2(R/(z*uP.x), R/(z*uP.y)) * .5, vec2(.09, .09*uP.x/uP.y)), dir = vec2(cos(a0), sin(a0)); mat2 rot = mat2(-0.73736888, 0.67549029, -0.67549029, -0.73736888);
        for (int i = 0; i < 8; i++) { float f = (float(i)+.5)/8.; dir = rot * dir; vec3 v = at(vUv + dir*k*f) - p; float d = length(v); s += max(0., dot(v,n)/max(d,.001) - .12 - z*.0012) * smoothstep(R*1.5, R*.2, d); }
        gl_FragColor = vec4(clamp(1. - s/8.*2.3, 0., 1.), z, 0., 1.); }` });
    this.out = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...u, tC: { value: this.rt.texture }, tA: { value: this.ao.texture }, uPx: { value: new T.Vector2() }, uFog: { value: 200 }, uSoft: { value: 1 } }, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform sampler2D tC, tA; uniform vec2 uPx; uniform float uFog, uSoft; ${DEPTH}
      void main(){ float z = zAt(vUv), s = 0., w = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 q = texture2D(tA, vUv + vec2(x,y)*uPx*2.).rg; float k = 1./(.02 + abs(q.g-z)/z*8.); s += q.r*k; w += k; }
        float ao = mix(s/w, 1., smoothstep(uFog*.25, uFog*.7, z)), far = smoothstep(48., 150., z) * step(z, 560.) * uSoft;
        vec3 c = texture2D(tC, vUv).rgb; if (far > .02) { vec3 m = c; float n = 1.; for (int i = 0; i < 8; i++) { float a = float(i)*.7854 + .3; vec2 q = vUv + vec2(cos(a),sin(a))*uPx*far*2.8; if (zAt(q) > 40.) { m += textureLod(tC, q, far).rgb; n += 1.; } } c = m/n; }
        c *= mix(vec3(ao*ao*.55 + ao*.45), vec3(1.), ao*.1) * mix(vec3(.93,.96,1.06), vec3(1.), ao);
        vec3 b = (textureLod(tC, vUv, 3.).rgb + textureLod(tC, vUv, 4.5).rgb + textureLod(tC, vUv, 6.).rgb) / 3.; c += max(b - .95, 0.) * .16;
        vec2 v = vUv - .5; c *= 1. - dot(v,v)*.42; gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.plain = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tC: { value: this.rt.texture } }, vertexShader: VS, fragmentShader: `varying vec2 vUv; uniform sampler2D tC; void main(){ vec2 v = vUv - .5; gl_FragColor = vec4(textureLod(tC, vUv, 0.).rgb * (1. - dot(v,v)*.42), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.out); this.quad.frustumCulled = false; this.s.add(this.quad);
  }
  size() { const v = this.r.getDrawingBufferSize(this.sz); this.rt.setSize(v.x, v.y); this.ao.setSize(Math.ceil(v.x / 2), Math.ceil(v.y / 2)); this.out.uniforms.uPx.value.set(1 / v.x, 1 / v.y); this.shade.uniforms.uPx.value.set(1 / v.x, 1 / v.y); }
  render(scene: T.Scene, cam: T.PerspectiveCamera, soft: number) {
    const r = this.r; if (this.rt.texture.generateMipmaps !== this.on) this.rt.texture.generateMipmaps = this.on; if (!this.on) { r.setRenderTarget(this.rt); r.render(scene, cam); this.quad.material = this.plain; r.setRenderTarget(null); r.render(this.s, this.c); return; }
    const t = Math.tan((cam.fov * Math.PI) / 360); this.shade.uniforms.uP.value.set(t * cam.aspect, t); this.out.uniforms.uFog.value = (scene.fog as T.Fog).far; this.out.uniforms.uSoft.value = soft;
    r.setRenderTarget(this.rt); r.render(scene, cam); this.quad.material = this.shade; r.setRenderTarget(this.ao); r.render(this.s, this.c); this.quad.material = this.out; r.setRenderTarget(null); r.render(this.s, this.c);
  }
  /** Shaders are built for the target they draw into, so warm them up against the right one. */
  async ready(root: T.Object3D, cam: T.Camera, scene: T.Scene) {
    const r = this.r, keep = this.quad.material, all: Promise<unknown>[] = []; r.setRenderTarget(this.rt); all.push(r.compileAsync(root, cam, scene)); r.setRenderTarget(null);
    if (root === scene) for (const m of [this.shade, this.plain, this.out]) { this.quad.material = m; all.push(r.compileAsync(this.s, this.c)); } this.quad.material = keep;
    await Promise.race([Promise.all(all), new Promise((ok) => setTimeout(ok, 6000))]);
  }
}
