/* Offline SVG art: simplified country flags and famous-place illustrations. */

const Art = (() => {
  const svg = (vb, body, cls = '') => `<svg class="${cls}" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
  const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;

  function star(cx, cy, r, fill, rot = -90) {
    const pts = Array.from({ length: 10 }, (_, i) => {
      const rr = i % 2 ? r * 0.42 : r;
      const a = ((rot + i * 36) * Math.PI) / 180;
      return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
    });
    return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;
  }

  const hBands = (cols) => cols.map((c, i) => rect(0, (20 / cols.length) * i, 30, 20 / cols.length + 0.05, c)).join('');
  const vBands = (cols) => cols.map((c, i) => rect((30 / cols.length) * i, 0, 30 / cols.length + 0.05, 20, c)).join('');
  const stripes = (n, a, b) => Array.from({ length: n }, (_, i) => rect(0, (20 / n) * i, 30, 20 / n + 0.05, i % 2 ? b : a)).join('');

  const unionJack = `<svg x="0" y="0" width="15" height="10" viewBox="0 0 15 10">${rect(0, 0, 15, 10, '#012169')}
    <path d="M0 0L15 10M15 0L0 10" stroke="#fff" stroke-width="2"/><path d="M0 0L15 10M15 0L0 10" stroke="#C8102E" stroke-width=".7"/>
    <path d="M7.5 0v10M0 5h15" stroke="#fff" stroke-width="3"/><path d="M7.5 0v10M0 5h15" stroke="#C8102E" stroke-width="1.7"/></svg>`;

  const FLAGS = {
    in: () => `${hBands(['#FF9933', '#ffffff', '#138808'])}<circle cx="15" cy="10" r="2.5" fill="none" stroke="#000080" stroke-width=".7"/><circle cx="15" cy="10" r=".6" fill="#000080"/>`,
    us: () => `${stripes(13, '#B22234', '#ffffff')}${rect(0, 0, 12, 10.8, '#3C3B6E')}${[2, 5, 8].map((y) => [2, 4.6, 7.2, 9.8].map((x) => `<circle cx="${x}" cy="${y}" r=".55" fill="#fff"/>`).join('')).join('')}`,
    fr: () => vBands(['#0055A4', '#ffffff', '#EF4135']),
    it: () => vBands(['#009246', '#ffffff', '#CE2B37']),
    de: () => hBands(['#000000', '#DD0000', '#FFCE00']),
    jp: () => `${rect(0, 0, 30, 20, '#ffffff')}<circle cx="15" cy="10" r="6" fill="#BC002D"/>`,
    cn: () => `${rect(0, 0, 30, 20, '#DE2910')}${star(5, 5, 3, '#FFDE00')}${star(10, 2, 1, '#FFDE00')}${star(12, 4, 1, '#FFDE00')}${star(12, 7, 1, '#FFDE00')}${star(10, 9, 1, '#FFDE00')}`,
    gb: () => `${rect(0, 0, 30, 20, '#ffffff')}${rect(13, 0, 4, 20, '#CE1124')}${rect(0, 8, 30, 4, '#CE1124')}`,
    ch: () => `${rect(0, 0, 30, 20, '#D52B1E')}${rect(13, 4, 4, 12, '#fff')}${rect(9, 8, 12, 4, '#fff')}`,
    ca: () => `${rect(0, 0, 30, 20, '#ffffff')}${rect(0, 0, 7.5, 20, '#D80621')}${rect(22.5, 0, 7.5, 20, '#D80621')}<polygon fill="#D80621" points="15,3 16.2,5.6 17.8,5 17.2,8.3 19.6,6.8 19.1,8.6 21.1,8.8 19.7,10.6 20.3,11.6 16,11.3 16.3,14.6 13.7,14.6 14,11.3 9.7,11.6 10.3,10.6 8.9,8.8 10.9,8.6 10.4,6.8 12.8,8.3 12.2,5 13.8,5.6"/>`,
    br: () => `${rect(0, 0, 30, 20, '#009C3B')}<polygon points="15,2.2 27.5,10 15,17.8 2.5,10" fill="#FFDF00"/><circle cx="15" cy="10" r="4.6" fill="#002776"/><path d="M10.6 9.2Q15 7.6 19.5 10.6" stroke="#fff" stroke-width=".8" fill="none"/>`,
    mx: () => `${vBands(['#006847', '#ffffff', '#CE1126'])}<circle cx="15" cy="10" r="2.2" fill="#8B5A2B"/><path d="M13 11.5q2 1.6 4 0" stroke="#006847" stroke-width=".6" fill="none"/>`,
    eg: () => `${hBands(['#CE1126', '#ffffff', '#000000'])}<path d="M15 7.4l1.6 1.4-.4 3h-2.4l-.4-3z" fill="#C09300"/>`,
    ir: () => `${hBands(['#239F40', '#ffffff', '#DA0000'])}<path d="M15 7.6c-1.5 1-1.5 3.6 0 4.8 1.5-1.2 1.5-3.8 0-4.8z" fill="none" stroke="#DA0000" stroke-width=".6"/>`,
    iq: () => `${hBands(['#CE1126', '#ffffff', '#000000'])}<path d="M10 11.5c1.5-2 2 1 3.4-1.4m1.2 1.4c1-2.2 2.2 .8 3.6-1.6" stroke="#007A3D" stroke-width=".9" fill="none"/>`,
    sa: () => `${rect(0, 0, 30, 20, '#006C35')}<path d="M8 8c2-2 3 1 5-1s3 1 5-1 2 1 4-.6" stroke="#fff" stroke-width=".9" fill="none"/><path d="M8.5 13.2h13M20.5 12.4l1.4.8-1.4.8" stroke="#fff" stroke-width=".7" fill="none"/>`,
    au: () => `${rect(0, 0, 30, 20, '#012169')}${unionJack}${star(7.5, 15, 2.2, '#fff')}${star(22.5, 4.5, 1.1, '#fff')}${star(26, 9, 1.1, '#fff')}${star(22.5, 16, 1.1, '#fff')}${star(19.4, 9.5, 1.1, '#fff')}${star(24.2, 12, 0.6, '#fff')}`,
    hk: () => `${rect(0, 0, 30, 20, '#DE2910')}${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="15" cy="7" rx="1.6" ry="3" fill="#fff" transform="rotate(${a} 15 10)"/>`).join('')}<circle cx="15" cy="10" r=".9" fill="#DE2910"/>`,
    my: () => `${stripes(14, '#CC0001', '#ffffff')}${rect(0, 0, 15, 11.4, '#010066')}<circle cx="6" cy="5.7" r="3.6" fill="#FFCC00"/><circle cx="7.1" cy="5.7" r="3" fill="#010066"/>${star(11.4, 5.7, 2.1, '#FFCC00')}`,
    sg: () => `${rect(0, 0, 30, 10, '#EF3340')}${rect(0, 10, 30, 10, '#ffffff')}<circle cx="6.5" cy="5" r="3.4" fill="#fff"/><circle cx="7.8" cy="5" r="3.2" fill="#EF3340"/>${[[10.5, 2.6], [12.5, 4.1], [11.8, 6.6], [9.2, 6.6], [8.5, 4.1]].map(([x, y]) => star(x, y, 0.75, '#fff')).join('')}`,
  };

  /* ---------- famous places (viewBox 0 0 120 70) ---------- */
  const sky = (top, ground, groundY = 60) => rect(0, 0, 120, 70, top) + rect(0, groundY, 120, 70 - groundY, ground);
  const sun = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const loop = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');

  const PLACES = {
    taj: () => `${sky('#ffd3a0', '#5b8c3e')}${sun(102, 15, 7, '#fff3c4')}
      <g fill="#fbf8f2" stroke="#bba98f" stroke-width=".7">
        ${rect(20, 54, 80, 6, '#f1eadc')}
        ${rect(25, 30, 4, 24, '#fbf8f2')}${rect(91, 30, 4, 24, '#fbf8f2')}
        <circle cx="27" cy="29" r="2.6"/><circle cx="93" cy="29" r="2.6"/>
        ${rect(37, 36, 46, 18, '#fbf8f2')}
        <path d="M46 36C44 24 56 20 60 11C64 20 76 24 74 36Z"/>
        <path d="M38 36c0-6 5-7 5-10 0 3 5 4 5 10z"/><path d="M72 36c0-6 5-7 5-10 0 3 5 4 5 10z"/>
      </g>${rect(59.4, 4, 1.2, 8, '#bba98f')}<path d="M55 54V45a5 5 0 0 1 10 0v9z" fill="#c9b79c"/>
      <path d="M41 54v-6a2.5 2.5 0 0 1 5 0v6zM74 54v-6a2.5 2.5 0 0 1 5 0v6z" fill="#d6c8b0"/>`,
    eiffel: () => `${sky('#bfe3ff', '#7cb35b', 62)}<g fill="#6d5a4a">
      <path d="M58.5 3h3l2 19h-7z"/><path d="M55.5 22h9l4 18h-17z"/>
      <path d="M50 40h20l11 23h-8c-2-8-7-12-13-12s-11 4-13 12h-8z"/>
      ${rect(53, 21, 14, 2.2, '#5a4a3c')}${rect(47, 39, 26, 2.6, '#5a4a3c')}</g>
      <path d="M57 30l6 8M63 30l-6 8M55 46l10 8M65 46l-10 8" stroke="#8d7766" stroke-width=".6"/>`,
    liberty: () => `${sky('#cfe8ff', '#4f8fc0', 62)}${rect(47, 48, 26, 16, '#c2b49a')}${rect(44, 60, 32, 4, '#a89a80')}
      <g fill="#4fa38a"><path d="M53 48l3-22h8l3 22z"/><circle cx="60" cy="22" r="4"/>
      <path d="M54 20l2-5 1 4 3-6 3 6 1-4 2 5z"/><path d="M63 26l5-16 2.5 1-4 16z"/><path d="M66.5 10l2-4 3 1-1 3z"/></g>
      <path d="M68.5 6c-1-3 1-5 2-6 0 2 2 3 1 6z" fill="#ffb300"/>${rect(51.5, 30, 4, 7, '#3e8a73')}`,
    fuji: () => `${sky('#ffe0e6', '#8bc34a', 62)}${sun(92, 18, 10, '#e53950')}
      <path d="M4 63L48 19Q60 12 72 19L116 63Z" fill="#5a6f9a"/>
      <path d="M48 19Q60 12 72 19L81 28 73 25 66 30 60 24 54 30 47 25 39 28Z" fill="#fff"/>
      <circle cx="12" cy="56" r="5" fill="#f8a5c2"/><circle cx="18" cy="58" r="4" fill="#f48fb1"/>${rect(14, 58, 1.5, 5, '#6d4c41')}`,
    wall: () => `${rect(0, 0, 120, 70, '#ffe9c7')}${sun(20, 14, 7, '#ffb74d')}
      <path d="M0 52Q30 30 60 45T120 38V70H0Z" fill="#7fa65a"/>
      <path d="M0 52Q30 32 60 47T120 40V47Q90 50 60 53T0 59Z" fill="#a1887f"/>
      ${loop(14, (i) => rect(i * 9 + 1, 0, 3, 3, '#a1887f', `transform="translate(0 ${[48, 44, 41, 39, 40, 42, 45, 46, 45, 43, 40, 38, 37, 37][i] - 3})"`))}
      ${rect(24, 30, 9, 11, '#8d6e63')}${rect(84, 32, 9, 10, '#8d6e63')}<path d="M23 30h11l-5.5-4z" fill="#5d4037"/><path d="M83 32h11l-5.5-4z" fill="#5d4037"/>`,
    pyramids: () => `${sky('#ffe7a3', '#e0b060', 62)}${sun(98, 14, 8, '#ff9800')}
      <path d="M18 62L48 23L78 62Z" fill="#d9a24f"/><path d="M48 23L78 62H57Z" fill="#b07a36"/>
      <path d="M64 62L86 33L108 62Z" fill="#d9a24f"/><path d="M86 33L108 62H92Z" fill="#b07a36"/>
      <path d="M3 62L15 47L27 62Z" fill="#d9a24f"/><path d="M15 47L27 62H19Z" fill="#b07a36"/>`,
    bigben: () => `${sky('#c7d8ea', '#6d8b5a', 62)}${rect(68, 44, 46, 18, '#c8a46a')}
      ${loop(8, (i) => rect(69 + i * 6, 41, 3, 3, '#c8a46a'))}${loop(7, (i) => rect(71 + i * 6, 49, 2, 6, '#8d6e45'))}
      ${rect(52, 22, 16, 40, '#c8a46a')}${rect(50, 13, 20, 12, '#b8935a')}<circle cx="60" cy="19" r="4.6" fill="#fffdf2" stroke="#5d4037" stroke-width=".8"/>
      <path d="M60 19V16M60 19h2.4" stroke="#333" stroke-width=".7"/><path d="M50 13L60 1L70 13Z" fill="#4e5d6c"/>
      ${loop(4, (i) => rect(55 + (i % 2) * 7, 30 + Math.floor(i / 2) * 12, 3, 8, '#8d6e45'))}`,
    colosseum: () => `${sky('#ffe0b2', '#a5c46a', 62)}<path d="M10 62V30L110 22V62Z" fill="#d9a066"/><path d="M84 24L110 22V34L98 36 92 30 86 33Z" fill="#ffe0b2"/>
      ${loop(3, (r) => loop(9, (c) => `<path d="M${15 + c * 10} ${60 - r * 10}v-5a2.6 2.6 0 0 1 5.2 0v5z" fill="#8d5a2b"/>`))}`,
    redeemer: () => `${sky('#9ad0ff', '#2f7fb5', 60)}<path d="M0 66L38 40Q58 26 74 36L120 66Z" fill="#3f7d4f"/><path d="M88 60q8-22 18-20t12 20z" fill="#4e8c5e"/>
      <g fill="#f5f5f5"><path d="M58 32h4l1.2-15h-6.4z"/>${rect(45.5, 16, 29, 3.4, '#f5f5f5')}<circle cx="60" cy="13" r="2.6"/></g>`,
    opera: () => `${sky('#a8daff', '#1f78b4', 56)}${rect(14, 52, 92, 6, '#d7c4a0')}
      <g fill="#fff" stroke="#b0bec5" stroke-width=".7"><path d="M20 52Q28 26 46 52Z"/><path d="M36 52Q47 16 64 52Z"/><path d="M56 52Q70 20 84 52Z"/><path d="M74 52Q87 30 98 52Z"/></g>`,
    petronas: () => `${rect(0, 0, 120, 70, '#ffd6e7')}${sun(100, 14, 6, '#fff')}${loop(6, (i) => rect(i * 22 - 4, 50 - (i % 3) * 5, 14, 30, '#90a4ae'))}
      ${[40, 80].map((x) => `<path d="M${x - 6} 66V24L${x - 4} 20V12L${x - 2} 10V3L${x} 0L${x + 2} 3V10L${x + 4} 12V20L${x + 6} 24V66Z" fill="#cfd8dc" stroke="#607d8b" stroke-width=".7"/>`).join('')}
      ${rect(46, 34, 28, 2.4, '#607d8b')}`,
    marina: () => `${sky('#ffcba4', '#3a7bd5', 58)}${sun(16, 18, 8, '#ffe082')}
      ${[34, 56, 78].map((x) => `<path d="M${x} 58L${x + 2} 23H${x + 10}L${x + 12} 58Z" fill="#cfd8dc" stroke="#78909c" stroke-width=".6"/>`).join('')}
      <path d="M26 19H98Q102 19 102 23H26Z" fill="#78909c"/>${loop(5, (i) => `<path d="M${8 + i * 26} 58l1-4 1 4z" fill="#2e7d32"/>`)}`,
    hongkong: () => `${rect(0, 0, 120, 70, '#1a237e')}${loop(8, (i) => sun(8 + i * 15, 6 + (i % 3) * 4, 0.7, '#fff'))}${rect(0, 58, 120, 12, '#0d47a1')}
      ${[[4, 30, 12], [18, 22, 10], [30, 36, 9], [41, 14, 11], [54, 26, 10], [66, 8, 12], [80, 30, 10], [92, 20, 12], [106, 34, 12]].map(([x, y, w]) => rect(x, y, w, 58 - y, '#37474f') + loop(Math.floor((58 - y) / 6), (k) => rect(x + 2, y + 3 + k * 6, w - 4, 1.6, k % 2 ? '#ffd54f' : '#ffecb3'))).join('')}
      <path d="M66 8L72 0L78 8Z" fill="#90caf9"/>`,
    chichen: () => `${sky('#b3e5fc', '#4caf50', 62)}${loop(6, (k) => rect(16 + k * 8, 62 - (k + 1) * 7, 88 - k * 16, 7.2, k % 2 ? '#c9a26b' : '#bf9660'))}
      ${rect(52, 13, 16, 9, '#a1824a')}${rect(57, 22, 6, 40, '#a88855')}<path d="M57 16h6v6h-6z" fill="#5d4037"/>`,
    matterhorn: () => `${rect(0, 0, 120, 70, '#bbdefb')}<path d="M8 64L52 9L60 18L70 13L112 64Z" fill="#78909c"/>
      <path d="M52 9L60 18L70 13L79 26L67 23L59 30L48 22L39 28Z" fill="#fff"/><path d="M0 58Q40 50 120 60V70H0Z" fill="#7cb342"/>
      <path d="M90 60v-6l5-4 5 4v6z" fill="#8d6e63"/><path d="M88 54l7-6 7 6z" fill="#c62828"/>`,
    brandenburg: () => `${sky('#cfd8dc', '#9e9e9e', 62)}<g fill="#e6d3a3" stroke="#b89f6a" stroke-width=".6">${rect(18, 22, 84, 8, '#e6d3a3')}${rect(40, 14, 40, 8, '#e6d3a3')}
      ${loop(6, (k) => rect(22 + k * 14.5, 30, 5.5, 28, '#e6d3a3'))}${rect(16, 58, 88, 4, '#d9c48f')}</g><path d="M53 14l3-6h8l3 6z" fill="#6d4c41"/>`,
    cntower: () => `${sky('#b3e0f2', '#4fc3f7', 60)}${loop(7, (i) => rect(4 + i * 17, 46 - (i % 3) * 6, 12, 14 + (i % 3) * 6, '#78909c'))}
      <path d="M58 60L59.3 4H60.7L62 60Z" fill="#9e9e9e"/><ellipse cx="60" cy="27" rx="6" ry="3.2" fill="#757575"/><ellipse cx="60" cy="16" rx="2.6" ry="1.4" fill="#757575"/>
      <circle cx="10" cy="54" r="5" fill="#e53935"/><circle cx="110" cy="54" r="5" fill="#ef6c00"/>`,
    kingdom: () => `${sky('#ffe082', '#e6b65c', 62)}<path fill-rule="evenodd" d="M46 62L50 7H70L74 62ZM52 9Q60 32 68 9Z" fill="#78909c"/>${rect(59.6, 22, 0.8, 40, '#90a4ae')}
      ${[14, 102].map((x) => `${rect(x, 46, 2, 16, '#6d4c41')}<path d="M${x + 1} 46q-8-2-10 4M${x + 1} 46q8-2 10 4M${x + 1} 46q-4-6-9-6M${x + 1} 46q4-6 9-6" stroke="#2e7d32" stroke-width="2" fill="none"/>`).join('')}`,
    azadi: () => `${sky('#ffe0b2', '#bcaaa4', 62)}<path d="M30 62Q41 38 55 12H65Q79 38 90 62H77Q70 44 60 38Q50 44 43 62Z" fill="#eceff1" stroke="#90a4ae" stroke-width=".8"/>${rect(53, 6, 14, 7, '#cfd8dc')}`,
    ishtar: () => `${sky('#ffe9b0', '#d7b26a', 62)}<g fill="#1e5aa8">${rect(22, 20, 20, 42, '#1e5aa8')}${rect(78, 20, 20, 42, '#1e5aa8')}${rect(42, 28, 36, 34, '#1e5aa8')}
      ${loop(4, (i) => rect(22 + i * 5.4, 16, 3, 4, '#1e5aa8'))}${loop(4, (i) => rect(78 + i * 5.4, 16, 3, 4, '#1e5aa8'))}</g>
      <path d="M52 62V44a8 8 0 0 1 16 0v18z" fill="#ffe9b0"/>${loop(3, (i) => rect(26, 28 + i * 10, 12, 2, '#ffca28') + rect(82, 28 + i * 10, 12, 2, '#ffca28'))}`,
    ziggurat: () => `${sky('#ffe3b3', '#d9b06a', 62)}${sun(100, 14, 7, '#ff9800')}
      ${rect(14, 48, 92, 14, '#b9874b')}${rect(30, 36, 60, 12, '#c79558')}${rect(44, 26, 32, 10, '#d4a364')}${rect(52, 19, 16, 7, '#b9874b')}
      <path d="M56 62V30h8v32z" fill="#a8763d"/>${loop(9, (i) => rect(56, 32 + i * 3.4, 8, 1, '#8d6230'))}
      <path d="M14 48h92M30 36h60M44 26h32" stroke="#8d6230" stroke-width="1"/>`,
    hegra: () => `${sky('#ffd7a3', '#e0a96b', 62)}<path d="M8 62Q10 18 34 12Q60 6 86 14Q110 22 112 62Z" fill="#c9773f"/>
      <path d="M20 62Q24 30 40 24M94 62Q92 32 80 22" stroke="#a75f2c" stroke-width="2" fill="none"/>
      ${rect(42, 22, 36, 40, '#d88a50')}${loop(5, (i) => `<path d="M${44 + i * 7} 22l3-5 3 5z" fill="#a75f2c"/>`)}
      ${rect(46, 30, 28, 3, '#a75f2c')}<path d="M52 62V42h16v20z" fill="#5d3417"/><path d="M50 42h20l-2-4H52z" fill="#a75f2c"/>`,
    merlion: () => `${sky('#ffcfa8', '#2f7fc1', 58)}${loop(5, (i) => rect(4 + i * 10, 26 + (i % 3) * 6, 8, 32, '#90a4ae'))}
      <path d="M62 58V36q0-10 8-14 10-4 14 4 3 6-2 10l-4 2 2 6-6 2v12z" fill="#eceff1" stroke="#90a4ae" stroke-width=".8"/>
      <circle cx="78" cy="28" r="1.4" fill="#37474f"/><path d="M84 32q10 0 16 6" stroke="#bbdefb" stroke-width="2.4" fill="none"/>
      ${rect(56, 56, 34, 4, '#b0bec5')}<path d="M62 46q-8 4-10 10h10z" fill="#cfd8dc"/>`,
  };

  return {
    flag: (code) => (FLAGS[code] ? svg('0 0 30 20', FLAGS[code](), 'flag') : ''),
    place: (key) => (PLACES[key] ? svg('0 0 120 70', PLACES[key](), 'place') : ''),
  };
})();
