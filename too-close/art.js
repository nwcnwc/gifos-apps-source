// Too Close: the built-in pictures, for players without a camera. Original vector drawings on a 100 x 100
// square. Each has a spot (f) where the close-up starts: the detail that makes it hard at first.
// A layer is [path, fill, stroke, line width, 'evenodd'?]; paths use the SVG path syntax.
(function (root) {
  'use strict';
  var TC = root.TC || (root.TC = {});
  var INK = '#23262d';
  function circle(x, y, r) { return 'M' + (x - r) + ' ' + y + 'a' + r + ' ' + r + ' 0 1 0 ' + (2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0z'; }
  function oval(x, y, rx, ry) { return 'M' + (x - rx) + ' ' + y + 'a' + rx + ' ' + ry + ' 0 1 0 ' + (2 * rx) + ' 0a' + rx + ' ' + ry + ' 0 1 0 ' + (-2 * rx) + ' 0z'; }
  function rect(x, y, w, h, r) {
    r = r || 0;
    return 'M' + (x + r) + ' ' + y + 'h' + (w - 2 * r) + (r ? 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r : '') + 'v' + (h - 2 * r) + (r ? 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + r : '') +
      'h' + (-(w - 2 * r)) + (r ? 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + (-r) : '') + 'v' + (-(h - 2 * r)) + (r ? 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + (-r) : '') + 'z';
  }
  function line(x1, y1, x2, y2) { return 'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2; }
  function n2(v) { return Math.round(v * 100) / 100; }

  var ART = {};
  ART['o-key'] = { bg: '#d9ece6', f: [76, 58], make: function () {
    return [
      [circle(26, 50, 17) + circle(26, 50, 6.5), '#e0b13a', INK, 1.4, 'evenodd'],
      ['M41 46H90l4 4l-4 4h-3v6h-4v-4h-3v7h-4v-5h-3v6h-4v-10H41z', '#e0b13a', INK, 1.4],
      [line(46, 50, 88, 50), null, '#b98a1e', 0.8],
      [circle(14, 50, 1.6), '#b98a1e', null, 0]
    ];
  } };
  ART['o-teapot'] = { bg: '#fbe9d6', f: [15, 42], make: function () {
    return [
      ['M31 67C20 64 21 47 10 41l6-5C27 42 28 50 34 52z', '#3f86d2', INK, 1.4],
      ['M73 46C93 40 95 71 72 69l1-6C85 64 85 49 74 52z', '#3f86d2', INK, 1.4],
      [oval(52, 58, 24, 20), '#4a97e6', INK, 1.4],
      ['M30 54Q52 60 74 54', null, '#fff', 2],
      ['M30 60Q52 66 74 60', null, '#fff', 0.8],
      ['M36 43Q52 30 68 43z', '#3f86d2', INK, 1.4],
      [circle(52, 33, 3.6), '#ffd166', INK, 1.2],
      [rect(38, 76, 28, 3.4, 1), '#2c63a3', INK, 1.2],
      [oval(13, 38.5, 3.2, 1.4), '#1f3f66', null, 0]
    ];
  } };
  ART['o-umbrella'] = { bg: '#dfe9f7', f: [30, 49], make: function () {
    return [
      ['M50 50V84q0 8-7 8q-6 0-6-6', null, '#6b4a2a', 2.6],
      ['M10 50Q50-8 90 50Q80 42 70 50Q60 42 50 50Q40 42 30 50Q20 42 10 50z', '#e5484d', INK, 1.4],
      ['M50 21Q36 30 30 50M50 21V50M50 21Q64 30 70 50', null, '#9c2327', 1],
      ['M50 21Q24 26 10 50M50 21Q76 26 90 50', null, '#9c2327', 0.6],
      [line(50, 21, 50, 14), null, INK, 2],
      [circle(10, 50.6, 1.5) + circle(30, 50.6, 1.5) + circle(50, 50.6, 1.5) + circle(70, 50.6, 1.5) + circle(90, 50.6, 1.5), '#f2f2f2', INK, 0.6]
    ];
  } };
  ART['o-bicycle'] = { bg: '#e9f3dc', f: [36, 66], make: function () {
    var sp = '', i, a, L = [];
    for (i = 0; i < 14; i++) { a = i * Math.PI / 7; sp += line(25, 65, n2(25 + 17 * Math.cos(a)), n2(65 + 17 * Math.sin(a))) + line(75, 65, n2(75 + 17 * Math.cos(a)), n2(65 + 17 * Math.sin(a))); }
    L.push([sp, null, '#8a9099', 0.35]);
    L.push([circle(25, 65, 18) + circle(75, 65, 18), null, INK, 2.6]);
    L.push([circle(25, 65, 16.2) + circle(75, 65, 16.2), null, '#c9ced6', 0.6]);
    L.push(['M25 65L42 40H66L75 65M42 40L50 65L66 40M50 65H25M42 40L40 34M66 40L64 29', null, '#d7263d', 2.4]);
    L.push(['M35 34h11M62 29h9', null, INK, 2.6]);
    L.push([circle(50, 65, 5.2), '#d8dbe0', INK, 1]);
    L.push([circle(25, 65, 2.4), '#d8dbe0', INK, 0.8]);
    L.push(['M50 59.8L25 62.6M50 70.2L25 67.4', null, INK, 1.1]);
    L.push(['M27 62.5l2-.2M31 62l2-.2M35 61.6l2-.2M39 61.1l2-.2M43 60.7l2-.2M27 67.6l2 .2M31 68l2 .2M35 68.5l2 .2M39 68.9l2 .2M43 69.4l2 .2', null, '#e6e8ec', 0.6]);
    L.push([line(50, 65, 56, 72) + 'h4', null, INK, 1.6]);
    return L;
  } };
  ART['o-scissors'] = { bg: '#f7e3e8', f: [50, 50], make: function () {
    return [
      ['M48 47L93 29L54 55z', '#d5d9df', INK, 1.2],
      ['M48 53L93 71L54 45z', '#e6e9ee', INK, 1.2],
      [line(50, 50, 30, 38) + line(50, 50, 30, 62), null, '#f25c05', 5],
      [circle(21, 32, 12) + circle(21, 32, 6.5), '#f25c05', INK, 1.2, 'evenodd'],
      [circle(21, 68, 12) + circle(21, 68, 6.5), '#f25c05', INK, 1.2, 'evenodd'],
      [circle(50, 50, 3.6), '#9aa1ab', INK, 1],
      [line(47.8, 48.6, 52.2, 51.4), null, INK, 0.9]
    ];
  } };
  ART['o-peg'] = { bg: '#dcefef', f: [47, 50], make: function () {
    return [
      ['M16 28L86 43V50L16 42z', '#dba968', INK, 1.3],
      ['M16 72L86 57V50L16 58z', '#cf9a56', INK, 1.3],
      ['M24 31.5L78 43M24 68.5L78 57', null, '#b07f3e', 0.5],
      ['M70 41.5q2 3 0 5M70 58.5q2-3 0-5', null, INK, 1],
      [circle(47, 50, 6.4), null, '#8b929c', 2.2],
      [circle(47, 50, 3.6), null, '#aab0b9', 1.4],
      ['M43 37.4V62.6M47 36.6V63.4M51 37.8V62.2', null, '#8b929c', 1.5],
      ['M43 37.4L58 40M43 62.6L58 60', null, '#8b929c', 1.5]
    ];
  } };
  ART['o-toothbrush'] = { bg: '#e8e4f8', f: [79, 44], make: function () {
    var br = '', br2 = '', i;
    for (i = 0; i < 16; i++) { if (i % 2) br2 += line(68.5 + i * 1.4, 52, 68.5 + i * 1.4, 37 + (i % 4)); else br += line(68.5 + i * 1.4, 52, 68.5 + i * 1.4, 36 + (i % 3)); }
    return [
      [br, null, '#ffffff', 1.1],
      [br2, null, '#3bb3c9', 1.1],
      ['M8 55q0-4 4-4L64 53q4-2 8-2H88q5 0 5 5t-5 5H72q-4 0-8-1L12 62q-4 0-4-4z', '#22a39f', INK, 1.3],
      ['M16 56.5H56', null, '#7fe0d8', 1.4],
      [rect(66, 51.4, 26, 2.2, 1), '#17807d', null, 0]
    ];
  } };
  ART['o-fork'] = { bg: '#f6ecd4', f: [50, 22], make: function () {
    return [
      ['M36 38V8h4.2V30h4.4V8h4.2V30h4.4V8h4.2V30h4.4V8H66V38Q66 58 55 61V92q-5 4-10 0V61Q34 58 36 38z', '#d9dde3', INK, 1.3],
      ['M40 44Q42 54 47 57', null, '#ffffff', 1.4],
      [line(50, 66, 50, 88), null, '#aab0b9', 0.8]
    ];
  } };
  ART['o-mug'] = { bg: '#dff0e4', f: [65, 41], make: function () {
    return [
      ['M63 38C87 35 87 69 63 67v-6.4C77 61 77 44 63 44.4z', '#f08a24', INK, 1.4],
      ['M24 28H64V68q0 8-8 8H32q-8 0-8-8z', '#f79a3a', INK, 1.4],
      [rect(24, 46, 40, 8, 0), '#fff3e0', null, 0],
      [line(24, 46, 64, 46) + line(24, 54, 64, 54), null, '#c96f12', 0.7],
      [oval(44, 28, 20, 4.2), '#5b3a21', INK, 1.4],
      ['M30 27.4q6-1.6 12-1.6', null, '#8a6a4f', 0.8]
    ];
  } };
  ART['o-bulb'] = { bg: '#e2e6f3', f: [50, 70], make: function () {
    return [
      ['M50 8C28 8 22 30 34 46C40 54 40 58 40 62H60C60 58 60 54 66 46C78 30 72 8 50 8z', '#fff3b0', INK, 1.4],
      ['M44 62V44l3-5l3 5l3-5l3 5V62', null, '#c9861a', 1],
      ['M33 22Q38 13 46 12', null, '#ffffff', 1.6],
      [rect(40, 62, 20, 5, 2) + rect(41, 67, 18, 5, 2) + rect(40, 72, 20, 5, 2) + rect(42, 77, 16, 5, 2), '#b9bfc8', INK, 1.1],
      ['M41 65.5L59 63.5M42 70.5L58 68.5M41 75.5L59 73.5M43 80.5L57 78.5', null, '#7c838d', 0.7],
      ['M45 82h10l-3 5h-4z', '#3a3d44', INK, 1]
    ];
  } };
  ART['o-pencil'] = { bg: '#e0f0f6', f: [84, 50], make: function () {
    return [
      [rect(4, 44, 9, 12, 3), '#f28aa5', INK, 1.2],
      [rect(12, 44, 7, 12, 0), '#c5cad2', INK, 1.2],
      [line(14.3, 44, 14.3, 56) + line(16.7, 44, 16.7, 56), null, '#8b929c', 0.7],
      ['M19 44H72V56H19z', '#f7c531', INK, 1.2],
      [line(19, 48, 72, 48) + line(19, 52, 72, 52), null, '#c9980f', 0.7],
      ['M72 44L93 50L72 56q3-2 0-4q3-2 0-4q3-2 0-4z', '#eac59a', INK, 1.2],
      ['M86.4 48.1L93 50L86.4 51.9z', '#2b2d33', INK, 0.8],
      ['M76 47.5L84 49.2M76 52.5L84 50.8', null, '#c79a66', 0.5]
    ];
  } };
  ART['o-sock'] = { bg: '#f3e6da', f: [45, 69], make: function () {
    return [
      ['M38 8H62V52Q62 60 70 64L84 72Q92 78 86 86Q80 92 70 88L46 78Q38 74 38 64z', '#5fb46b', INK, 1.4],
      [rect(38.7, 14, 22.6, 5, 0) + rect(38.7, 24, 22.6, 5, 0) + rect(38.7, 34, 22.6, 5, 0), '#fdf6e3', null, 0],
      ['M38.7 60Q38 76 50 79.4L55 69Q47 67 47 58z', '#e9573f', INK, 1],
      ['M77 68.4L84 72Q92 78 86 86Q82 90 76 90Q83 80 73 73z', '#e9573f', INK, 1],
      ['M38 8H62V12H38z', '#3f8f4c', INK, 1.2],
      ['M41 8V12M44 8V12M47 8V12M50 8V12M53 8V12M56 8V12M59 8V12', null, INK, 0.5],
      ['M41 62q1 8 8 12M43.5 60q1 7 7 10', null, '#b23a27', 0.5]
    ];
  } };
  ART['o-comb'] = { bg: '#f8e9c9', f: [50, 56], make: function () {
    var t = '', i;
    for (i = 0; i < 26; i++) t += 'M' + n2(11.5 + i * 3) + ' 44v' + (i < 13 ? 26 : 22) + 'h1.9v-' + (i < 13 ? 26 : 22) + 'z';
    return [
      [t, '#2a7f78', INK, 0.5],
      [rect(8, 32, 84, 13, 5), '#33988f', INK, 1.3],
      [line(14, 36, 84, 36), null, '#7fd6cd', 1.2]
    ];
  } };
  ART['o-clock'] = { bg: '#e6e0f2', f: [50, 50], make: function () {
    var tk = '', i, a;
    for (i = 0; i < 12; i++) { a = i * Math.PI / 6; tk += line(n2(50 + 31 * Math.sin(a)), n2(50 - 31 * Math.cos(a)), n2(50 + (i % 3 ? 34 : 35) * Math.sin(a)), n2(50 - (i % 3 ? 34 : 35) * Math.cos(a))); }
    return [
      [circle(50, 50, 40), '#2f3e63', INK, 1.4],
      [circle(50, 50, 36), '#fffdf5', INK, 1],
      [tk, null, INK, 1.4],
      [line(50, 50, 50, 28), null, INK, 3.2],
      [line(50, 50, 69, 59), null, INK, 2.2],
      [line(54, 46, 34, 66), null, '#e5484d', 1],
      [circle(50, 50, 3.2), '#e5484d', INK, 0.9],
      [circle(50, 50, 1), '#fffdf5', null, 0]
    ];
  } };
  ART['o-boot'] = { bg: '#e2ecd8', f: [53, 36], make: function () {
    var lace = '', eye = '', i, y;
    for (i = 0; i < 5; i++) {
      y = 18 + i * 8;
      eye += circle(48, y, 1.5) + circle(58, y + 1, 1.5);
      if (i < 4) lace += line(48, y, 58, y + 9) + line(58, y + 1, 48, y + 8);
    }
    return [
      ['M34 10H60V50Q62 58 76 62Q90 66 90 78V84H30V60Q34 40 34 10z', '#8a5a34', INK, 1.4],
      ['M44 12Q42 34 46 54Q56 58 62 56L60 12z', '#a8703f', INK, 0.9],
      [rect(28, 83, 64, 7, 2), '#30261f', INK, 1.2],
      ['M30 86.5H92', null, '#6e5a48', 0.6],
      [lace, null, '#f2e6c8', 1.3],
      [eye, '#d9c27a', INK, 0.6],
      ['M48 14q4-6 8 0', null, '#f2e6c8', 1.3],
      ['M34 10H60V15H34z', '#6f4627', INK, 1.1],
      ['M74 63Q84 66 88 74', null, '#6f4627', 0.8]
    ];
  } };
  ART['o-candle'] = { bg: '#e4dcef', f: [50, 34], make: function () {
    return [
      [rect(38, 36, 24, 50, 0), '#fff1cf', INK, 1.3],
      ['M38 36H62V45q-3 7-6 0v-4q-3 5-6 0V52q-3 7-6 0V42q-3 4-6 0z', '#fffaf0', INK, 1],
      [oval(50, 36, 12, 2.6), '#fffaf0', INK, 1],
      ['M50 36q-2.2-5 0-9', null, '#2b2d33', 1.3],
      ['M50 6C59 17 57 28 50 28C43 28 41 17 50 6z', '#ff9f1c', INK, 1],
      ['M50 15C54 21 53 26 50 26C47 26 46 21 50 15z', '#ffe066', null, 0],
      [rect(26, 85, 48, 6, 3), '#b08d57', INK, 1.3],
      ['M41 60V80', null, '#f1ddb0', 1]
    ];
  } };
  ART['o-padlock'] = { bg: '#dbe7f3', f: [50, 63], make: function () {
    return [
      ['M34 46V31a16 16 0 0 1 32 0V46', null, INK, 8.4],
      ['M34 46V31a16 16 0 0 1 32 0V46', null, '#b9bfc8', 5.6],
      [rect(24, 44, 52, 42, 6), '#e2a72e', INK, 1.4],
      [rect(28, 48, 44, 34, 4), null, '#b47f14', 0.8],
      [circle(50, 60, 5) + 'M47.6 62L45.4 74.5H54.6L52.4 62z', '#2b2d33', INK, 0.8],
      [circle(31, 51, 1) + circle(69, 51, 1) + circle(31, 79, 1) + circle(69, 79, 1), '#b47f14', null, 0]
    ];
  } };
  ART['o-corn'] = { bg: '#e3f1dc', f: [50, 42], make: function () {
    var k = '', k2 = '', r, c, y, half, x, n = 0;
    for (r = 0; r < 12; r++) {
      y = 13 + r * 5.8; half = 3 + 13.5 * Math.sin(Math.PI * Math.min(1, (r + 1.2) / 11.5) * 0.9 + 0.12);
      for (c = -3; c <= 3; c++) {
        x = 50 + c * 4.6 + (r % 2 ? 2.3 : 0);
        if (Math.abs(x - 50) > half) continue;
        if ((n++) % 3) k += rect(n2(x - 2), n2(y), 4, 4.8, 1.6); else k2 += rect(n2(x - 2), n2(y), 4, 4.8, 1.6);
      }
    }
    return [
      ['M50 8C68 14 70 60 58 86H42C30 60 32 14 50 8z', '#f0c020', INK, 1.4],
      [k, '#ffd84a', '#c18f0a', 0.5],
      [k2, '#f7c62a', '#c18f0a', 0.5],
      ['M42 86C20 80 20 52 29 40C32 60 38 74 48 86z', '#5aa646', INK, 1.3],
      ['M58 86C80 80 80 52 71 40C68 60 62 74 52 86z', '#6dbb57', INK, 1.3],
      ['M44 86h12l-2 8h-8z', '#4f8f3d', INK, 1.2]
    ];
  } };
  ART['o-can'] = { bg: '#f4ead7', f: [13, 31], make: function () {
    var h = '', i, j;
    for (i = -2; i <= 2; i++) for (j = -1; j <= 1; j++) h += circle(n2(12.6 + i * 2.5 + j * 1.2), n2(31 + j * 2.6 - i * 0.9), 0.75);
    return [
      ['M68 46C90 44 90 77 68 75', null, INK, 5.4],
      ['M68 46C90 44 90 77 68 75', null, '#2f9e5b', 3],
      ['M38 40C40 22 62 22 64 40', null, INK, 5.4],
      ['M38 40C40 22 62 22 64 40', null, '#2f9e5b', 3],
      ['M35 68L13 36l5-3.4L38 56z', '#37b368', INK, 1.3],
      [rect(34, 40, 34, 42, 3), '#37b368', INK, 1.4],
      [rect(34, 46, 34, 3, 0) + rect(34, 73, 34, 3, 0), '#2a8a4e', null, 0],
      ['M4.6 34.6Q9 24 21 27.6Q19 37 8.4 37.8z', '#cfd4db', INK, 1.1],
      [h, '#2b2d33', null, 0]
    ];
  } };
  ART['o-clip'] = { bg: '#dfe6f7', f: [50, 64], make: function () {
    var d = 'M37 34V68a13 13 0 0 0 26 0V24a9.5 9.5 0 0 0-19 0V64a6 6 0 0 0 12 0V34';
    return [
      [d, null, INK, 4.6],
      [d, null, '#c3c9d2', 2.8],
      ['M37.6 36V66M62.4 26V66', null, '#ffffff', 0.7]
    ];
  } };
  ART['o-guitar'] = { bg: '#e6efe0', f: [50, 56], make: function () {
    var s = '', i;
    for (i = 0; i < 6; i++) s += line(n2(46.9 + i * 1.24), 3, n2(45.6 + i * 1.76), 78);
    return [
      [circle(50, 72, 22) + circle(50, 46, 16), '#d28a3a', INK, 1.4],
      [circle(50, 72, 20.6) + circle(50, 46, 14.6), '#e09c4a', null, 0],
      [circle(50, 56, 7.6), '#3a2616', INK, 1],
      [circle(50, 56, 9.4), null, '#7a4a1d', 1],
      [circle(50, 56, 10.6), null, '#f3d6a4', 0.5],
      [rect(45.6, 2, 8.8, 46, 0), '#4a2f1a', INK, 1],
      ['M45.6 10h8.8M45.6 18h8.8M45.6 26h8.8M45.6 34h8.8M45.6 42h8.8', null, '#c9ced6', 0.6],
      [rect(43.6, -2, 12.8, 6, 2), '#2b1a0e', INK, 1],
      [rect(40, 77, 20, 3.6, 1), '#3a2616', INK, 0.9],
      [s, null, '#f4f1e6', 0.42]
    ];
  } };
  ART['o-whisk'] = { bg: '#f6e4dc', f: [50, 15], make: function () {
    var w = '', rx = [17, 11, 5], i;
    for (i = 0; i < rx.length; i++) w += 'M48.6 60C' + n2(50 - rx[i] * 1.7) + ' 42 ' + n2(50 - rx[i] * 1.5) + ' 8 ' + n2(50 + (i - 1) * 2.2) + ' 8C' + n2(50 + rx[i] * 1.5) + ' 8 ' + n2(50 + rx[i] * 1.7) + ' 42 51.4 60';
    return [
      [w, null, INK, 2.4],
      [w, null, '#d5d9df', 1.3],
      [rect(45.4, 58, 9.2, 36, 4), '#3a3d44', INK, 1.3],
      [rect(45.4, 58, 9.2, 5, 1), '#b9bfc8', INK, 1],
      [circle(50, 89, 1.5), '#f2f2f2', INK, 0.6],
      ['M48 68V84', null, '#62666f', 1]
    ];
  } };
  ART['o-glasses'] = { bg: '#f1e9d2', f: [9, 44], make: function () {
    return [
      ['M7 44L3 74q0 5 4 6', null, INK, 3],
      ['M93 44L97 74q0 5-4 6', null, INK, 3],
      [rect(10, 36, 34, 26, 9) + rect(56, 36, 34, 26, 9), 'rgba(160,205,235,0.55)', INK, 3.4],
      ['M44 46Q50 39 56 46', null, INK, 3],
      ['M16 44Q20 40 27 40M62 44Q66 40 73 40', null, '#ffffff', 1.2],
      [rect(4, 40.6, 7.6, 6.8, 1) + rect(88.4, 40.6, 7.6, 6.8, 1), '#c9a13a', INK, 0.9],
      [circle(7.8, 44, 1.3) + circle(92.2, 44, 1.3), '#7a5d14', INK, 0.4],
      [line(7, 43.2, 8.6, 44.8) + line(91.4, 43.2, 93, 44.8), null, '#f4e2a0', 0.4]
    ];
  } };
  ART['o-torch'] = { bg: '#22304a', f: [83, 50], make: function () {
    return [
      ['M88 30L100 16V84L88 70z', 'rgba(255,236,150,0.35)', null, 0],
      [rect(8, 42, 54, 16, 3), '#454a54', INK, 1.3],
      ['M14 42V58M18 42V58M22 42V58M26 42V58M46 42V58M50 42V58M54 42V58', null, '#2b2d33', 0.8],
      [rect(31, 38.4, 11, 5, 1.6), '#e5484d', INK, 1],
      ['M60 39L84 27V73L60 61z', '#5a606b', INK, 1.3],
      [oval(84, 50, 6.4, 23), '#c9ced6', INK, 1.3],
      [oval(84, 50, 5, 18), '#8f96a1', null, 0],
      [oval(84, 50, 3.7, 13), '#e3e6ea', null, 0],
      [oval(84, 50, 2.5, 8), '#aab0b9', null, 0],
      [oval(84, 50, 1.4, 4), '#fff2a8', INK, 0.4]
    ];
  } };
  ART['o-kite'] = { bg: '#d6ecf7', f: [56, 85], make: function () {
    function bow(x, y, a) { var c = Math.cos(a), s = Math.sin(a); function p(u, v) { return n2(x + u * c - v * s) + ' ' + n2(y + u * s + v * c); } return 'M' + p(-4.4, -2.4) + 'L' + p(4.4, 2.4) + 'L' + p(4.4, -2.4) + 'L' + p(-4.4, 2.4) + 'z'; }
    return [
      ['M50 6L78 36L50 76z', '#f25c54', INK, 1.3],
      ['M50 6L22 36L50 76z', '#f7b32b', INK, 1.3],
      ['M22 36H78L50 76z', 'rgba(60,40,120,0.18)', null, 0],
      [line(50, 6, 50, 76) + line(22, 36, 78, 36), null, INK, 1],
      ['M50 76Q62 82 54 89Q47 94 55 100', null, INK, 0.9],
      [bow(57.6, 82.4, 0.5), '#3fa7d6', INK, 0.8],
      [bow(51.8, 91.4, -0.5), '#59cd90', INK, 0.8],
      [circle(57.6, 82.4, 0.9) + circle(51.8, 91.4, 0.9), '#ffffff', INK, 0.4]
    ];
  } };
  ART['o-button'] = { bg: '#f2dfe6', f: [50, 50], make: function () {
    return [
      [circle(50, 50, 37), '#2f9c95', INK, 1.4],
      [circle(50, 50, 29), '#37b3ab', '#1f6f6a', 1],
      ['M24 36Q30 24 44 20', null, '#9be3dc', 1.6],
      [circle(43, 43, 3.6) + circle(57, 43, 3.6) + circle(43, 57, 3.6) + circle(57, 57, 3.6), '#173f3c', INK, 0.7],
      ['M42.4 42.4L56.4 56.4M43.6 43.6L57.6 57.6M57.6 42.4L43.6 56.4M56.4 43.6L42.4 57.6', null, '#fdf6e3', 1.1]
    ];
  } };

  TC.ART = ART;
  // Draw a built-in picture: the square part { x, y, w } (in parts of the whole) fills a canvas of px by px.
  TC.paint = function (ctx, id, part, px) {
    var a = ART[id], k, layers, i, L, p;
    if (!a) return false;
    part = part || { x: 0, y: 0, w: 1 };
    k = px / (100 * part.w);
    layers = a.layers || (a.layers = a.make());
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = a.bg; ctx.fillRect(0, 0, px, px);
    ctx.setTransform(k, 0, 0, k, -part.x * 100 * k, -part.y * 100 * k);
    // a soft shadow of the table under everything
    ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.beginPath(); ctx.ellipse(50, 95, 34, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (i = 0; i < layers.length; i++) {
      L = layers[i]; p = L.path || (L.path = new root.Path2D(L[0]));
      if (L[1]) { ctx.fillStyle = L[1]; if (L[4]) ctx.fill(p, 'evenodd'); else ctx.fill(p); }
      if (L[2] && L[3]) { ctx.strokeStyle = L[2]; ctx.lineWidth = L[3]; ctx.stroke(p); }
    }
    ctx.restore();
    return true;
  };
  // Where the close-up of a built-in picture starts, in parts of the whole.
  TC.artSpot = function (id) { var a = ART[id]; return a ? { x: a.f[0] / 100, y: a.f[1] / 100 } : { x: 0.5, y: 0.5 }; };
})(typeof window !== 'undefined' ? window : globalThis);
