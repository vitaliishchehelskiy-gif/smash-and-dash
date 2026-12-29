import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
/** Затенение в углах и у земли по буферу глубины, в половинном разрешении */
class Ao extends Pass {
  rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  private cam: THREE.PerspectiveCamera; private mat: THREE.ShaderMaterial; private quad: FullScreenQuad; /** глубина последнего кадра */ depth: { value: THREE.Texture | null } = { value: null };
  constructor(cam: THREE.PerspectiveCamera) {
    super(); this.cam = cam; this.needsSwap = false;
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { d: { value: null }, inv: { value: new THREE.Matrix4() }, res: { value: new THREE.Vector2() }, foc: { value: 1 } }, vertexShader: VS,
      fragmentShader: `uniform highp sampler2D d; uniform mat4 inv; uniform vec2 res; uniform float foc; varying vec2 u;
        vec3 P(vec2 q){ vec4 p=inv*vec4(vec3(q,texture2D(d,q).r)*2.-1.,1.); return p.xyz/p.w; }
        void main(){ vec3 p=P(u); float z=-p.z; if(z>85.){ gl_FragColor=vec4(1.,z,0.,1.); return; }
          vec2 e=1./res; vec3 l=P(u-vec2(e.x,0.)), r=P(u+vec2(e.x,0.)), b=P(u-vec2(0.,e.y)), t=P(u+vec2(0.,e.y));
          vec3 dx=abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p, dy=abs(b.z-p.z)<abs(t.z-p.z)?p-b:t-p, n=normalize(cross(dx,dy));
          float R=mix(.35,1.3,smoothstep(1.,9.,z)), rad=min(R*foc/z, .16), m=mod(floor(gl_FragCoord.x),4.), m4=mod(floor(gl_FragCoord.y),4.), a=6.2832*mod((m+m4*4.)*7.,16.)/16., s=0.;
          for(int i=0;i<9;i++){ float k=(float(i)+.5)/9., g=a+float(i)*2.4; vec3 v=P(u+vec2(cos(g)*res.y/res.x,sin(g))*rad*k)-p; float q=dot(v,v); s+=max(0.,dot(v,n)-.012*z*.35-.01)*max(0.,1.-q/(R*R*2.))/(q+.02*R); }
          float o=max(0.,1.-s*R*.3); gl_FragColor=vec4(mix(o,1.,smoothstep(55.,85.,z)),z,0.,1.); }` });
    this.quad = new FullScreenQuad(this.mat);
  }
  setSize(w: number, h: number) { this.rt.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  render(r: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) { const k = this.mat.uniforms; k.d.value = this.depth.value = read.depthTexture; k.inv.value.copy(this.cam.projectionMatrixInverse); k.res.value.set(this.rt.width, this.rt.height); k.foc.value = this.cam.projectionMatrix.elements[5] / 2; r.setRenderTarget(this.rt); this.quad.render(r); }
}

/** Высокое качество: затенение углов, свечение ярких мест, смаз по краям на скорости, плёночная цветокоррекция. */
export class Post {
  private c: EffectComposer; private grade: ShaderPass; private bloom: UnrealBloomPass; private ao: Ao; private t = 0;
  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    this.c = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2, depthTexture: new THREE.DepthTexture(4, 4) }));
    this.c.addPass(new RenderPass(scene, cam)); this.ao = new Ao(cam); this.c.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.7, 1.6); this.c.addPass(this.bloom);
    // Свечение не трогает альфу: в ней плотность дыма
    const bm = this.bloom.blendMaterial; bm.blending = THREE.CustomBlending; bm.blendSrc = THREE.SrcAlphaFactor; bm.blendDst = THREE.OneFactor; bm.blendSrcAlpha = THREE.ZeroFactor; bm.blendDstAlpha = THREE.OneFactor;
    this.grade = new ShaderPass(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, blur: { value: 0 }, ao: { value: this.ao.rt.texture }, px: { value: new THREE.Vector2() }, t: { value: 0 }, focus: { value: 0 }, depth: { value: null } }, vertexShader: VS,
      fragmentShader: `uniform sampler2D tDiffuse, ao; uniform highp sampler2D depth; uniform float blur, t, focus; uniform vec2 px; varying vec2 u;
        float Z(vec2 q){ return 54./(900.-899.94*texture2D(depth,q).r); }
        float coc(float z){ return min(1., max(0.,abs(z-focus)-2.6)/z*1.3); }
        float occ(){ vec2 c=texture2D(ao,u).rg; float s=c.r*1e-3, w=1e-3; for(int i=0;i<16;i++){ vec2 o=vec2(float(i%4)-1.5,float(i/4)-1.5); vec2 q=texture2D(ao,u+o*px).rg; float k=max(0.,1.-abs(q.g-c.g)/(.04*c.g+.05)); s+=q.r*k; w+=k; } return s/w; }
        void main(){ vec2 d=u-vec2(.5,.52); float r=dot(d,d); vec4 px4=texture2D(tDiffuse,u); vec3 c=px4.rgb;
          if(blur>.01){ vec2 st=d*blur*smoothstep(.03,.4,r)*.035; for(int i=1;i<6;i++) c+=texture2D(tDiffuse,u-st*float(i)).rgb; c/=6.; }
          if(focus>0.){ float z=Z(u), R=coc(z), w=1.; if(R>.03) for(int i=0;i<56;i++){ float k=sqrt((float(i)+.5)/56.), a=float(i)*2.39996; vec2 o=u+vec2(cos(a)*px.x/px.y,sin(a))*k*R*.012; float zi=Z(o), m=zi<z-1.?smoothstep(-.1,.05,coc(zi)-k*R):1.; c+=texture2D(tDiffuse,o).rgb*m; w+=m; } c/=w; } // фоторежим: резкость на машине
          float o=mix(1.,occ(),pow(clamp(px4.a,0.,1.),2.5)), y=dot(c,vec3(.3,.59,.11)); c*=mix(mix(o,1.,.25)*mix(vec3(.94,.97,1.),vec3(1.),o),vec3(1.),smoothstep(1.2,3.,y));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          c=gl_FragColor.rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.02);
          c*=mix(vec3(.96,1.,1.04),vec3(1.012,1.,.982),smoothstep(.1,.75,l)); c*=1.-r*.3;
          c+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.014;
          gl_FragColor=vec4(c,1.); }`,
    }));
    this.c.addPass(this.grade); this.grade.uniforms.ao.value = this.ao.rt.texture; this.grade.uniforms.depth = this.ao.depth;
  }
  size(w: number, h: number, pr: number) { this.c.setPixelRatio(pr); this.c.setSize(w, h); this.bloom.setSize((w * pr) / 2, (h * pr) / 2); this.grade.uniforms.px.value.set(1 / this.ao.rt.width, 1 / this.ao.rt.height); }
  /** focus — до чего метров резко; 0 — резко всё */
  render(dt: number, blur: number, focus = 0) { this.t = (this.t + 1) % 60; this.grade.uniforms.focus.value = focus; this.grade.uniforms.t.value = this.t; this.grade.uniforms.blur.value = blur; this.c.render(dt); }
}
