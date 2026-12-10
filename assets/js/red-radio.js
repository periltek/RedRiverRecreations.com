/* The Red Radio - the retro tuner on the public pages.
   Paired with assets/css/red-radio.css. Configured by platform.json's radio block:
   a lineup of stable files (streams), one cacheToken, no autoplay and one audio
   element per page. A block with only streamUrl still plays as a one-track lineup. */
(function () {
  'use strict';

  var config = (window.RED_PLATFORM && window.RED_PLATFORM.radio) || null;
  if (!config || config.enabled === false) { return; }

  var page = document.body;
  var depth = Number((page && page.getAttribute('data-red-depth')) || 0);

  var streamUrl = String(config.streamUrl || '').trim();
  var cacheToken = String(config.cacheToken || '').trim();

  // A lineup plays in order. A block with only streamUrl still works: it becomes a
  // one-track lineup, so every path below has the same shape.
  var lineup = [];
  (function () {
    var list = Array.isArray(config.streams) ? config.streams : [];
    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      var url = typeof entry === 'string' ? entry : String((entry && entry.url) || '');
      url = url.trim();
      if (!url) { continue; }
      lineup.push({
        url: url,
        title: String((entry && entry.title) || '').trim(),
        token: String((entry && (entry.cacheToken || entry.token)) || cacheToken).trim()
      });
    }

    if (!lineup.length && streamUrl) {
      lineup.push({ url: streamUrl, title: '', token: cacheToken });
    }
  })();

  var trackIndex = 0;
  var stationTitle = String(config.title || 'The Red Radio').trim();
  var stationSubtitle = String(config.subtitle || 'Red River Gorge').trim();
  var artwork = String(config.artwork || '').trim();

  // volumePercent is 0-100; a hand-written volume of 0-1 is still accepted.
  var volumePercent = Number(config.volumePercent);
  if (!isFinite(volumePercent)) {
    volumePercent = typeof config.volume === 'number' ? config.volume * 100 : 80;
  }

  var volume = Math.max(0, Math.min(1, volumePercent / 100));

  var audio = null;
  var notice = null;
  var ui = null;
  var bubbleTimer = 0;
  var scrubbing = false;
  var failed = false;

  // Inside the app the webview hands playback to the native tuner, so two streams never run.
  var bridgePlaying = false;

  // ---- Small helpers ---------------------------------------------------------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text) { node.appendChild(document.createTextNode(text)); }
    return node;
  }

  function resolveUrl(url) {
    var value = String(url || '').trim();
    if (!value) { return ''; }
    if (/^(https:|data:)/i.test(value)) { return value; }
    if (/^[a-z]+:/i.test(value) || value.charAt(0) === '/') { return value; }

    var prefix = '';
    for (var i = 0; i < depth; i++) { prefix += '../'; }
    return prefix + value.replace(/^\.\//, '');
  }

  function trackSrc(track) {
    if (!track || !track.url) { return ''; }
    if (!track.token) { return track.url; }
    var joiner = track.url.indexOf('?') >= 0 ? '&' : '?';
    return track.url + joiner + 'v=' + encodeURIComponent(track.token);
  }

  function currentTrack() {
    return lineup[trackIndex] || null;
  }

  function trackTitle() {
    var track = currentTrack();
    return track && track.title ? track.title : stationTitle;
  }

  function formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) { return '0:00'; }
    var whole = Math.floor(seconds);
    return Math.floor(whole / 60) + ':' + ('0' + (whole % 60)).slice(-2);
  }

  function setStatus(text) {
    if (ui && ui.status) { ui.status.textContent = text; }
  }

  function setSignal(value) {
    if (ui && ui.widget) { ui.widget.setAttribute('data-signal', value); }
  }

  function bridged() {
    return !!(window.RedBridge && typeof window.RedBridge.request === 'function' &&
      window.RedBridge.isAttached && window.RedBridge.isAttached());
  }

  function isPlaying() {
    return bridged() ? bridgePlaying : (!!audio && !audio.paused);
  }

  // ---- Panel -----------------------------------------------------------------

  function openPanel() {
    if (!ui) { return; }
    ui.panel.hidden = false;
    ui.widget.setAttribute('data-state', 'open');
    ui.toggle.setAttribute('aria-expanded', 'true');
    measurePanel();
    updatePanelSide();
  }

  function closePanel() {
    if (!ui) { return; }
    ui.panel.hidden = true;
    ui.widget.setAttribute('data-state', 'closed');
    ui.toggle.setAttribute('aria-expanded', 'false');
  }

  // ---- Moving the set --------------------------------------------------------

  var drag = null;
  var suppressClick = false;
  var panelHeight = 0;

  function measurePanel() {
    panelHeight = ui && !ui.panel.hidden ? ui.panel.offsetHeight : 0;
  }

  // The set can be dragged by its cabinet or by the plate, open or closed, playing or not.
  // It leaves the corner anchors the first time it is moved and then keeps a left/top.
  function placeLauncher(left, top) {
    if (!ui) { return; }

    ui.widget.style.left = left + 'px';
    ui.widget.style.top = top + 'px';
    ui.widget.style.right = 'auto';
    ui.widget.style.bottom = 'auto';
    updatePanelSide(left, top);
  }

  // The tuner sits above the cabinet unless that would push it off the top of the page, in
  // which case it drops below. Sideways it hugs whichever half of the screen it is in.
  function updatePanelSide(left, top) {
    if (!ui) { return; }

    var rect = ui.widget.getBoundingClientRect();
    var x = typeof left === 'number' ? left : rect.left;
    var y = typeof top === 'number' ? top : rect.top;
    var aside = ui.panel.hidden ? 0 : (panelHeight || 250) + 14;

    ui.widget.setAttribute('data-drop', y - aside < 8 ? 'below' : 'above');
    ui.widget.setAttribute('data-align',
      x + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right');
  }

  function beginDrag(event) {
    if (!ui || (typeof event.button === 'number' && event.button > 0)) { return; }

    var rect = ui.widget.getBoundingClientRect();
    suppressClick = false;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false
    };

    measurePanel();
  }

  function moveDrag(event) {
    if (!drag || !ui || event.pointerId !== drag.id) { return; }

    var dx = event.clientX - drag.x;
    var dy = event.clientY - drag.y;

    // A press that does not travel is a click, not a drag, so the panel still opens.
    if (!drag.moved) {
      if (Math.abs(dx) + Math.abs(dy) < 4) { return; }
      drag.moved = true;
      suppressClick = true;
      document.documentElement.classList.add('red-radio-dragging');
    }

    // Keep the cabinet itself on screen with a little air at each edge.
    var maxLeft = Math.max(8, window.innerWidth - drag.width - 8);
    var maxTop = Math.max(8, window.innerHeight - drag.height - 8);
    placeLauncher(
      Math.max(8, Math.min(maxLeft, drag.left + dx)),
      Math.max(8, Math.min(maxTop, drag.top + dy))
    );
  }

  function endDrag() {
    if (!drag) { return; }

    if (drag.moved) {
      document.documentElement.classList.remove('red-radio-dragging');
    }

    drag = null;
  }

  window.addEventListener('pointermove', moveDrag);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  window.addEventListener('resize', function () {
    if (!ui || !ui.widget.style.left) { return; }

    var width = ui.widget.offsetWidth || 88;
    var height = ui.widget.offsetHeight || 48;
    placeLauncher(
      Math.max(8, Math.min(Math.max(8, window.innerWidth - width - 8),
        parseFloat(ui.widget.style.left) || 0)),
      Math.max(8, Math.min(Math.max(8, window.innerHeight - height - 8),
        parseFloat(ui.widget.style.top) || 0))
    );
    measurePanel();
  });

  function showBubble(text) {
    if (!ui || !ui.bubble) { return; }
    ui.bubble.textContent = text;
    ui.bubble.hidden = false;
    window.clearTimeout(bubbleTimer);
    bubbleTimer = window.setTimeout(function () {
      if (ui && ui.bubble) { ui.bubble.hidden = true; }
    }, 6000);
  }

  function updatePlate() {
    if (!ui) { return; }

    if (notice) {
      ui.plateTitle.textContent = notice.title;
      ui.platePlace.textContent = 'Notice';
      ui.panel.setAttribute('data-mode', 'notice');
      return;
    }

    ui.plateTitle.textContent = trackTitle();
    ui.platePlace.textContent = lineup.length > 1
      ? (trackIndex + 1) + ' of ' + lineup.length + ' \u00B7 ' + stationSubtitle
      : stationSubtitle;
    ui.panel.setAttribute('data-mode', 'station');
    ui.panel.setAttribute('data-track', String(trackIndex + 1));
  }

  function syncKnobs() {
    if (!ui) { return; }
    var playing = isPlaying();
    ui.toggle.textContent = playing ? '\u275A\u275A' : '\u25B8';
    ui.toggle.setAttribute('aria-label', playing ? 'Pause the radio' : 'Play the radio');
    ui.widget.setAttribute('data-playing', playing ? 'true' : 'false');
  }

  // ---- Audio -----------------------------------------------------------------

  function ensureAudio() {
    if (audio) { return audio; }

    audio = document.createElement('audio');
    audio.className = 'red-radio__audio';
    audio.preload = 'none';
    audio.volume = volume;
    audio.setAttribute('playsinline', '');

    audio.addEventListener('playing', function () {
      failed = false;
      setSignal('live');
      setStatus('On air.');
      syncKnobs();
    });
    audio.addEventListener('pause', function () {
      // A failed load also pauses; leave the failure message alone when it does.
      if (!audio.ended && !failed) { setStatus('Paused.'); }
      syncKnobs();
    });
    audio.addEventListener('loadedmetadata', onTime);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', function () {
      // The lineup rolls on by itself; a single file reports the end of the broadcast.
      if (lineup.length > 1) {
        stepTrack(1, true);
        return;
      }

      setStatus('That is the whole broadcast.');
      syncKnobs();
    });
    audio.addEventListener('error', fail);

    document.body.appendChild(audio);
    return audio;
  }

  function onTime() {
    if (!audio || !ui) { return; }

    ui.elapsed.textContent = formatTime(audio.currentTime);

    if (isFinite(audio.duration) && audio.duration > 0) {
      ui.tuner.disabled = false;
      if (!scrubbing) {
        ui.tuner.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
      }
    } else {
      // An unknown duration leaves the scrubber out of the way instead of guessing.
      ui.tuner.disabled = true;
    }
  }

  function playSource(src) {
    if (!src) {
      setStatus('Signal not set up yet.');
      setSignal('unset');
      showBubble('Signal not set up yet.');
      return;
    }

    if (bridged()) {
      bridgePlaying = true;
      setSignal('live');
      setStatus('Tuning\u2026');
      window.RedBridge.request('radio', {
        action: 'play',
        src: src,
        title: notice ? notice.title : trackTitle()
      });
      syncKnobs();
      return;
    }

    var a = ensureAudio();
    if (a.getAttribute('data-src') !== src) {
      a.setAttribute('data-src', src);
      a.src = src;
      a.load();
    }

    setStatus('Tuning\u2026');

    var attempt;
    try {
      attempt = a.play();
    } catch (error) {
      fail();
      return;
    }

    if (attempt && attempt.catch) { attempt.catch(fail); }
  }

  function fail() {
    failed = true;
    setSignal('error');
    closePanel();
    showBubble('Signal unavailable \u2014 try again in a moment.');
    setStatus('Signal unavailable.');

    if (audio) {
      // Let the next attempt load the file again rather than retry a failed buffer.
      audio.pause();
      audio.removeAttribute('data-src');
    }

    syncKnobs();
  }

  function resetPlayback() {
    failed = false;
    if (audio) {
      try { audio.pause(); } catch (error) { /* already stopped */ }
      audio.currentTime = 0;
      audio.removeAttribute('data-src');
      audio.removeAttribute('src');
      try { audio.load(); } catch (error) { /* nothing buffered */ }
    }

    if (ui) {
      ui.tuner.value = '0';
      ui.tuner.disabled = true;
      ui.elapsed.textContent = '0:00';
    }

    setSignal(lineup.length ? 'idle' : 'unset');
    setStatus(lineup.length ? 'Press play to tune in.' : 'Signal not set up yet.');
    syncKnobs();
  }

  function playCurrent() {
    if (notice) {
      playSource(notice.src);
      return;
    }

    playSource(trackSrc(currentTrack()));
  }

  function togglePlay() {
    if (bridged()) {
      openPanel();

      if (bridgePlaying) {
        bridgePlaying = false;
        setStatus('Paused.');
        syncKnobs();
        window.RedBridge.request('radio', { action: 'pause' });
        return;
      }

      playCurrent();
      return;
    }

    if (isPlaying()) {
      audio.pause();
      return;
    }

    openPanel();
    playCurrent();
  }

  function stopPlayback() {
    notice = null;
    updatePlate();

    if (bridged()) {
      bridgePlaying = false;
      window.RedBridge.request('radio', { action: 'stop' });
      if (ui) { ui.tuner.disabled = true; }
      setStatus('Press play to tune in.');
      syncKnobs();
      return;
    }

    resetPlayback();
  }

  function seekBy(seconds) {
    // The native tuner owns its own timeline, so rew/ff stay out of its way.
    if (bridged()) { return; }
    if (!audio || !isFinite(audio.duration) || audio.duration <= 0) { return; }
    audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + seconds));
    onTime();
  }

  /**
   * Moves through the lineup. With one track it returns false, so the buttons keep
   * their ten-second seek. When the set is playing the next track starts; when it is
   * paused the plate changes and play begins on the next tap.
   */
  function stepTrack(direction, autoplay) {
    if (lineup.length < 2) { return false; }

    trackIndex = (trackIndex + direction + lineup.length) % lineup.length;
    notice = null;
    updatePlate();

    if (autoplay || isPlaying()) {
      playSource(trackSrc(currentTrack()));
    } else {
      resetPlayback();
    }

    syncKnobs();
    return true;
  }

  // ---- Build -----------------------------------------------------------------

  function knob(action, glyph, label) {
    var button = el('button', 'red-radio__knob', glyph);
    button.type = 'button';
    button.setAttribute('data-action', action);
    button.setAttribute('aria-label', label);
    return button;
  }

  function build() {
    var widget = el('div', 'red-radio');
    widget.setAttribute('data-state', 'closed');
    widget.setAttribute('data-playing', 'false');
    widget.setAttribute('data-signal', lineup.length ? 'idle' : 'unset');

    var bubble = el('p', 'red-radio__bubble');
    bubble.hidden = true;
    bubble.setAttribute('role', 'status');

    var panel = el('section', 'red-radio__body');
    panel.id = 'red-radio-panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'The Red Radio');

    var plate = el('header', 'red-radio__plate');
    var plateTitle = el('strong', 'red-radio__plate-title', trackTitle());
    var platePlace = el('span', 'red-radio__plate-place', stationSubtitle);
    plate.appendChild(plateTitle);
    plate.appendChild(platePlace);
    if (artwork) { plate.style.backgroundImage = 'url("' + resolveUrl(artwork) + '")'; }

    var face = el('div', 'red-radio__face');
    var grille = el('div', 'red-radio__grille');
    grille.setAttribute('aria-hidden', 'true');

    var dial = el('div', 'red-radio__dial');
    var tuner = document.createElement('input');
    tuner.type = 'range';
    tuner.className = 'red-radio__tuner';
    tuner.min = '0';
    tuner.max = '1000';
    tuner.step = '1';
    tuner.value = '0';
    tuner.disabled = true;
    tuner.setAttribute('aria-label', 'Seek within the broadcast');

    var elapsed = el('output', 'red-radio__elapsed', '0:00');
    dial.appendChild(tuner);
    dial.appendChild(elapsed);

    var multiple = lineup.length > 1;
    var knobs = el('div', 'red-radio__knobs');
    var rewind = knob('rewind', '\u23EE', multiple ? 'Previous track' : 'Rewind ten seconds');
    var toggle = knob('toggle', '\u25B8', 'Play the radio');
    var stop = knob('stop', '\u25A2', 'Stop');
    var forward = knob('forward', '\u23ED', multiple ? 'Next track' : 'Forward ten seconds');
    knobs.appendChild(rewind);
    knobs.appendChild(toggle);
    knobs.appendChild(stop);
    knobs.appendChild(forward);

    var status = el('p', 'red-radio__status', lineup.length ? 'Press play to tune in.' : 'Signal not set up yet.');
    status.setAttribute('role', 'status');

    face.appendChild(grille);
    face.appendChild(dial);
    face.appendChild(knobs);
    face.appendChild(status);
    panel.appendChild(plate);
    panel.appendChild(face);

    var toggleButton = el('button', 'red-radio__toggle');
    toggleButton.type = 'button';
    toggleButton.setAttribute('aria-label', 'The Red Radio');
    toggleButton.setAttribute('aria-expanded', 'false');
    toggleButton.setAttribute('aria-controls', 'red-radio-panel');
    toggleButton.appendChild(el('span', 'red-radio__mark'));
    toggleButton.appendChild(el('span', 'red-radio__tuning'));
    toggleButton.appendChild(el('span', 'red-radio__signal'));

    widget.appendChild(bubble);
    widget.appendChild(panel);
    widget.appendChild(toggleButton);
    document.body.appendChild(widget);

    ui = {
      widget: widget,
      bubble: bubble,
      panel: panel,
      plate: plate,
      plateTitle: plateTitle,
      platePlace: platePlace,
      tuner: tuner,
      elapsed: elapsed,
      toggle: toggle,
      status: status
    };

    updatePlate();

    toggleButton.addEventListener('click', function (event) {
      // The click that ends a drag must not also open or close the panel.
      if (suppressClick) {
        suppressClick = false;
        event.preventDefault();
        return;
      }

      if (widget.getAttribute('data-state') === 'open') {
        closePanel();
      } else {
        openPanel();
      }
    });

    toggleButton.addEventListener('pointerdown', beginDrag);
    plate.addEventListener('pointerdown', beginDrag);

    toggle.addEventListener('click', togglePlay);
    stop.addEventListener('click', stopPlayback);
    rewind.addEventListener('click', function () {
      if (!stepTrack(-1, false)) { seekBy(-10); }
    });
    forward.addEventListener('click', function () {
      if (!stepTrack(1, false)) { seekBy(10); }
    });

    if (bridged()) {
      // The native tuner owns the timeline, but a lineup can still skip tracks.
      if (!multiple) {
        rewind.disabled = true;
        forward.disabled = true;
      }
      tuner.disabled = true;
    }

    tuner.addEventListener('input', function () {
      scrubbing = true;
      if (audio && isFinite(audio.duration) && audio.duration > 0) {
        elapsed.textContent = formatTime((Number(tuner.value) / 1000) * audio.duration);
      }
    });

    tuner.addEventListener('change', function () {
      if (audio && isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = (Number(tuner.value) / 1000) * audio.duration;
      }

      scrubbing = false;
      onTime();
    });

    panel.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' || event.keyCode === 27) {
        closePanel();
        toggleButton.focus();
      }
    });
  }

  // ---- Public handoff for a Flash notice --------------------------------------

  function playNotice(src, title) {
    var value = String(src || '').trim();
    if (!value) { return; }

    notice = { src: value, title: String(title || 'Notice') };
    updatePlate();
    openPanel();
    playSource(notice.src);
  }

  function clearNotice() {
    if (!notice) { return; }

    var noticeAudio = audio && audio.getAttribute('data-src') === notice.src;
    notice = null;
    updatePlate();

    if (noticeAudio) { resetPlayback(); }
  }

  window.RedRadio = {
    playNotice: playNotice,
    clearNotice: clearNotice,
    stop: stopPlayback,
    open: openPanel,
    close: closePanel,
    isPlaying: isPlaying,
    next: function () { stepTrack(1, false); },
    previous: function () { stepTrack(-1, false); },
    lineup: function () {
      return lineup.map(function (track) { return track.title || track.url; });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
