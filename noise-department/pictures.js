// Noise Department: one small ink drawing for each family of orders, on the order form and on the answer.
// All four choices of a turn come from one family, so a drawing gives nothing away.
(function (root) {
  'use strict';
  var ND = root.NoiseDept || (root.NoiseDept = {});
  // f: paper, g: grey, r: red, b: brown; k: ink filled; the rest are ink lines
  var P = {
    snz: '<path class="f" d="M40 14c-14-4-26 6-26 20 0 8 4 12 4 18h20v-8h8v-8l5-2-6-10c0-4-1-8-5-10z"/><path d="M34 28h5"/><path class="r" d="M56 34l12-6M57 40l14 0M55 46l12 6"/>',
    door: '<path class="b" d="M22 8h30v52H22z"/><path d="M14 60h46"/><circle class="f" cx="46" cy="36" r="3"/><path class="r" d="M60 14l5 5-5 5 5 5"/>',
    veh: '<path class="f" d="M10 44V32l10-3 7-11h22l8 11 11 3v12z"/><path d="M27 29h30M38 18v11"/><circle class="g" cx="24" cy="46" r="7"/><circle class="g" cx="54" cy="46" r="7"/><path class="r" d="M4 40h-2M5 48H0"/>',
    farm: '<path class="f" d="M24 18h30l8 10-4 22H22l-4-22z"/><path class="g" d="M20 20L8 16l4 12zM58 20l12-4-4 12z"/><path class="b" d="M28 40h24v12H28z"/><path d="M34 46h.1M46 46h.1M32 30h.1M48 30h.1"/>',
    wild: '<circle class="b" cx="39" cy="34" r="25"/><circle class="f" cx="39" cy="34" r="16"/><path class="k" d="M35 34h8l-4 5z"/><path d="M39 39v4M33 45c4 3 8 3 12 0M33 29h.1M45 29h.1"/>',
    pet: '<path class="f" d="M20 14l12 7h14l12-7v24c0 10-8 17-19 17s-19-7-19-17z"/><path class="k" d="M36 38h6l-3 4z"/><path d="M32 31h.1M46 31h.1M10 36l12 3M10 46l12-3M68 36l-12 3M68 46l-12-3"/>',
    bird: '<path class="f" d="M16 44c0-16 10-26 24-26 10 0 16 6 16 14 0 14-10 22-22 22H8z"/><path class="r" d="M55 27l13 5-12 5z"/><path d="M46 28h.1M24 42c6 4 14 2 18-6M34 54v7M42 53v8"/>',
    bug: '<ellipse class="g" cx="30" cy="22" rx="14" ry="8" transform="rotate(30 30 22)"/><ellipse class="g" cx="50" cy="22" rx="14" ry="8" transform="rotate(-30 50 22)"/><ellipse class="f" cx="40" cy="40" rx="18" ry="12"/><path d="M34 29v22M44 29v22M56 34l8-6M57 38l9-2M50 40h.1"/>',
    dino: '<path class="f" d="M8 52c12 0 14-10 24-16 6-4 8-8 8-16 0-8 6-12 14-12h12v12H54c0 18-2 34-16 34z"/><path d="M58 14h.1M26 54v8M38 54v8"/><path class="r" d="M22 36l3-9 5 5 2-10 6 5"/>',
    wx: '<path class="f" d="M20 40c-14 0-14-18-1-18 2-14 24-16 28-3 14-3 18 21 3 21z"/><path class="r" d="M40 40l-8 10h9l-6 11"/><path d="M22 46l-4 8M56 46l-4 8"/>',
    kit: '<path class="g" d="M16 30h36v20c0 5-4 8-8 8H24c-4 0-8-3-8-8z"/><path d="M52 36h16" stroke-width="5"/><path d="M12 30h44M34 24v6"/><path class="r" d="M24 18c-4-4 4-6 0-11M44 18c-4-4 4-6 0-11"/>',
    h2o: '<path class="g" d="M14 12h22c8 0 12 4 12 12v6H36v-4c0-2-1-3-3-3H14z"/><path d="M24 12V5M17 5h14"/><path class="f" d="M42 36c5 7 7 10 7 14a7 7 0 0 1-14 0c0-4 2-7 7-14z"/>',
    home: '<rect class="f" x="18" y="8" width="42" height="50" rx="4"/><path d="M18 20h42M25 14h8M50 14h.1"/><circle class="g" cx="39" cy="39" r="13"/><path d="M29 41c6-5 12 5 20-1"/>',
    spook: '<path class="f" d="M18 60V32c0-13 9-23 21-23s21 10 21 23v28l-7-6-7 6-7-6-7 6-7-6z"/><path d="M32 30v4M46 30v4"/><ellipse class="k" cx="39" cy="43" rx="4" ry="6"/>',
    bot: '<rect class="g" x="16" y="20" width="46" height="34" rx="5"/><path d="M39 20V9M16 34h-7v8M62 34h7v8"/><circle class="r" cx="39" cy="8" r="2"/><circle class="f" cx="29" cy="33" r="5"/><circle class="f" cx="49" cy="33" r="5"/><path d="M27 46h24M33 43v6M39 43v6M45 43v6"/>',
    space: '<path class="f" d="M27 32c0-10 5-17 12-17s12 7 12 17"/><ellipse class="g" cx="39" cy="36" rx="30" ry="9"/><path d="M22 38h.1M39 40h.1M56 38h.1"/><path class="r" d="M28 50l-5 11M39 51v11M50 50l5 11"/>',
    band: '<path class="b" d="M10 30h26l20-15v38L36 38H10z"/><path d="M18 30v-7M25 30v-7M32 30v-7M12 38v7h20"/><path class="r" d="M63 26c4 5 4 11 0 16"/>',
    sport: '<circle class="f" cx="38" cy="34" r="24"/><path class="k" d="M38 25l9 6-3 10H32l-3-10z"/><path d="M38 25V11M47 31l13-5M44 41l8 12M32 41l-8 12M29 31l-13-5"/>',
    alarm: '<circle class="f" cx="39" cy="36" r="20"/><path d="M39 24v12l8 5M25 52l-6 8M53 52l6 8"/><path class="r" d="M20 22a9 9 0 0 1 10-10M58 22a9 9 0 0 0-10-10"/>',
    laugh: '<circle class="f" cx="39" cy="34" r="25"/><path class="b" d="M25 38h28c0 9-6 15-14 15s-14-6-14-15z"/><path d="M27 28l5-4 4 4M42 28l5-4 4 4"/>',
    trip: '<rect class="b" x="12" y="22" width="54" height="34" rx="4"/><path d="M30 22v-9h18v9M24 22v34M54 22v34"/><rect class="f" x="32" y="33" width="14" height="10"/>',
    oops: '<path class="g" d="M20 14h34l-4 14H26z" transform="rotate(-24 38 22)"/><path class="f" d="M10 58l8-14 10 14zM34 58l3-10 13 4-3 6zM56 58l4-12 8 12z"/><path class="r" d="M60 20l6-6M64 28l8-1M54 34l4 6"/>'
  };
  ND.picture = function (brief) {
    var b = ND.briefs()[brief], f = b && ND.families()[b.fam], s = f && P[f.id];
    return s ? '<svg class="pic" viewBox="0 0 78 66" aria-hidden="true">' + s + '</svg>' : '';
  };
  ND.pictures = P;
})(typeof window !== 'undefined' ? window : globalThis);
