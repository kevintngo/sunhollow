export const BAR = 30

const whole = (isle, from = 20, more = {}) => ({ isle, bars: 1, x: 0, y: 5, half: 19, from, ...more })
const near = (isle, x, y, half, from = 20, more = {}) => ({ name: `${isle} close`, isle, bars: 1, x, y, half, from, ...more })
const TRIM = [0, 2, 0, 1]

export const shots = [
  whole('grove', 20, { y: 5.5, half: 20 }),
  near('grove', 4.5, 3, 9, 20),

  whole('commons', 30, { y: 7, half: 20 }),
  near('commons', -1, 1, 8, 30),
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
  near('makers', 0.5, 8.5, 11, 0),

  whole('farm', 20, { y: 5, half: 19.5 }),
  near('sakura', -3, 5, 12, 20),
  near('altiplano', -1, 5, 13, 0),
  near('oasis', -1, 6.5, 12.5, 20),
  near('gorge', 2.5, 6, 12, 20),

  { name: 'everything', bars: 2, trim: TRIM, from: 40 }
]
