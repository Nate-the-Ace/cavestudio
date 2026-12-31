// North arrows. Each is drawn in a square one unit high about its middle: true north is up, y runs down.
// `m` is magnetic north: {degrees, lines}, degrees east of true and the words under the arrow; or null.
const n2 = (v) => +v.toFixed(4), at = (r, a, cy = 0) => `${n2(Math.sin(a * Math.PI / 180) * r)} ${n2(cy - Math.cos(a * Math.PI / 180) * r)}`;
const line = (a, b, w, c) => `<path d="M${a}L${b}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`, area = (pts, fill, c, w = .012) => `<path d="M${pts.join('L')}Z" fill="${fill}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
const ring = (r, cy, w, c, fill = 'none') => `<circle cx="0" cy="${cy}" r="${r}" fill="${fill}" stroke="${c}" stroke-width="${w}"/>`;
const word = (s, y, size, c, x = 0, more = '') => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" fill="${c}" font-family="Georgia" ${more}>${s}</text>`;
const ticks = (r0, step, long, every, cy, w, c, turn = 0) => { let p = ''; for (let a = 0; a < 360; a += step) p += `M${at(r0, a + turn, cy)}L${at(r0 - (a % every ? long * .5 : long), a + turn, cy)}`; return `<path d="${p}" stroke="${c}" stroke-width="${w}" fill="none"/>`; };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** how much of the survey date is written under the angle */
export const DATES = [['', 'No date'], ['year', 'Year'], ['month', 'Month and year'], ['day', 'Full date']];
const when = (date, how) => { const [, y, m, d] = /^(\d{4})-(\d\d)-(\d\d)/.exec(date || '') || []; return !y || !how ? '' : how === 'year' ? y : `${how === 'day' ? +d + ' ' : ''}${MONTHS[m - 1]} ${y}`; };
/** what an arrow needs to know of the survey's {degrees, date} */
export const magnetic = (s, how) => s && Number.isFinite(s.degrees) ? { degrees: s.degrees, lines: [`MN ${Math.abs(s.degrees).toFixed(1)}°${s.degrees < 0 ? 'W' : 'E'}`, when(s.date, how)].filter(Boolean) } : null;
const tell = (m, y, size, c, x = 0) => m.lines.map((t, i) => word(t, n2(y + i * size * 1.15), i ? n2(size * .9) : size, c, x)).join('');
/** as CaveCAD draws it: a shorter arrow with half a head */
const arm = (d, cy, r, c) => { const k = d < 0 ? -1 : 1, s = at(r - .13, d, cy).split(' ').map(Number), t = d * Math.PI / 180; return line(at(0, 0, cy), at(r, d, cy), .011, c) + area([at(r, d, cy), at(r - .13, d, cy), `${n2(s[0] + Math.cos(t) * .045 * k)} ${n2(s[1] + Math.sin(t) * .045 * k)}`], c, c, .004); };
const half = (m, cy, r, c, y = .64) => arm(m.degrees, cy, r, c) + tell(m, y, .095, c);
/** a star's long points, each half dark and half open */
const star = (points, cy, c, paper, w = .008) => points.map(([a, r, r2]) => area([at(r, a, cy), at(r2, a + 45 * (points.length > 4 ? .5 : 1), cy), at(0, 0, cy)], c, c, w) + area([at(r, a, cy), at(r2, a - 45 * (points.length > 4 ? .5 : 1), cy), at(0, 0, cy)], paper, c, w)).join('');

export const NORTHS = {
  Split: (c, paper, m) => area(['0 -.5', '.16 .5', '0 .3'], c, c, .015) + area(['0 -.5', '-.16 .5', '0 .3'], paper, c, .015) + word('N', -.56, .26, c) + (!m ? '' : half(m, .3, .68, c)),
  Fine: (c, paper, m) => line('0 .5', '0 -.48', .014, c) + area(['0 -.5', '-.055 -.27', '0 -.31'], c, c, .006) + area(['0 -.5', '.055 -.27', '0 -.31'], paper, c, .01) + line('-.07 .5', '.07 .5', .014, c) + word('N', -.55, .22, c) + (!m ? '' : half(m, .5, .74, c)),
  Needle: (c, paper, m, d = m?.degrees) => ring(.36, .1, .014, c) + ring(.33, .1, .006, c) + ticks(.33, 30, .05, 90, .1, .008, c) + (!m ? '' : line(at(0, 0, .1), at(.27, d, .1), .009, c) + ring(.018, n2(.1 - Math.cos(d * Math.PI / 180) * .285), .009, c, paper).replace('cx="0"', `cx="${n2(Math.sin(d * Math.PI / 180) * .285)}"`) + tell(m, .6, .095, c)) + area([at(.47, 0, .1), at(.055, 90, .1), at(.055, 270, .1)], c, c, .008) + area([at(.33, 180, .1), at(.055, 90, .1), at(.055, 270, .1)], paper, c, .01) + ring(.02, .1, .008, c, paper) + word('N', -.43, .22, c),
  Rose: (c, paper, m) => ring(.24, .08, .008, c) + star([[45, .27, .09], [135, .27, .09], [225, .27, .09], [315, .27, .09], [90, .36, .09], [180, .36, .09], [270, .36, .09], [0, .52, .09]], .08, c, paper) + word('N', -.49, .22, c) + (!m ? '' : half(m, .08, .46, c, .58)),
  Star: (c, paper, m) => star([[90, .26, .085], [180, .4, .085], [270, .26, .085], [0, .56, .085]], .1, c, paper, .01) + word('N', -.51, .22, c) + (!m ? '' : half(m, .1, .5, c, .62)),
  Chart: (c, paper, m, d = m?.degrees) => ring(.44, .08, .012, c) + ticks(.44, 5, .045, 10, .08, .006, c) + ring(.3, .08, .006, c) + (!m ? '' : ticks(.3, 10, .035, 30, .08, .005, c, d) + line(at(0, 0, .08), at(.2, d, .08), .007, c) + area([at(.3, d, .08), at(.2, d, .08), at(.225, d + (d < 0 ? -13 : 13), .08)], c, c, .004) + tell(m, .21, .07, c)) + [['E', 90], ['S', 180], ['W', 270]].map(([s, a]) => word(s, n2(.105 - Math.cos(a * Math.PI / 180) * .36), .075, c, n2(Math.sin(a * Math.PI / 180) * .36))).join('') + area([at(.56, 0, .08), at(.4, 7, .08), at(.44, 0, .08), at(.4, -7, .08)], c, c, .006) + word('N', -.52, .2, c),
  Plain: (c, paper, m) => area(['0 -.5', '.13 -.2', '-.13 -.2'], c, c, .012) + word('N', .06, .3, c, 0, 'font-weight="bold"') + (!m ? '' : `<g transform="translate(${m.degrees < 0 ? -.21 : .21} 0)">${arm(m.degrees, .06, .46, c)}</g>` + tell(m, .2, .095, c)),
  Feathered: (c, paper, m) => { let f = ''; for (let i = 0; i < 6; i++) for (const s of [1, -1]) f += `M0 ${n2(.2 + i * .045)}L${n2(s * .085)} ${n2(.27 + i * .045)}`; return line('0 .47', '0 -.36', .018, c) + `<path d="${f}" stroke="${c}" stroke-width=".012" stroke-linecap="round" fill="none"/>` + `<path d="M0 -.52C.02 -.42 .06 -.34 .1 -.28C.05 -.31 .02 -.31 0 -.28C-.02 -.31 -.05 -.31 -.1 -.28C-.06 -.34 -.02 -.42 0 -.52Z" fill="${c}"/>` + word('N', -.56, .24, c, 0, 'font-style="italic"') + (!m ? '' : half(m, .47, .72, c)); },
};
