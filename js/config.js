// ЕДИНЫЙ ФАЙЛ НАСТРОЕК. Все величины в метрах, секундах, градусах, если не указано иное.
export const CONFIG = {
  mission: {
    enemiesMin: 6, enemiesMax: 8,        // сколько террористов в каждом запуске
    secondHostageChance: 0.7,            // шанс, что заложников двое
    pickup: 150,                         // через сколько секунд группа сама забирает сдавшихся, если их не связали
    date: null,                          // null = текущая дата на экране камеры
    unitName: 'BWC-07  АЛЬФА-2',
  },

  // Сложность: во сколько раз враг дольше реагирует, сильнее мажет и больнее бьёт
  difficulty: {
    easy:   { react: 1.9, error: 1.8, damage: 0.72, count: -1 },
    normal: { react: 1.35, error: 1.35, damage: 0.9, count: 0 },
    hard:   { react: 1.0, error: 1.0, damage: 1.0, count: 0 },
  },

  player: {
    radius: 0.27,
    standCam: 1.45, crouchCam: 0.92,     // высота нагрудной камеры
    standHeight: 1.8, crouchHeight: 1.22,
    walk: 2.15, fast: 3.7, crouch: 1.15, // м/с
    adsMul: 0.62, backMul: 0.8, woundedMul: 0.72,
    accel: 9.5, decel: 7.5,              // инерция: чем меньше, тем тяжелее тело
    crouchSpeed: 6.5,                    // скорость приседания (1/с)
    leanAngle: 15, leanOffset: 0.42, leanSpeed: 6.5,
    health: 100,
    mouse: 0.00165, adsMouseMul: 0.72, pitchLimit: 78,
    turnSmooth: 26,                      // сглаживание поворота (больше = резче)
  },

  camera: {
    fov: 74,                             // вертикальный угол рендера до искажения линзы
    gunFov: 58,                          // угол для оружия и рук: уже, чтобы приклад и кисти не вытягивались по краям
    adsZoom: 1.16,
    bobV: 0.017, bobH: 0.011, bobRoll: 0.32, bobPitch: 0.22,   // тряска от шагов
    fastMul: 1.75, stepJolt: 0.55,
    idleSway: 0.12, breathAmp: 0.0035,
    hitKick: 5.5,
  },

  weapons: {
    rifle: {
      name: 'Автомат', mag: 30, spareMags: 5, rpm: 760, modes: ['auto', 'semi'],
      damage: { head: 260, torso: 170, limb: 38 }, velocityRange: 80,   // корпус и голова: с одного попадания, рука и нога: ранение
      penetration: 1.0,                  // запас энергии пули на пробитие
      recoil: {                          // отдача
        pitch: 1.05, yaw: 0.38,          // градусы подброса и случайного увода за выстрел
        kickBack: 0.034, rise: 0.012,    // рывок оружия назад/вверх, м
        camera: 0.42,                    // доля отдачи, уходящая в камеру
        growth: 0.045, growthMax: 1.55,  // усиление в длинной очереди
        recover: 7.5,                    // скорость возврата ствола (1/с)
        firstShotMul: 0.8,
      },
      spread: { base: 0.12, ads: 0.05, move: 1.5, perShot: 0.17, max: 2.4, recover: 4.2, crouchMul: 0.75 }, // градусы
      reload: 2.06, reloadEmpty: 2.36, drawTime: 0.55, adsTime: 0.2,
      length: 0.62, loudness: 38,        // слышимость выстрела, м
      quiet: 13, magExt: 40,             // слышимость с глушителем и ёмкость увеличенного магазина
    },
    smg: {
      name: 'Пистолет-пулемёт', mag: 30, spareMags: 5, rpm: 900, modes: ['auto', 'semi'],
      damage: { head: 240, torso: 130, limb: 28 }, velocityRange: 40,
      penetration: 0.42,
      recoil: { pitch: 0.62, yaw: 0.34, kickBack: 0.02, rise: 0.007, camera: 0.36, growth: 0.03, growthMax: 1.4, recover: 9, firstShotMul: 0.85 },
      spread: { base: 0.2, ads: 0.1, move: 1.15, perShot: 0.13, max: 2.2, recover: 5, crouchMul: 0.75 },
      reload: 1.9, reloadEmpty: 2.05, drawTime: 0.42, adsTime: 0.15,
      length: 0.46, loudness: 31, quiet: 7.5, magExt: 40,
    },
    shotgun: {
      name: 'Дробовик', mag: 8, spareMags: 4, rpm: 190, modes: ['semi'],
      pellets: 9, choke: 1.35,           // дробины и разлёт, градусы
      damage: { head: 130, torso: 118, limb: 15 }, velocityRange: 25,   // за каждую дробину
      penetration: 0.42,
      recoil: { pitch: 4.4, yaw: 1.1, kickBack: 0.055, rise: 0.02, camera: 0.45, growth: 0.02, growthMax: 1.2, recover: 6.2, firstShotMul: 1 },
      spread: { base: 0.25, ads: 0.1, move: 0.9, perShot: 0.3, max: 1.8, recover: 4, crouchMul: 0.8 },
      reload: 2.35, reloadEmpty: 2.52, drawTime: 0.6, adsTime: 0.23,
      length: 0.66, loudness: 42, quiet: 17, magExt: 12,
    },
    sniper: {
      name: 'Снайперская винтовка', mag: 10, spareMags: 4, rpm: 200, modes: ['semi'],
      damage: { head: 400, torso: 320, limb: 72 }, velocityRange: 150,
      penetration: 2.3,                  // берёт и внутреннюю кирпичную стену
      recoil: { pitch: 3.1, yaw: 0.6, kickBack: 0.052, rise: 0.016, camera: 0.5, growth: 0.02, growthMax: 1.2, recover: 5.6, firstShotMul: 1 },
      spread: { base: 1.0, ads: 0.012, move: 2.6, perShot: 0.25, max: 3, recover: 2.6, crouchMul: 0.6 },
      reload: 2.32, reloadEmpty: 2.48, drawTime: 0.72, adsTime: 0.34,
      length: 0.72, loudness: 46, quiet: 19, magExt: 20,
    },
    knife: {
      name: 'Нож', melee: true, drawTime: 0.32, modes: [],
      slash: { head: 90, torso: 52, limb: 40 }, stab: { head: 200, torso: 96, limb: 55 },
      reach: 1.3, cone: 42,              // дальность, м, и половина угла удара, градусы
      backMul: 2.5,                      // удар в спину
      noise: 2.2,                        // слышимость удара, м
      takedown: { range: 1.45, cone: 62, behind: 100, noise: 1.7 },  // тихое снятие: дистанция, угол взгляда игрока, сектор за спиной врага, шум
    },
    pistol: {
      name: 'Пистолет', mag: 17, spareMags: 2, rpm: 420, modes: ['semi'],
      damage: { head: 240, torso: 132, limb: 34 }, velocityRange: 45,
      penetration: 0.45,
      recoil: { pitch: 2.3, yaw: 0.65, kickBack: 0.03, rise: 0.012, camera: 0.3, growth: 0.02, growthMax: 1.3, recover: 9, firstShotMul: 0.9 },
      spread: { base: 0.28, ads: 0.14, move: 1.9, perShot: 0.38, max: 2.8, recover: 5, crouchMul: 0.8 },
      reload: 1.85, reloadEmpty: 1.9, drawTime: 0.38, adsTime: 0.16,
      length: 0.3, loudness: 30, quiet: 7, magExt: 24,
    },
    handling: {
      lagYaw: 0.05, lagPitch: 0.04, lagMax: 5.5,   // отставание ствола от камеры
      lagStiff: 150, lagDamp: 17,
      breathAmp: 0.22, breathRate: 0.27,           // покачивание от дыхания, градусы и Гц
      adsBreathMul: 0.45, walkSway: 0.55,
      hold: 4.5, holdMul: 0.2,                     // задержка дыхания в прицеле на Shift, с, и во сколько раз спокойнее ствол
      restSway: 0.4, restRecoil: 0.62,             // упор на подоконник, стол или угол
      jam: 0.0016, jamHeat: 0.0009, rack: 0.95,    // вероятность осечки на выстрел, добавка от нагрева, устранение, с
      wallCheck: 0.72,                             // с какой дистанции ствол начинает упираться
    },
    minPenDamage: 34,                    // меньше этого урон после пробития не падает
  },

  // Гранаты. fuse: замедление после броска, с. Время горения и радиусы в секундах и метрах
  grenades: {
    frag:  { name: 'Осколочная', count: 2, fuse: 3.4, lethal: 2.6, reach: 9, damage: 210, holes: 26, loudness: 60 },
    flash: { name: 'Светошумовая', count: 2, fuse: 1.5, radius: 10, blind: 6.0, loudness: 48 },
    smoke: { name: 'Дымовая', count: 2, fuse: 1.1, burn: 13, life: 36, blobs: 26, loudness: 7 },
    speed: 12.5, soft: 5.4, lob: 0.17,   // бросок из-за головы, мягкий бросок снизу, м/с, и подъём над линией взгляда
    pull: 0.62, toss: 0.5, draw: 0.34,   // выдернуть чеку, бросить, достать, с
    bounce: 0.38, flee: 5.5,             // упругость отскока и с какого расстояния враги бегут от гранаты
  },

  // Лечение. Бинт закрывает раны, аптечка ещё и возвращает силы. Запас не показывается
  heal: { bandages: 3, kits: 1, bandage: 4.6, kit: 5.8, bandageHp: 22, kitHp: 65, walk: 0.42 },
  // Подавление: пули рядом мутят зрение и сбивают прицел
  suppress: { near: 1.4, add: 0.32, fade: 0.42, sway: 1.7, spread: 0.7, enemyNear: 1.3, enemyAdd: 0.34 },
  // Двери: сколько ударов держит запертая деревянная и железная, сколько пуль держит замок
  locks: { count: [2, 3], wood: [1, 3], metal: 5, metalChance: 0.5, lockHits: 3, leafHits: 26, breakOff: 0.55 },

  // Тактика: команда голосом, стяжки, камера под дверь
  tactics: {
    order: { range: 10, near: 6, cone: 62, pause: 1.7, noise: 9 },   // слышно и видно с расстояния, м; угол перед бойцом, градусы; пауза между криками, с
    obey: { base: 0.08, fear: 0.50, calm: 0.22, aimed: 0.16, stunned: 0.38, hurt: 0.22, alone: 0.14, friend: 0.09, close: 0.10, fighting: 0.24, again: 0.6 },   // из чего складывается решение сдаться
    feign: 0.30, feignWait: [0.7, 1.9], // доля притворщиков и сколько секунд нужно отвернуться, чтобы он схватил автомат
    tie: 3.3, reach: 1.7,               // связать, с, и с какого расстояния, м
    doorCam: { enter: 0.75, yaw: 1.2, pitch: 0.75 },
  },

  // Обвес: множители к характеристикам оружия
  attachments: {
    sight:  { iron: { ads: 0.9 }, dot: {}, mini: { ads: 1.03 }, holo: { ads: 1.04 }, scope: { ads: 1.32, zoom: 2.3 }, long: { ads: 1.45, zoom: 5 } },
    muzzle: { none: {}, brake: {}, comp: { recoil: 0.82, loud: 1.1, flash: 1.3 }, sup: { recoil: 0.92, quiet: true, flash: 0.1, ads: 1.1, draw: 1.1 } },
    grip:   { none: {}, vert: { recoil: 0.85, ads: 1.05 }, angled: { recoil: 0.94, ads: 0.88 } },
    laser:  { off: {}, red: { hip: 0.55 }, green: { hip: 0.55 } },
    mag:    { std: {}, ext: { mag: true, reload: 1.12, ads: 1.04 } },
    laserRange: 40,
  },

  // Лестницы и окна
  jump: {
    speed: 3.05, gravity: 9.8,           // толчок вверх, м/с: подъём около 47 см, в снаряжении больше не прыгнуть
    air: 0.10, pause: 0.32,              // управление в полёте и отдых между прыжками, с
    reach: 1.10, reachFast: 1.35,        // с какого расстояния хватается за препятствие, м
    low: 0.33, high: 1.42, depth: 0.95, drop: 1.4, // высота и глубина препятствий, через которые можно перелезть
    over: 0.92, onto: 1.12, twoHands: 0.98, // длительность, с; выше этой высоты нужны обе руки
    noise: 6, noiseQuiet: 2.2, noiseLand: 7, // слышимость, м
    hurtFrom: 5.6, hurt: 15,             // скорость удара о землю, с которой больно, и урон за каждый м/с
  },
  slide: { speed: 5.0, time: 0.78, from: 2.9, pause: 0.9, noise: 7.5 },   // подкат: Shift на бегу и присесть
  climb: {
    speed: 0.85, fast: 1.5, slide: 3.4,  // подъём, подъём с Shift, соскользнуть вниз с Ctrl, м/с
    mount: 0.65, peek: 0.55,             // сколько секунд берётся за лестницу и сколько держать W наверху, чтобы перелезть
    vaultSlow: 1.7, vaultFast: 1.05,
    noiseSlow: 1.7, noiseFast: 6,        // слышимость, м
    look: 1.45,                          // насколько можно оглянуться, радианы
  },

  // Сколько энергии пули съедает 1 метр материала (Infinity = не пробивается)
  materials: {
    concrete: { pen: Infinity, fx: 'dust', step: 'concrete' },
    brick:    { pen: 8, fx: 'dust', step: 'concrete' },
    drywall:  { pen: 2.2, fx: 'plaster', step: 'concrete' },
    wood:     { pen: 5.5, fx: 'wood', step: 'wood' },
    furniture:{ pen: 1.5, fx: 'wood', step: 'wood' },
    metal:    { pen: 30, fx: 'spark', step: 'metal' },
    fabric:   { pen: 0.9, fx: 'fabric', step: 'carpet' },
    glass:    { pen: 2, fx: 'glass', step: 'concrete' },
    tile:     { pen: Infinity, fx: 'dust', step: 'concrete' },
    dirt:     { pen: Infinity, fx: 'dirt', step: 'grass' },
    flesh:    { pen: 1.6, fx: 'blood', step: 'concrete' },
    paper:    { pen: 1, fx: 'paper', step: 'carpet' },          // мишени полигона
    steel:    { pen: Infinity, fx: 'spark', step: 'metal' },
  },

  damage: {
    playerTorsoMul: 0.9,                 // бронежилет игрока
    helmetChance: 0.6, helmetDamage: 72,  // каска игрока иногда спасает от попадания в голову
    enemyVestMul: 0.86,
    woundShake: 1.0, woundRecovery: 14,  // острая фаза ранения, секунд
    bleed: 0.34, bleedMax: 0.9,          // потеря здоровья в секунду от одной незакрытой раны и предел
    arm: { sway: 1.5, spread: 0.8, recoil: 0.5, reload: 0.35 }, leg: { slow: 0.42 },   // рана руки портит прицел, рана ноги замедляет
    scale: { playerFromEnemy: 0.85 },
  },

  ai: {
    anim: 'mixamo', looks: 'soldier',                     // кто противник: 'soldier' солдаты в форме, 'old' прежние террористы, 'mix' и те и другие
    fovDeg: 118, viewDist: 26, peripheralDeg: 190, peripheralDist: 3.2, nearDist: 4.5,   // nearDist: ближе этого настороженный враг слышит шаги за спиной (м)
   
    detect: {                            // скорость обнаружения (1 = секунда до тревоги)
      base: 1.15, near: 5, lit: 2.6, dark: 0.34, moving: 1.35, crouch: 0.65, beamSeen: 3.2,
      forget: 0.16, suspicious: 0.32,
    },
    reaction: [0.28, 0.62],              // от обнаружения до первого выстрела
    alertedReactionMul: 0.62,
    aimError: { start: 7.8, end: 1.9, settle: 1.7, close: 22, perMeter: 0.035, blinded: 3.6, moving: 1.5, suppressed: 2.4, hurt: 1.6 }, // градусы
    burst: [2, 5], burstPause: [0.32, 0.95], rpm: 600, magazine: 30, reloadTime: 2.4,
    damage: { head: 200, torso: 44, limb: 33 },
    health: 100,
    speeds: { patrol: 1.15, suspicious: 1.35, combat: 2.1, run: 3.5 },
    turn: { calm: 95, alert: 190, combat: 290 },   // предельная скорость разворота, градусов в секунду
    afterWall: 20,                       // потолок урона от пули врага, прошедшей дверь или мебель (стены она не пробивает)
    hearing: { wallLoss: 3.0, floorLoss: 4.5, stepWalk: 5.5, stepFast: 11, stepCrouch: 1.6, doorSlow: 5, doorFast: 16, reload: 5, casing: 3, impact: 9, glass: 14, floor: { wood: 1.15, carpet: 0.55, grass: 0.8, metal: 1.3 } },
    communicate: 11,                     // на каком расстоянии поднимают тревогу криком
    coverRadius: 7.5, coverTime: [1.1, 3.0], peekTime: [0.9, 2.0], suppressRadius: 0.9,
    retreatHealth: 52, courage: [0.15, 1.0],
    surrender: { base: 0.1, wounded: 0.22, alone: 0.16, flashed: 0.32, disarmed: 0.8, maxCourage: 0.45 },
    searchTime: [9, 17], holdTime: [4, 10],
  },

  flashlight: {
    intensity: 42, distance: 34, color: 0xe9f0ff,
    battery: 540, spares: 2, low: 0.16, swap: 1.9,   // заряд, с; запасных батарей; с какой доли начинает мигать; замена, с
    near: 0.30, bounce: 0.80, shadowMap: 1024, volumetric: 1.0,
  },

  // Дождь: капли на объективе, мокрые оружие и перчатки. Размер капель в долях высоты кадра
  rain: {
    lens: { fill: 7, dry: 15, rate: 2.8, drops: 38, size: [0.006, 0.030], blur: 0.0056 },   // намокает и сохнет, с; капель в секунду, сколько держится на стекле, размытие края: стекло не в фокусе
    gear: { fill: 14, dry: 38 },
    splash: 850,                         // брызг в секунду вокруг камеры
  },

  render: {
    sunShadows: true,          // тени людей и игрока в солнечную погоду
    mirror: .5, mirrorInside: true, mist: 1,   // отражения, отражения на полах в доме, лучи в дымке: меняет js/quality.js
    sunMap: { near: 4096, far: 3072 },   // неподвижные тени дома, забора и деревьев: точек на двор и на улицу
    shafts: 1,                 // сила лучей солнца из окон (0 выключает)
    maxPixelRatio: 1, minScale: 0.55, maxScale: 1.0, targetMs: 16.4,   // автоматическое разрешение ради 60 FPS
    msaa: 4, anisotropy: 6,
    ambientMin: 0.0006,
    exposure: { target: 0.17, min: 0.45, max: 8.0, upSpeed: 0.85, downSpeed: 2.8 },  // автоэкспозиция: вверх медленно, вниз быстро
  },

  bodycam: {
    barrel: 0.24, barrel2: 0.055,        // бочкообразное искажение
    chroma: 0.0026, vignette: 0.78, grain: 0.060, sharpen: 0.60,
    occlusion: 0.85,                     // затенение в углах и под предметами
    videoFps: 30,                        // с какой частотой меняются шум и сжатие, как у настоящей камеры
    compression: 0.45, motionBlur: 0.5, bloom: 0.5,
  },

  audio: {
    master: 0.9, gunReverb: 0.75, ringTime: 2.6, ringPerShot: 0.13,
    occlusionPerWall: 0.45,
  },
};

export const DEG = Math.PI / 180;
