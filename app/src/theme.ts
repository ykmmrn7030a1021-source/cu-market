// 銅建値アプリ（銅色）と見分けがつくよう、こちらは濃紺＋銅色にしています
export const T = {
  bg: '#F2F4F7',
  card: '#FFFFFF',
  text: '#16202B',
  sub: '#66717E',
  line: '#E3E7EC',
  hero: '#17324D',
  heroSoft: '#C9D6E3',
  copper: '#D08452',
  copperDeep: '#A65A2E',
  up: '#D0312D',
  down: '#1F5FBF',
  upBg: '#FDECEB',
  downBg: '#E9F0FB',
} as const;

export const changeColor = (c: number | null) =>
  c === null || c === 0 ? T.sub : c > 0 ? T.up : T.down;
export const changeBg = (c: number | null) =>
  c === null || c === 0 ? T.line : c > 0 ? T.upBg : T.downBg;
