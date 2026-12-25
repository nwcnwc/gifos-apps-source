// The game makes its sounds with new Audio('assets/sounds/x.mp3'). Inside GifOS a
// page has no such address, so nothing ever played. The files ride sealed in the
// GIF under .assets/; this hands them over as soon as they are read, before the
// first tap, and a play() that comes earlier waits for them.
(function () {
  'use strict';
  var Real = window.Audio;
  var gifos = window.gifos;
  if (!Real || !gifos || !gifos.assets) return;
  var urls = {};
  function urlOf(path) {
    return urls[path] || (urls[path] = gifos.assets(path.replace(/^assets\//, '')).then(function (bytes) {
      return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    }).catch(function (e) { delete urls[path]; throw e; }));
  }
  window.Audio = function (src) {
    if (!/^assets\/sounds\//.test(src || '')) return src === undefined ? new Real() : new Real(src);
    var el = new Real(), play = el.play.bind(el), pause = el.pause.bind(el), wanted = false;
    var ready = urlOf(src).then(function (u) { el.src = u; });
    ready.catch(function () {});
    el.play = function () {
      wanted = true;
      return el.src ? play() : ready.then(function () { if (wanted) return play(); });
    };
    el.pause = function () { wanted = false; pause(); };
    return el;
  };
})();
