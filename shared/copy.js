// Copy text, also inside GifOS. One file for every app: build.mjs packs it as copy.js.
//
//   GifosCopy(text)   straight from the tap (no await before it): a promise of true (it is on the clipboard) or false.
//
// An app runs in a frame of its own, and there the browser refuses navigator.clipboard. The older way works, but only while the
// tap is still being handled, so it goes first.
(function (root) {
  'use strict';
  root.GifosCopy = function (text) {
    text = String(text == null ? '' : text);
    if (!text) return Promise.resolve(false);
    var d = root.document, was = d.activeElement, done = false;
    var ta = d.createElement('textarea');
    ta.value = text;
    ta.readOnly = true;       // no keyboard on a phone
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
    function put(e) {
      if (!e.clipboardData) return;
      e.clipboardData.setData('text/plain', text);
      e.preventDefault();
      e.stopImmediatePropagation();
      done = true;
    }
    (d.querySelector('dialog[open]') || d.body).appendChild(ta);
    d.addEventListener('copy', put, true);
    try {
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, text.length);
      done = d.execCommand('copy') && done;
    } catch (e) { done = false; }
    d.removeEventListener('copy', put, true);
    ta.remove();
    if (was && was.focus) try { was.focus({ preventScroll: true }); } catch (e) {}
    if (done) return Promise.resolve(true);
    var c = root.navigator && root.navigator.clipboard;
    return c && c.writeText ? c.writeText(text).then(function () { return true; }, function () { return false; }) : Promise.resolve(false);
  };
})(window);
