import * as THREE from 'three';

// Воздух: вблизи дымка общего цвета, а на краю видимости предметы растворяются в том небе и тех горах, что за ними.
// Поэтому край мира не виден: нет ни серой стены, ни белых силуэтов на фоне гор.
export const airCube: { value: THREE.Texture | null } = { value: null };
/** Чёткое отражение для машин: небо вместе с деревьями или домами вокруг дороги */
export const shineCube: { value: THREE.Texture | null } = { value: null };
const C = THREE.ShaderChunk;
// Цвет плёнки прямо в материалах, поэтому он есть на любой графике, даже там, где кадр не обрабатывается целиком: сочнее, света теплее, тени прохладнее, контраст мягкой волной.
// Сама кривая — короткая замена ACES без двух матриц: считается быстрее
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
	color *= toneMappingExposure * .86; color = saturate( color * ( 2.51 * color + .03 ) / ( color * ( 2.43 * color + .59 ) + .14 ) );
	float l = dot( color, vec3( .2126, .7152, .0722 ) ); color = max( mix( vec3( l ), color, 1.05 ), 0. ) * mix( vec3( .96, .99, 1.05 ), vec3( 1.03, 1.005, .96 ), smoothstep( .02, .4, l ) );
	vec3 s = sqrt( saturate( color ) ); s = mix( s, s * s * ( 3. - 2. * s ), .24 ); return s * s;
}`);
// Обычное отражение хранится размытым, и лак с хромом выглядят молочными. Гладкие детали машин берут его из чёткого куба
C.envmap_physical_pars_fragment = C.envmap_physical_pars_fragment.replace('	vec3 getIBLRadiance(', `	#ifdef CRISP
	uniform samplerCube shineCube;
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		vec3 r = transformDirectionByInverseViewMatrix( normalize( mix( reflect( - viewDir, normal ), normal, pow4( roughness ) ) ), viewMatrix );
		vec3 sharp = texture( shineCube, r, roughness * 12. ).rgb; float k = smoothstep( .2, .45, roughness );
		if ( k > 0. ) sharp = mix( sharp, textureLod( envMap, envMapRotation * r, roughnessToMip( roughness ) ).rgb, k );
		return sharp * envMapIntensity;
	}
	#else
	vec3 getIBLRadiance(`).replace('	#ifdef USE_RETROREFLECTION', '	#endif\n	#ifdef USE_RETROREFLECTION');
/** Переводит материал на чёткие отражения */
export const crisp = <M extends THREE.Material>(m: M): M => { m.defines = { ...m.defines, CRISP: '' }; return m; };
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

// Край тени: четыре точки ровной сеткой вместо пяти случайных. Нет ряби на границе, считается быстрее. У края карты теней тень сходит на нет, а не обрывается
const SH = C.shadowmap_pars_fragment, from = SH.indexOf('// Use IGN to rotate sampling pattern per pixel'), to = SH.indexOf(') * 0.2;', from);
if (from > 0 && to > 0) C.shadowmap_pars_fragment = SH.slice(0, from) + `vec4 o = vec4( radius, - radius ) * .5; vec2 edge = abs( shadowCoord.xy - .5 );
				shadow = ( texture( shadowMap, vec3( shadowCoord.xy + o.xy, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy + o.zy, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + o.xw, shadowCoord.z ) ) + texture( shadowMap, vec3( shadowCoord.xy + o.zw, shadowCoord.z ) ) ) * .25;
				shadow = mix( shadow, 1., smoothstep( .43, .5, max( edge.x, edge.y ) ) );` + SH.slice(to + 8);

// Картинка неба нужна каждому материалу, в том числе со своими вставками в шейдер
type Hook = THREE.Material['onBeforeCompile'];
/** Материал без своих вставок в шейдер */
export const bare = (m: THREE.Material) => !hooks.has(m);
const hooks = new WeakMap<THREE.Material, Hook>(), plain: Hook = (s) => { s.uniforms.airCube = airCube; s.uniforms.shineCube = shineCube; };
Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', {
  configurable: true, get(this: THREE.Material) { return hooks.get(this) ?? plain; },
  set(this: THREE.Material, f: Hook) { const g: Hook = (s, r) => { s.uniforms.airCube = airCube; s.uniforms.shineCube = shineCube; f.call(this, s, r); }; g.toString = () => f.toString(); hooks.set(this, g); },
});

/** Очередь рисования: своя машина (−1), предметы (0), земля, листва (1), небо. Закрытое ближними предметами видеочип потом не считает */
export const GROUND = 0.5;
/** Своя машина рисуется первой: она закрывает больше всего */
export const ahead = (root: THREE.Object3D) => root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.renderOrder && ![m.material].flat().some((a) => a.transparent)) m.renderOrder = -1; });
/** Небо последним и только там, где его видно. Само three рисует его первым на весь экран */
export function skyBox() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { airCube }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }',
    fragmentShader: 'uniform samplerCube airCube; varying vec3 d;\nvoid main(){ gl_FragColor = textureCube(airCube, d);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  m.frustumCulled = false; m.renderOrder = 2; m.onBeforeRender = (_r, _s, cam) => { m.matrixWorld.copyPosition(cam.matrixWorld); }; return m;
}
