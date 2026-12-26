// Что в какой модели является какой деталью, что удаляется и что закрашивается.
// Координаты в classify — уже после cfg.fix (м, +Z вперёд, +X влево), но до центрирования.

import { above, below, range, side } from './slice.mjs';

export const cars = ({ wheelName, mid }) => [
  {
    src: 'models/duke_69_-_low_poly_model.glb', out: 'car1.glb', tex: 1024,
    // Исходник смотрит вдоль +X
    fix: [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1],
    ratio: (part) => (part.startsWith('wheel') ? 0.8 : 1),
    classify: ({ name, box }) => {
      if (/Badges|Numberplate/.test(name)) return null;
      if (/Trunkdoor/.test(name)) return 'trunk';
      if (/Hood/.test(name)) return 'hood';
      if (/Bumper_Front/.test(name)) return 'bumper_front';
      if (/Bumper_Rear/.test(name)) return 'bumper_rear';
      if (/Steering/.test(name)) return 'steering_wheel';
      if (/Whell/.test(name)) return wheelName(box);
      // Зеркала — мелкие отдельные куски сетки, выступающие за борт
      return { split: (i) => { const x = Math.min(Math.abs(i.min[0]), Math.abs(i.max[0])); return x > 0.82 && i.min[1] > 0.85 && i.max[2] - i.min[2] < 0.14 && i.min[2] > 0 ? (i.min[0] > 0 ? 'mirror_l' : 'mirror_r') : 'body'; } };
    },
    // Надписи на боковине шины и на панели
    paint: { 8: [{ ring: [0.415, 0.58, 0.285, 0.375], color: [20, 20, 20] }] },
    matName: (n) => ({ Duke69_bodymat: 'paint', UCB_Lights_and_Glass_Transperent: 'glass', UCB_Interiors_2: 'interior', UCB_Lights_and_Glass: 'lights' }[n]),
  },
  {
    src: 'models/1986_bmw_e30_fl_lp (1).glb', out: 'car2.glb', tex: 1024,
    only: (n) => { const i = +n.split('_')[1]; return n.startsWith('Object_') && i > 5 && i < 86; },
    ratio: (part) => (part.startsWith('wheel') ? 0.42 : part === 'body' ? 0.72 : 0.9),
    fix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -2, 0, 0, 1],
    unsteer: true,
    classify: ({ name, mat, box }) => {
      if (['Emblem', 'Plate'].includes(mat)) return null;
      const n = +name.split('_')[1];
      if ([75, 78].includes(n)) return null; // рамки номеров
      const door = (s) => ({ tri: (c) => (c[1] > 0.84 && c[2] > 0.45 && Math.abs(c[0]) > 0.72 ? 'mirror_' : 'door_') + s });
      if ([11, 14].includes(n)) return door('l');
      if ([18, 21].includes(n)) return door('r');
      if (n === 12) return door('l');
      if (n === 19) return door('r');
      if (mat === 'Wheel') return wheelName(box);
      if (n === 39) return 'trunk';
      if (n === 44) return 'steering_wheel';
      if (n === 50) return 'hood';
      if (n === 67) return {
        split: (i) => {
          if (i.min[1] > 0.4 && i.max[1] < 0.56 && i.min[2] > 1.5) return 'bumper_front';
          if (i.min[1] > 0.4 && i.max[1] < 0.56 && i.max[2] < -1.5) return 'bumper_rear';
          if (i.min[2] > 1.8 && i.min[1] > 0.5 && i.tris.length / 3 > 1500) return 'grille_src';
          return 'body';
        },
      };
      return 'body';
    },
    // Фирменные «ноздри» вырезаны, вместо них простая решётка из горизонтальных планок
    post: ({ parts, subsetBy, addBox }) => {
      parts.set('body', [...parts.get('body'), ...parts.get('grille_src').map((p) => subsetBy(p, (c) => Math.abs(c[0]) > 0.15))]);
      parts.delete('grille_src');
      addBox('body', [-0.155, 0.555, 1.86], [0.155, 0.735, 1.89], [0.012, 0.012, 0.014], 'grille');
      for (let i = 0; i < 6; i++) addBox('body', [-0.155, 0.565 + i * 0.029, 1.89], [0.155, 0.577 + i * 0.029, 1.945], [0.05, 0.05, 0.055], 'grille');
    },
    matName: (n) => ({ Paint: 'paint', Glass: 'glass', Interior: 'interior', Lights_white: 'lights', Lights_red: 'taillights' }[n]),
  },
  {
    src: 'models/vw_scirocco_wide_body.glb', out: 'car3.glb', tex: 512, length: 4.35,
    ratio: (part) => (part.startsWith('wheel') ? 0.7 : 0.95),
    classify: ({ name, mat, box }) => {
      if (/Licenseplate|Apollo/.test(mat)) return null;
      const n = +name.split('_')[1];
      if ([60, 142].includes(n)) return null;
      if (/Alloy|Material\.020|^material$/.test(mat)) return wheelName(box);
      if (n === 32) return 'steering_wheel';
      if (n === 122) return 'bumper_front';
      if (n === 120) return 'bumper_rear';
      if (n === 112) return 'hood';
      if ([62, 114, 140].includes(n)) return 'trunk';
      if ([68, 46, 100].includes(n)) return 'mirror_r';
      if ([90, 48, 102].includes(n)) return 'mirror_l';
      if ([44, 74, 52, 50, 116].includes(n)) return 'door_l';
      if ([82, 108, 36, 34, 80].includes(n)) return 'door_r';
      // Рельефные значки спереди и сзади — отдельные куски сетки
      if (n === 10 || n === 92) return { split: (i) => (Math.abs(i.min[0] + i.max[0]) < 0.05 && i.max[0] - i.min[0] < 0.4 ? null : n === 92 ? 'trunk' : 'body') };
      return 'body';
    },
    paint: {
      1: [{ rect: [0, 0, 1, 1], color: [8, 8, 9] }],
      4: [{ rect: [0.38, 0.34, 0.7, 0.55], color: [5, 5, 6] }],
      6: [{ rect: [0.08, 0.1, 0.24, 0.24], color: [8, 8, 9] }, { rect: [0.76, 0.06, 0.92, 0.2], color: [8, 8, 9] }],
      9: [{ rect: [0, 0.8, 0.2, 1], color: [60, 60, 62] }, { ring: [0.5, 0.505, 0, 0.055], color: [60, 60, 62] }],
      10: [{ ring: [0.5, 0.5, 0.395, 0.47], color: [26, 26, 26] }],
    },
    matName: (n) => ({ Chocofur_Free_Car_02_Exterior_01: 'paint', Chocofur_Free_Car_02_Glass_01: 'glass', Interior: 'interior', lights_front: 'lights', lights_tail: 'taillights' }[n]),
  },
  ...solid({ wheelName }),
];

const X = 0, Y = 1, Z = 2, S = [1, -1];
/** Внутренности: видны через стёкла и на месте оторванных деталей. belt — подоконная линия, seat — z сидений, front/rear — z моторного отсека и багажника */
function guts(addBox, { w, belt, seat, front, rear, engine = true }) {
  const trim = [0.09, 0.09, 0.1], dark = [0.015, 0.015, 0.017], metal = [0.16, 0.165, 0.17];
  addBox('body', [-w, 0.2, seat - 0.75], [w, 0.3, seat + 1.15], trim, 'interior');
  addBox('body', [-w, 0.3, seat + 0.95], [w, belt - 0.06, seat + 1.15], trim, 'interior'); addBox('body', [-w, 0.3, seat - 0.85], [w, belt - 0.04, seat - 0.7], trim, 'interior');
  for (const s of S) { const a = Math.min(s * 0.12, s * 0.6), b = Math.max(s * 0.12, s * 0.6), m = (a + b) / 2; addBox('body', [a, 0.3, seat - 0.2], [b, 0.5, seat + 0.35], trim, 'interior'); addBox('body', [a + 0.02, 0.4, seat - 0.34], [b - 0.02, belt + 0.02, seat - 0.18], trim, 'interior'); addBox('body', [m - 0.12, belt + 0.03, seat - 0.32], [m + 0.12, belt + 0.16, seat - 0.22], trim, 'interior'); }
  addBox('body', [-0.58, 0.24, front[0]], [0.58, front[2], front[1]], dark, 'bay'); addBox('body', [-0.62, 0.26, rear[0]], [0.62, rear[2], rear[1]], dark, 'bay');
  if (engine) { addBox('body', [-0.24, front[2], front[0] + 0.12], [0.24, front[2] + 0.05, front[1] - 0.25], metal, 'motor'); for (const s of S) addBox('body', [s * 0.38 - 0.08, front[2], front[0] + 0.2], [s * 0.38 + 0.08, front[2] + 0.035, front[1] - 0.35], metal, 'motor'); }
}
/** Машины с неразделённым кузовом: детали вырезаются плоскостями. fix сразу переводит в метры и ставит на землю. */
const solid = ({ wheelName }) => [
  {
    src: 'models/audi_rs7.glb', out: 'car4.glb', tex: 512,
    fix: [0, 0, -1.225, 0, 0, 1.225, 0, 0, 1.225, 0, 0, 0, 0, 0.0123, -0.0123, 1],
    // В текстурах фар и фонарей вокруг них фотография машины со значком. В готовом car4.glb закрашено всё, кроме самих стёкол
    paint: { 0: [{ rect: [0.62, 0, 1, 0.575], color: [6, 6, 7] }, { rect: [0, 0, 1, 0.52], color: [12, 12, 13] }, { rect: [0, 0.78, 1, 1], color: [12, 12, 13] }, { rect: [0.74, 0, 1, 1], color: [12, 12, 13] }] },
    ratio: (part) => (part.startsWith('wheel') ? 0.6 : 1),
    classify: ({ name, mat }) => {
      if (/^(Circle|Plane\.006|Plane\.007)/.test(name)) return null; // эмблемы и надписи
      if (name.startsWith('Object_4')) return { split: (i) => wheelName(i) };
      if (['material', 'material_6', 'material_7'].includes(mat)) return { split: (i) => (i.min[1] > 0.88 && i.min[2] > 0.5 && i.max[2] < 0.8 && Math.min(Math.abs(i.min[0]), Math.abs(i.max[0])) > 0.7 ? (i.min[0] > 0 ? 'mirror_l' : 'mirror_r') : 'body') };
      return 'body';
    },
    post: ({ carve, addBox }) => {
      const lamps = ['material_11', 'Material.001', 'glaaa'], paint = ['material'], rest = ['material', '3.001', 'material_2', 'material_3', 'material_4', 'material_5', 'material_6', 'material_8', 'material_9', 'material_17'].filter((m) => !lamps.includes(m));
      for (const s of S) { const d = s > 0 ? 'door_l' : 'door_r'; carve('body', d, [side(s, 0.55), above(Y, 0.94), ...range(Z, -0.22, 0.75)], { mats: ['Glass.001'] }); carve('body', d, [side(s, 0.68), ...range(Y, 0.27, 0.965), ...range(Z, -0.12, 0.95)], { mats: paint }); }
      carve('body', 'hood', [...range(X, -0.8, 0.8), ...range(Z, 0.98, 2.27), (v) => v.p[1] - 0.73 - (2.05 - v.p[2]) * 0.14], { mats: paint });
      carve('body', 'trunk', [...range(X, -0.6, 0.6), below(Z, -2.02), above(Y, 0.64)], { mats: ['material', 'material_4', 'material_6'] });
      carve('body', 'bumper_front', [above(Z, 1.9), below(Y, 0.575)], { mats: paint }); carve('body', 'bumper_front', [above(Z, 1.88), below(Y, 0.72)], { mats: rest.slice(1) });
      carve('body', 'bumper_rear', [below(Z, -1.72), below(Y, 0.62)], { mats: rest });
      carve('body', 'top', [above(Y, 0.955), below(Z, 1.2)]);
      guts(addBox, { w: 0.76, belt: 0.95, seat: -0.2, front: [1.1, 2.05, 0.68], rear: [-2.1, -1.3, 0.66] });
    },
    matName: (n) => ({ material: 'paint', 'Glass.001': 'glass', material_11: 'taillights', 'Material.001': 'lights' }[n] ?? (n.startsWith('interior') ? 'interior' : undefined)),
  },
  {
    src: 'models/audi_r8.glb', out: 'car5.glb', tex: 512,
    fix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 7.43, 0.64, 0.02, 1],
    ratio: (part) => (part.startsWith('wheel') ? 0.55 : 0.5), simplify: ['trim', 'rim.002'],
    classify: ({ name, box }) => {
      if (/^Plane\.0(0[3-9]|1[0-4])/.test(name)) return wheelName(box);
      return { split: (i) => (Math.min(Math.abs(i.min[0]), Math.abs(i.max[0])) > 0.74 && i.min[2] > 0.55 && i.max[2] < 0.85 && i.min[1] > 0.7 ? (i.min[0] > 0 ? 'mirror_l' : 'mirror_r') : 'body') };
    },
    post: ({ carve, addBox }) => {
      const dark = ['trim', 'grill'];
      for (const s of S) { const d = s > 0 ? 'door_l' : 'door_r'; carve('body', d, [side(s, 0.55), above(Y, 0.82), ...range(Z, -0.38, 0.85)], { mats: ['windows'] }); carve('body', d, [side(s, 0.66), ...range(Y, 0.23, 0.88), ...range(Z, -0.4, 0.88)], { mats: ['body'] }); }
      carve('body', 'hood', [...range(X, -0.78, 0.78), ...range(Z, 0.92, 2.14), (v) => v.p[1] - 0.6 - (2.1 - v.p[2]) * 0.17], { mats: ['body'] });
      carve('body', 'trunk', [...range(X, -0.56, 0.56), below(Z, -0.6), above(Y, 0.84)], { mats: ['rearGlass', ...dark] }); carve('body', 'trunk', [below(Z, -1.6), above(Y, 0.83)], { mats: ['trim'] });
      carve('body', 'bumper_front', [above(Z, 1.7), below(Y, 0.52)], { mats: ['body', ...dark] }); carve('body', 'bumper_front', [above(Z, 1.7), below(Y, 0.62), ...range(X, -0.42, 0.42)], { mats: dark });
      carve('body', 'bumper_rear', [below(Z, -1.78), below(Y, 0.52)], { mats: ['body', 'chrome', ...dark] });
      carve('body', 'top', [above(Y, 0.87), below(Z, 1.25), above(Z, -1.6)]);
      guts(addBox, { w: 0.76, belt: 0.86, seat: 0.05, front: [1.2, 1.9, 0.5], rear: [-1.95, -1, 0.6], engine: false });
    },
    matName: (n) => ({ body: 'paint', windows: 'glass', rearGlass: 'glass', material: 'lights', headlight: 'lights', rearlight: 'taillights', brakelight: 'taillights' }[n] ?? (n.startsWith('interior') ? 'interior' : undefined)),
  },
];

const T = (name, body, id, wheels) => ({
  src: 'traffic models/generic_passenger_car_pack.glb', out: `traffic/${name}.glb`, tex: 512, frame: `${body}`, neutral: `Body_${id}`,
  only: (n) => n.startsWith(body + '_') || wheels.test(n),
  ratio: (part) => (part.startsWith('wheel') ? 0.55 : 0.8),
  classify: ({ name: n, mat, box }) => {
    if (n.startsWith(body + '_')) return 'body';
    return mat === wheels.mat || mat === `Body_${id}` ? wheelName2(box) : null;
  },
  matName: (n) => (n.startsWith('Body') ? 'paint' : n.startsWith('Glass') ? 'glass' : n.startsWith('Optics') ? 'lights' : 'wheel'),
});
let wheelName2;
const w = (re, mat) => Object.assign(re, { mat });
export const traffic = ({ wheelName }) => {
  wheelName2 = wheelName;
  return [
    T('sedan', 'Sedan Body', 5, w(/^Wheel_A/, 'Wheel_4')),
    T('hatchback', 'Hatchback Body', 1, w(/^Wheel_B/, 'Wheek')),
    T('wagon', 'Wagon Body', 8, w(/^Wheel_A/, 'Wheel_7')),
    T('minivan', 'minivan body', 2, w(/^Wheel_D/, 'Wheel_1')),
    T('pickup', 'Pickup Body', 4, w(/^Wheel_E/, 'Wheel_3')),
    T('suv', 'SUV Body', 7, w(/^Wheel_E/, 'Wheel_6')),
  ];
};
