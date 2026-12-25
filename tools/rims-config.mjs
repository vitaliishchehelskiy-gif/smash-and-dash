// Что брать из исходных файлов. role(узел, материал) -> роль материала или null (выбросить: шины, логотипы, подставки)
const pack = (id, a, look) => ({ id, src: 'alloy_wheel_rims_free', axis: 'y', look, role: (n) => (a.includes(+n.split('_')[1]) ? 'face' : null) });
export const RIMS = [
  pack('lace', [4, 5]), pack('cog', [7, 8, 9, 10], { face: 'gray' }), pack('wire', [12, 13, 14, 15]), pack('turbine', [17, 18]), pack('hauler', [20]), pack('rig', [22]), pack('dish', [24]), pack('eight', [26], { face: 'gray' }), pack('drops', [28, 29]), pack('six', [31, 32]), pack('star', [37, 38]), pack('twin', [40, 41, 42]),
  { id: 'fiver', src: 'spoon_sw388_lowhigh_poly', axis: 'z', look: { face: 'gray' }, role: (n) => (n === 'HighPolySpoon_Spoon_0' ? 'face' : null) },
  { id: 'classic', src: 'bbs_lm', axis: 'x', look: { face: 'gold' }, role: (n) => ({ Object_4: 'bolt', Object_5: 'face', Object_8: 'lip', Object_9: 'dark', Object_11: 'bolt' })[n] },
  { id: 'gt', src: 'rays_nismo_lmgt1', axis: 'x', look: { face: 'white' }, role: (n, m) => ({ lmgt1_lip: 'lip', lmgt1_black_lip: 'dark', lmgt1_metallic: 'bolt', lugs: 'dark', lmgt1_spokes: 'face', lmgt1_center: 'dark', lmgt1_bolts: 'bolt' })[m] },
  { id: 'track', src: 'free_racing_car_wheel_01', axis: 'z', look: { face: 'black' }, role: (n, m) => (m === 'WHEEL' ? 'face' : 'bolt') },
  { id: 'blade', src: 'advan_avs_model_5', axis: '-x', role: (n) => ({ Object_4: 'face', Object_5: 'bolt', Object_6: 'face' })[n] },
  { id: 'mesh', src: 'sevenk_xeno_wheel', axis: 'z', look: { face: 'gray' }, role: (n, m) => (m === 'Sevenk_Logo' ? null : /^Wheel Rim/.test(n) ? 'lip' : /Center_Dark/.test(n) ? 'face' : 'bolt') },
  { id: 'petal', src: 'rotiform_klu', axis: 'z', look: { face: 'black' }, role: (n) => ({ Object_2: 'face', Object_4: 'dark', Object_5: 'lip', Object_6: 'bolt', Object_7: 'face' })[n] },
];
