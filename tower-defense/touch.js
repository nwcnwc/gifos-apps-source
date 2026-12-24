/*
 * Tower Defense — thumb picker.
 *
 * The original palette is a 3×3 of 32 px cells on the canvas, which shrinks
 * to a fingernail on a phone. These buttons call the same preBuild / upgrade
 * / sell / pause the canvas panel does, so the vendored game never learns it
 * is being flown by a thumb.
 *
 * Canvas taps already land through td.js (touchstart → click). This file is
 * the HTML strip.
 */
(function (root) {
  'use strict';

  function game() { return root._TD && root._TD.game; }

  function sceneOf() {
    var TD = game();
    return TD && TD.stage && TD.stage.current_act && TD.stage.current_act.current_scene;
  }

  function pick(type) {
    var sc = sceneOf();
    if (!sc || !sc.map || !sc.map.preBuild) return;
    var btns = document.querySelectorAll('#picker .pick');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('on', btns[i].getAttribute('data-type') === type);
    }
    sc.map.preBuild(type);
  }

  function pause() {
    var sc = sceneOf();
    var TD = game();
    if (!sc || !sc.panel || !sc.panel.btn_pause) return;
    sc.panel.btn_pause.onClick();
    var btn = document.getElementById('pauseBtn');
    if (btn) btn.textContent = (TD && sc.state === 2) ? 'Continue' : 'Pause';
  }

  function upgrade() {
    var sc = sceneOf();
    if (!sc || !sc.map || !sc.map.selected_building) return;
    sc.map.selected_building.tryToUpgrade(sc.panel && sc.panel.btn_upgrade);
  }

  function sell() {
    var sc = sceneOf();
    if (!sc || !sc.map || !sc.map.selected_building) return;
    sc.map.selected_building.tryToSell();
  }

  function restart() {
    var sc = sceneOf();
    if (!sc || !sc.panel || !sc.panel.btn_restart || !sc.panel.btn_restart.is_visiable) return;
    sc.panel.btn_restart.onClick();
  }

  // The board keeps its own shape and is drawn as large as the space beside or
  // under the strip allows, never larger than the original 640x560.
  function fit() {
    var box = document.getElementById('wrapper');
    if (!box) return;
    function room(edge) {
      return Math.min(640, box.clientWidth - edge, (box.clientHeight - edge) * 640 / 560);
    }
    // Drawn small, the numbers on the board are too tiny to read: the strip repeats them.
    var small = room(18) < 560;
    document.body.classList.toggle('small', small);
    box.style.setProperty('--board', Math.max(160, Math.floor(room(small ? 10 : 18))) + 'px');
  }

  // The strip says what the board says: money, life, score and wave, and
  // whether Pause or Restart is what the game offers now.
  function sync() {
    var TD = game(), sc = sceneOf();
    if (!TD || !sc || !sc.panel) return;
    var line = document.getElementById('readout');
    var words = [TD._t('panel_money_title') + TD.money, TD._t('panel_life_title') + TD.life,
      TD._t('panel_score_title') + TD.score, TD._t('wave_info', [sc.wave])];
    var key = words.join('|');
    if (line && line.getAttribute('data-now') !== key) {
      line.setAttribute('data-now', key);
      line.textContent = '';
      words.forEach(function (w) {
        var s = document.createElement('span');
        s.textContent = w;
        line.appendChild(s);
      });
    }
    var ps = document.getElementById('pauseBtn'), rs = document.getElementById('restartBtn');
    var label = sc.state === 2 ? 'Continue' : 'Pause';
    if (ps && ps.textContent !== label) ps.textContent = label;
    if (rs) rs.disabled = !(sc.panel.btn_restart && sc.panel.btn_restart.is_visiable);
  }

  function init() {
    var wrap = document.getElementById('picker');
    if (!wrap) return;
    wrap.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      if (t.classList.contains('pick')) {
        e.preventDefault();
        pick(t.getAttribute('data-type'));
      }
    });
    var up = document.getElementById('upBtn');
    var sl = document.getElementById('sellBtn');
    var ps = document.getElementById('pauseBtn');
    if (up) up.addEventListener('click', function (e) { e.preventDefault(); upgrade(); });
    if (sl) sl.addEventListener('click', function (e) { e.preventDefault(); sell(); });
    if (ps) ps.addEventListener('click', function (e) { e.preventDefault(); pause(); });
    var rs = document.getElementById('restartBtn');
    if (rs) rs.addEventListener('click', function (e) { e.preventDefault(); restart(); });
    wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    fit();
    window.addEventListener('resize', fit);
    if (window.ResizeObserver) new ResizeObserver(fit).observe(document.getElementById('wrapper'));
    sync();
    setInterval(sync, 250);
  }

  root.Touch = { init: init, pick: pick };
})(window);
