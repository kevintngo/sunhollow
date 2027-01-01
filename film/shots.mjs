export const BAR = 30

const whole = (isle, from = 20, more = {}) => ({ isle, bars: 1, x: 0, y: 5, half: 19, from, ...more })
const near = (isle, x, y, half, from = 20, more = {}) => ({ name: `${isle} close`, isle, bars: 1, x, y, half, from, ...more })
const unit = v => Math.min(1, Math.max(0, v))

const TRIM = [0, 2, 0, 1]
const lines = (k, p) => 0.2 + 0.22 * unit((k + 2 - 14 * p.far) / 24) + 0.14 * unit((k - 30 - 16 * p.far) / 30)
const colors = (k, p) => Math.max(lines(2 * BAR, p), 0.5 + 0.5 * unit((k + 2 - 18 * p.far) / 24))

export const shots = [
  { name: 'cover', bars: 1 / 3, trim: TRIM, from: 40 },
  whole('commons', 0, { name: 'commons draws itself', y: 7, half: 20, bars: 5 / 3, grow: k => 0.28 + 0.72 * k / 36 }),

  near('commons', -1, 1, 8, 30),
  near('commons', -2, 12, 8, 10, { name: 'commons tram' }),
  whole('courts', 20, { y: 5.5 }),
  near('courts', -3.5, -0.5, 6.5, 36),
  whole('tulip', 40, { y: 4, half: 18.5 }),
  near('tulip', 4, 2.5, 6.5, 50),
  whole('lido', 20, { y: 3, half: 18 }),
  near('lido', -3, 5, 8, 8),

  whole('dyeworks', 10, { y: 6.5, half: 20 }),
  near('vineyard', 0, 6, 9.5, 30),
  near('hillside', 1.5, 2.5, 10, 20),
  whole('carnival', 0, { y: 5.5 }),
  near('carnival', -5.5, 2, 7.5, 12),
  near('caldera', -2, 3, 12, 4),
  near('grove', 4.5, 3, 9, 20),
  near('makers', 0.5, 8.5, 11, 0),

  whole('savanna', 10, { y: 6, half: 19.5 }),
  near('savanna', -6, 2, 7, 10),
  near('altiplano', -1, 5, 13, 0),
  near('oasis', -1, 6.5, 12.5, 20),
  near('geyser', -1, 10, 13, 62),
  near('gorge', 2.5, 6, 12, 20),

  { name: 'everything', bars: 8, trim: TRIM, from: 0, grow: (k, p) => k < 2 * BAR ? lines(k, p) : colors(k - 2 * BAR, p) }
]
