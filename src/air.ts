import * as THREE from 'three';

// Воздух: вблизи дымка общего цвета, а на краю видимости предметы растворяются в том небе и тех горах, что за ними.
// Поэтому край мира не виден: нет ни серой стены, ни белых силуэтов на фоне гор.
export const airCube: { value: THREE.Texture | null } = { value: null };
const C = THREE.ShaderChunk;
C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vAir;');
C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vAir = ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz;');
C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vAir; uniform samplerCube airCube;');
// Дымка набирается не сразу: ближние деревья и дома остаются чёткими
C.fog_fragment = C.fog_fragment.replace('float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );', 'float fogFactor = pow( smoothstep( fogNear, fogFar, vFogDepth ), 1.7 );')
  .replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `vec3 air = fogColor; if ( fogFactor > .15 ) { air = textureLod( airCube, vAir, 0. ).rgb;
	#ifdef TONE_MAPPING
		air = toneMapping( air );
	#endif
	air = mix( fogColor, linearToOutputTexel( vec4( air, 1. ) ).rgb, smoothstep( .15, .9, fogFactor ) ); }
	gl_FragColor.rgb = mix( gl_FragColor.rgb, air, fogFactor );`);

// Картинка неба нужна каждому материалу, в том числе со своими вставками в шейдер
type Hook = THREE.Material['onBeforeCompile'];
const hooks = new WeakMap<THREE.Material, Hook>(), plain: Hook = (s) => { s.uniforms.airCube = airCube; };
Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', {
  configurable: true, get(this: THREE.Material) { return hooks.get(this) ?? plain; },
  set(this: THREE.Material, f: Hook) { const g: Hook = (s, r) => { s.uniforms.airCube = airCube; f.call(this, s, r); }; g.toString = () => f.toString(); hooks.set(this, g); },
});
