// ВРЕМЯ СУТОК И ПОГОДА. Свет запечён раздельно: канал 0 — прямые лучи солнца или луны, канал 9 — рассеянный свет неба. Здесь только их цвет и сила, туман, осадки, экспозиция.
const mul = (a, k) => a.map(v => v * k), mulc = (a, b) => a.map((v, i) => v * b[i]);
export const TIMES = { day: 'День', evening: 'Вечер', night: 'Ночь' }, WEATHERS = { clear: 'Ясно', rain: 'Дождь', fog: 'Туман', sand: 'Песчаная буря' };
const MOON = [.397, .521, .775];   // цвет луны, линейный: ночь по умолчанию выглядит как раньше
const T = {
  day: { hour: [13, 8, 41], sun: [60, 54, 45], sky: [120, 150, 200], zen: [.8, 1.6, 3.5], hor: [5.0, 5.8, 6.4], disc: 260, exp: [.008, 7.2], beam: .38, lamps: 0, stars: 0, k: 6, tint: [1, 1, 1] },
  evening: { hour: [19, 22, 6], sun: [7.2, 3.6, 1.45], sky: [9, 8, 11.5], zen: [.060, .080, .18], hor: [.80, .41, .24], disc: 12, exp: [.08, 6.2], beam: .85, lamps: 1, stars: .12, k: .30, tint: [1.08, .94, .92] },
  night: { hour: [2, 47, 13], sun: MOON, sky: MOON, zen: [.005, .007, .013], hor: [.022, .021, .022], disc: 0, exp: [.45, 5.6], beam: 1, lamps: 1, stars: 1, k: .0155, tint: [.86, .94, 1.14] },
};
// Пасмурная погода: солнца нет, небо ровное. Значения для дня, вечер и ночь темнее в k раз
const W = {
  rain: { sky: [13, 14.4, 16], zen: [.34, .38, .43], hor: [.52, .57, .62], cloud: 1, fog: .0125, fogC: [.29, .325, .36], far: 26, wet: 1, wind: 1.1, vol: 1.3 },
  fog: { sky: [18, 19, 20], zen: [.72, .76, .80], hor: [.80, .84, .87], cloud: 1, fog: .115, fogC: [.56, .59, .615], far: 16, wet: .35, wind: .5, vol: 2.2 },
  sand: { sky: [17, 10.8, 5], zen: [.62, .36, .15], hor: [.78, .47, .20], cloud: 1, fog: .15, fogC: [.52, .315, .135], far: 11, wet: 0, wind: 2.6, vol: 1.8, sand: 1 },
};
export function environment(time, weather) {
  const t = T[time] ?? T.night, w = W[weather]; const e = { time, weather, hour: t.hour, sun: t.sun, sky: t.sky, zen: t.zen, hor: t.hor, disc: t.disc, exp: t.exp, beam: t.beam, lamps: t.lamps, stars: t.stars, cloud: time === 'night' ? .8 : .35, fog: 0, fogC: [0, 0, 0], far: 40, wet: 0, wind: 1, vol: .8, rain: 0, sand: 0, day: time === 'day' ? 1 : time === 'evening' ? .35 : 0 }; e.street = { fog: .0125, c: time === 'night' ? [.0205, .0200, .0215] : mulc(t.hor, time === 'day' ? [.72, .80, .86] : [.8, .8, .9]) }; if (time === 'day') e.street.fog = .0052; else if (time === 'evening') e.street.fog = .0085;
  if (w) { const k = mul(t.tint, t.k); Object.assign(e, { sun: weather === 'fog' ? mul(t.sun, time === 'day' ? .30 : time === 'evening' ? .55 : .5) : [0, 0, 0],   // в тумане солнце просвечивает, лучи видны между деревьями
    sky: mulc(w.sky, k), zen: mulc(w.zen, k), hor: mulc(w.hor, k), disc: 0, stars: 0, cloud: w.cloud, fog: w.fog, fogC: mulc(w.fogC, k), far: w.far, wet: w.wet, wind: w.wind, vol: w.vol, rain: weather === 'rain' ? 1 : 0, sand: w.sand ?? 0 }); e.street = { fog: w.fog * .55, c: mulc(w.fogC, k) }; if (time !== 'day') e.lamps = 1; if (time === 'day' && weather === 'sand') e.lamps = 1; }
  // дымка в лучах солнца или луны: плотность и насколько быстро редеет с высотой
  e.mist = weather === 'fog' ? [time === 'day' ? .075 : .050, .045] : w ? [0, .1] : time === 'day' ? [.0022, .08] : time === 'evening' ? [.0130, .16] : [.0120, .20];
  return e;
}
