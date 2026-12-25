// The cut-paper people: a head, a body from the waist up and two arms, in a 100 x 100 frame. One drawing for the
// screens (SVG) and for the icon (icon.mjs reads the same numbers).
(function (root) {
  'use strict';
  // l, r: elbow x, y, hand x, y of the arm on the left and on the right. h: how the head leans.
  var POSES = {
    bow: { l: [15, 53, 5, 50], r: [86, 48, 62, 45], h: -2 },
    arrow: { l: [19, 74, 7, 60], r: [88, 38, 70, 24], h: -2 },
    cheer: { l: [15, 44, 13, 13], r: [85, 44, 87, 13], h: 0 },
    hip: { l: [11, 73, 34, 87], r: [86, 45, 91, 14], h: 2 },
    think: { l: [22, 86, 60, 88], r: [83, 80, 59, 47], h: 4 },
    strong: { l: [10, 56, 17, 27], r: [90, 56, 83, 27], h: 0 },
    point: { l: [17, 76, 38, 86], r: [84, 57, 96, 40], h: 3 },
    shy: { l: [19, 80, 44, 72], r: [81, 80, 56, 72], h: -5 },
    wave: { l: [16, 78, 12, 95], r: [87, 54, 78, 22], h: -3 }
  };
  var SETS = [['bow', 'arrow', 'cheer'], ['hip', 'think', 'strong'], ['shy', 'point', 'wave'], ['strong', 'wave', 'think'], ['cheer', 'shy', 'hip']];
  var SHOULDER = { l: [33, 60], r: [67, 60] }, ARM = 12.5, HAND = 7.6;
  var BODY = 'M29 58 C30 51 40 50 46 48 L46 40 L54 40 L54 48 C60 50 70 51 71 58 C71 72 65 80 67 101 L33 101 C35 80 29 72 29 58 Z';
  function arm(side, a) {
    var s = SHOULDER[side];
    return '<path d="M' + s[0] + ' ' + s[1] + ' L' + a[0] + ' ' + a[1] + ' L' + a[2] + ' ' + a[3] + '" fill="none" stroke="currentColor" stroke-width="' + ARM + '" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + a[2] + '" cy="' + a[3] + '" r="' + HAND + '" fill="currentColor"/>';
  }
  root.ThreePosesArt = {
    POSES: POSES, SETS: SETS, SHOULDER: SHOULDER, ARM: ARM, HAND: HAND, HEAD: [50, 29, 11.5, 14.5],
    svg: function (name) {
      var p = POSES[name] || POSES.cheer;
      return '<svg class="fig" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><ellipse cx="' + (50 + p.h) + '" cy="29" rx="11.5" ry="14.5" fill="currentColor" transform="rotate(' + p.h * 2 + ' 50 42)"/><path d="' + BODY + '" fill="currentColor"/>' + arm('l', p.l) + arm('r', p.r) + '</svg>';
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
