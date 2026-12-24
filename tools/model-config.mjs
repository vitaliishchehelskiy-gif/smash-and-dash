// Что в какой модели является какой деталью, что удаляется и что закрашивается.
// Координаты в classify — уже после cfg.fix (м, +Z вперёд, +X влево), но до центрирования.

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
