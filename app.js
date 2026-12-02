(() => {
  const canvas = document.getElementById('lyricCanvas');
  const ctx = canvas.getContext('2d');

  const audioInput = document.getElementById('audioInput');
  const fileDrop = document.getElementById('fileDrop');
  const audioFileName = document.getElementById('audioFileName');
  const audioOffsetInput = document.getElementById('audioOffset');
  const audioModeSelect = document.getElementById('audioMode');

  const presetSelect = document.getElementById('presetSelect');
  const resolutionSelect = document.getElementById('resolutionSelect');
  const tabNameInput = document.getElementById('tabNameInput');
  const funcSigInput = document.getElementById('funcSigInput');
  const toggleBlur = document.getElementById('toggleBlur');
  const toggleTilt = document.getElementById('toggleTilt');
  const toggleGlow = document.getElementById('toggleGlow');

  const lyricsEditor = document.getElementById('lyricsEditor');
  const tapSyncBtn = document.getElementById('tapSyncBtn');
  const resetTimingBtn = document.getElementById('resetTimingBtn');
  const tapOverlay = document.getElementById('tapOverlay');
  const tapNextLine = document.getElementById('tapNextLine');

  const previewBtn = document.getElementById('previewBtn');
  const stopBtn = document.getElementById('stopBtn');
  const exportBtn = document.getElementById('exportBtn');
  const timeReadout = document.getElementById('timeReadout');
  const progressWrap = document.getElementById('progressWrap');
  const progressFill = document.getElementById('progressFill');
  const progressText = document.getElementById('progressText');

  const PRESETS = {
    reff: [
      '0.4 | 2.6 | const sayang = ku.mohon.jangan.tolak.cintaku();',
      '3.3 | 2.6 | const jiwa = ragaku.ini.hanya.untukmu();',
      '6.2 | 2.8 | const aku = rela.berkorban.demi.cintamu.itu();',
      '9.3 | 2.3 | const biarlah = orang.berkata.apa();',
      '11.9 | 2.5 | let manusia = tiada.yang.sempurna();',
      '14.7 | 2.5 | const ku = terima.kau.apa.adanya();',
      '17.5 | 2.4 | const yang = penting.aku.bahagia();',
      '20.3 | 2.6 | return sayang.cinta.itu.buta();'
    ].join('\n'),
    full: [
      '0.4 | 2.7 | const salahkah = bila.aku.mencintaimu();',
      '3.4 | 2.8 | const dan = berharap.engkau.kan.jadi.milikku();',
      '6.5 | 3.1 | const walau = banyak.yang.bilang.tak.pantas();',
      '10.2 | 2.6 | const sayang = ku.mohon.jangan.tolak.cintaku();',
      '13.1 | 2.6 | const jiwa = ragaku.ini.hanya.untukmu();',
      '16.0 | 2.8 | const aku = rela.berkorban.demi.cintamu.itu();',
      '19.1 | 2.3 | const biarlah = orang.berkata.apa();',
      '21.7 | 2.5 | let manusia = tiada.yang.sempurna();',
      '24.5 | 2.5 | const ku = terima.kau.apa.adanya();',
      '27.3 | 2.4 | const yang = penting.aku.bahagia();',
      '30.1 | 2.6 | return sayang.cinta.itu.buta();'
    ].join('\n')
  };

  const state = {
    lines: [],
    audioBuffer: null,
    audioCtx: null,
    activeNodes: [],
    isPlaying: false,
    isExporting: false,
    isTapSync: false,
    tapIndex: 0,
    playStartPerf: 0,
    currentTime: 0,
    totalDuration: 24,
    rafId: null,
    cam: { x: 0, y: 0, zoom: 1.0, tiltX: 0, tiltY: 0 },
    lastDownloadUrl: null
  };

  const KEYWORDS = new Set(['export', 'async', 'function', 'const', 'let', 'return']);
  const TYPES = new Set(['Hati']);

  function parseLyrics() {
    const rawLines = lyricsEditor.value.split('\n').map(l => l.trim()).filter(Boolean);
    const parsed = [];
    for (const raw of rawLines) {
      const parts = raw.split('|').map(p => p.trim());
      if (parts.length >= 3) {
        const start = Math.max(0, parseFloat(parts[0]) || 0);
        const duration = Math.max(0.4, parseFloat(parts[1]) || 2.0);
        const code = parts.slice(2).join(' | ');
        parsed.push({ start, duration, code });
      } else {
        const lastEnd = parsed.length ? parsed[parsed.length - 1].start + parsed[parsed.length - 1].duration + 0.3 : 0.4;
        parsed.push({ start: lastEnd, duration: 2.4, code: raw });
      }
    }
    parsed.sort((a, b) => a.start - b.start);
    state.lines = parsed;
    const last = parsed[parsed.length - 1];
    state.totalDuration = last ? last.start + last.duration + 2.2 : 10;
    updateTimeReadout();
  }

  function tokenizeLine(code, isHeader = false) {
    const tokens = [];
    const regex = /([A-Za-z_][A-Za-z0-9_]*|[(){},.;:=]|\s+)/g;
    let match;
    let seenEquals = false;
    let chainIndex = 0;

    while ((match = regex.exec(code)) !== null) {
      const text = match[0];
      if (/^\s+$/.test(text)) {
        tokens.push({ text, color: '#cbd5e1' });
        continue;
      }

      if (text === '=') {
        seenEquals = true;
        tokens.push({ text, color: '#7dd3fc' });
        continue;
      }

      if (KEYWORDS.has(text)) {
        tokens.push({ text, color: '#c77dff', glow: '#b55cff' });
        continue;
      }

      if (TYPES.has(text)) {
        tokens.push({ text, color: '#4fe3ff', glow: '#38bdf8' });
        continue;
      }

      if (text === '(' || text === ')') {
        tokens.push({ text, color: '#ffd65a', glow: '#f5b700' });
        continue;
      }

      if (text === '{' || text === '}' || text === ':' || text === ',' || text === ';') {
        tokens.push({ text, color: text === '{' || text === '}' ? '#ffd65a' : '#8da2c0' });
        continue;
      }

      if (text === '.') {
        tokens.push({ text, color: '#67e8f9' });
        continue;
      }

      if (isHeader) {
        if (text === 'aku') {
          tokens.push({ text, color: '#ff6b8b', glow: '#ff4778' });
        } else {
          tokens.push({ text, color: '#ffd65a', glow: '#f5b700' });
        }
        continue;
      }

      if (!seenEquals && !code.trimStart().startsWith('return')) {
        tokens.push({ text, color: '#ffd65a', glow: '#f5b700' });
      } else {
        const isEven = chainIndex % 2 === 0;
        chainIndex++;
        tokens.push({
          text,
          color: isEven ? '#ff5a79' : '#4fe3ff',
          glow: isEven ? '#ff3b6b' : '#22d3ee'
        });
      }
    }
    return tokens;
  }

  function buildDisplayLines() {
    const fnName = (funcSigInput.value || 'cintaItuButa').trim();
    const header = [
      { kind: 'header', lineNum: 1, code: `export async function ${fnName}(`, indent: 0 },
      { kind: 'header', lineNum: 2, code: '  aku: Hati,', indent: 0 },
      { kind: 'header', lineNum: 3, code: ') {', indent: 0 }
    ];
    const body = state.lines.map((item, idx) => ({
      kind: 'lyric',
      index: idx,
      lineNum: idx + 4,
      code: '  ' + item.code,
      start: item.start,
      duration: item.duration
    }));
    const footer = [
      { kind: 'footer', lineNum: body.length + 4, code: '}' }
    ];
    return [...header, ...body, ...footer];
  }

  function getTypedInfo(line, t) {
    if (line.kind === 'header') {
      return { visibleCount: line.code.length, progress: 1, isActive: false, isDone: true };
    }
    if (line.kind === 'footer') {
      const lastLyric = state.lines[state.lines.length - 1];
      const showAt = lastLyric ? lastLyric.start + lastLyric.duration * 0.9 : 0;
      return {
        visibleCount: t >= showAt ? line.code.length : 0,
        progress: t >= showAt ? 1 : 0,
        isActive: false,
        isDone: t >= showAt
      };
    }

    if (t < line.start) {
      return { visibleCount: 0, progress: 0, isActive: false, isDone: false };
    }

    const elapsed = t - line.start;
    const rawP = Math.min(1, elapsed / line.duration);
    // Smooth typing curve with tiny ease
    const p = rawP < 1 ? 0.12 * rawP + 0.88 * (1 - Math.pow(1 - rawP, 1.35)) : 1;
    const prefixLen = 2; // two-space indent
    const typableLen = Math.max(0, line.code.length - prefixLen);
    const typedChars = Math.floor(p * typableLen);
    return {
      visibleCount: prefixLen + typedChars,
      progress: rawP,
      isActive: rawP < 1,
      isDone: rawP >= 1
    };
  }

  function findActiveLineIndex(t) {
    for (let i = 0; i < state.lines.length; i++) {
      const l = state.lines[i];
      const next = state.lines[i + 1];
      if (t >= l.start && (!next || t < next.start)) {
        return i;
      }
    }
    if (state.lines.length && t < state.lines[0].start) return 0;
    return Math.max(0, state.lines.length - 1);
  }

  function easeLerp(current, target, factor) {
    return current + (target - current) * factor;
  }

  function drawRoundedRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function renderFrame(t) {
    const W = canvas.width;
    const H = canvas.height;
    const scaleFactor = W / 1080;

    // Background gradient
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 40 * scaleFactor, W * 0.5, H * 0.5, H * 0.78);
    bgGrad.addColorStop(0, '#161c2c');
    bgGrad.addColorStop(0.55, '#0d111b');
    bgGrad.addColorStop(1, '#07090f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle ambient colored glow behind code
    const amb = ctx.createRadialGradient(W * 0.55, H * 0.48, 20, W * 0.55, H * 0.48, 520 * scaleFactor);
    amb.addColorStop(0, 'rgba(79, 227, 255, 0.08)');
    amb.addColorStop(0.5, 'rgba(255, 90, 121, 0.04)');
    amb.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = amb;
    ctx.fillRect(0, 0, W, H);

    const displayLines = buildDisplayLines();
    const activeLyricIdx = findActiveLineIndex(t);
    const activeDisplayIdx = activeLyricIdx + 3; // after 3 header lines

    // Auto-fit font size so longest lyric fits comfortably inside editor window
    let fontSize = 31 * scaleFactor;
    const maxAllowedCodeWidth = 910 * scaleFactor;
    ctx.font = `500 ${fontSize}px "JetBrains Mono", Consolas, monospace`;
    let longestWidth = 0;
    for (const dl of displayLines) {
      longestWidth = Math.max(longestWidth, ctx.measureText(dl.code).width);
    }
    if (longestWidth > maxAllowedCodeWidth) {
      fontSize = fontSize * (maxAllowedCodeWidth / longestWidth);
    }

    const lineHeight = Math.max(48 * scaleFactor, fontSize * 1.78);
    const codeOriginX = 114 * scaleFactor;
    const gutterX = 64 * scaleFactor;
    const codeOriginY = 330 * scaleFactor;

    ctx.font = `500 ${fontSize}px "JetBrains Mono", Consolas, monospace`;
    ctx.textBaseline = 'middle';

    // Measure cursor position on active line
    const activeLine = displayLines[activeDisplayIdx] || displayLines[3];
    const activeInfo = getTypedInfo(activeLine, t);
    const activeVisibleText = activeLine.code.slice(0, activeInfo.visibleCount);
    const cursorWidth = ctx.measureText(activeVisibleText).width;
    const cursorWorldX = codeOriginX + cursorWidth;
    const cursorWorldY = codeOriginY + activeDisplayIdx * lineHeight;

    // Determine target camera (intro -> follow cursor -> outro zoom out)
    const lastLyric = state.lines[state.lines.length - 1];
    const outroStart = lastLyric ? lastLyric.start + lastLyric.duration + 0.25 : state.totalDuration;
    const isIntro = t < 0.35;
    const isOutro = t >= outroStart;

    let targetZoom = 1.62;
    let targetX = cursorWorldX - 60 * scaleFactor;
    let targetY = cursorWorldY;
    let targetTilt = toggleTilt.checked ? -0.055 : 0;

    if (isIntro) {
      targetZoom = 1.25;
      targetX = codeOriginX + 260 * scaleFactor;
      targetY = codeOriginY + 2 * lineHeight;
      targetTilt = toggleTilt.checked ? -0.04 : 0;
    } else if (isOutro) {
      targetZoom = 0.94;
      targetX = codeOriginX + 365 * scaleFactor;
      targetY = codeOriginY + (displayLines.length * 0.42) * lineHeight;
      targetTilt = 0;
    } else {
      // Gentle rhythmic micro-motion while typing
      targetTilt = toggleTilt.checked ? -0.055 + Math.sin(t * 2.1) * 0.014 : 0;
    }

    state.cam.x = easeLerp(state.cam.x || targetX, targetX, 0.11);
    state.cam.y = easeLerp(state.cam.y || targetY, targetY, 0.11);
    state.cam.zoom = easeLerp(state.cam.zoom || targetZoom, targetZoom, 0.09);
    state.cam.tiltX = easeLerp(state.cam.tiltX, targetTilt, 0.08);

    ctx.save();
    ctx.translate(W * 0.52, H * 0.5);
    ctx.scale(state.cam.zoom, state.cam.zoom);
    if (toggleTilt.checked) {
      ctx.transform(1, state.cam.tiltX * 0.45, -state.cam.tiltX * 0.12, 1, 0, 0);
    }
    ctx.translate(-state.cam.x, -state.cam.y);

    // Editor Window Card
    const winX = 24 * scaleFactor;
    const winY = 120 * scaleFactor;
    const winW = 1040 * scaleFactor;
    const winH = (displayLines.length * lineHeight + 290 * scaleFactor);

    ctx.save();
    ctx.fillStyle = '#0f1420';
    ctx.strokeStyle = 'rgba(130, 160, 220, 0.18)';
    ctx.lineWidth = 2 * scaleFactor;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 45 * scaleFactor;
    drawRoundedRect(ctx, winX, winY, winW, winH, 22 * scaleFactor);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();
    ctx.restore();

    // Top tab bar
    const tabName = (tabNameInput.value || 'cintaItuButa.ts').trim();
    ctx.fillStyle = '#151b2b';
    drawRoundedRect(ctx, winX + 2 * scaleFactor, winY + 2 * scaleFactor, winW - 4 * scaleFactor, 72 * scaleFactor, 20 * scaleFactor);
    ctx.fill();

    // Active tab pill (auto-sized to tab name)
    ctx.font = `500 ${22 * scaleFactor}px "Inter", system-ui, sans-serif`;
    const tabTextW = ctx.measureText(tabName).width;
    const tabPillW = Math.max(240 * scaleFactor, tabTextW + 108 * scaleFactor);
    ctx.fillStyle = '#0f1420';
    drawRoundedRect(ctx, winX + 26 * scaleFactor, winY + 14 * scaleFactor, tabPillW, 58 * scaleFactor, 12 * scaleFactor);
    ctx.fill();
    ctx.strokeStyle = 'rgba(79, 227, 255, 0.35)';
    ctx.lineWidth = 1.5 * scaleFactor;
    ctx.stroke();

    // TS badge
    ctx.fillStyle = '#3178c6';
    drawRoundedRect(ctx, winX + 46 * scaleFactor, winY + 28 * scaleFactor, 34 * scaleFactor, 28 * scaleFactor, 6 * scaleFactor);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${16 * scaleFactor}px "Inter", system-ui, sans-serif`;
    ctx.fillText('TS', winX + 52 * scaleFactor, winY + 43 * scaleFactor);

    // Tab title
    ctx.fillStyle = '#e6edf7';
    ctx.font = `500 ${22 * scaleFactor}px "Inter", system-ui, sans-serif`;
    ctx.fillText(tabName, winX + 94 * scaleFactor, winY + 43 * scaleFactor);

    // Breadcrumb bar
    ctx.fillStyle = '#7b8aa8';
    ctx.font = `500 ${19 * scaleFactor}px "Inter", system-ui, sans-serif`;
    ctx.fillText(`src  ›  TS  ${tabName}`, winX + 46 * scaleFactor, winY + 114 * scaleFactor);

    // Subtle divider
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1.5 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(winX + 24 * scaleFactor, winY + 142 * scaleFactor);
    ctx.lineTo(winX + winW - 24 * scaleFactor, winY + 142 * scaleFactor);
    ctx.stroke();

    // Render all code lines
    ctx.font = `500 ${fontSize}px "JetBrains Mono", Consolas, monospace`;

    for (let i = 0; i < displayLines.length; i++) {
      const line = displayLines[i];
      const y = codeOriginY + i * lineHeight;
      const info = getTypedInfo(line, t);
      const dist = Math.abs(i - activeDisplayIdx);
      const isFocused = !isOutro && i === activeDisplayIdx;

      if (info.visibleCount === 0 && line.kind === 'lyric') {
        // Still draw faint line number for upcoming lines? Better: draw only once started or keep subtle line number
        if (i > activeDisplayIdx + 1) continue;
      }

      // Active line highlight box
      if (isFocused) {
        ctx.save();
        ctx.fillStyle = 'rgba(68, 102, 168, 0.22)';
        ctx.strokeStyle = 'rgba(116, 168, 255, 0.45)';
        ctx.lineWidth = 2 * scaleFactor;
        drawRoundedRect(ctx, winX + 22 * scaleFactor, y - lineHeight * 0.46, winW - 44 * scaleFactor, lineHeight * 0.92, 8 * scaleFactor);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();

      // Depth-of-field blur & attenuation on non-focused lines
      if (toggleBlur.checked && !isOutro && !isFocused) {
        const blurPx = Math.min(5.5, dist * 1.45) * scaleFactor;
        if (blurPx > 0.4) {
          ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
        }
        ctx.globalAlpha = Math.max(0.32, 0.88 - dist * 0.14);
      } else {
        ctx.globalAlpha = 1;
      }

      // Line number
      const numStr = String(line.lineNum).padStart(2, '0');
      ctx.fillStyle = isFocused ? '#9db4d8' : '#46536e';
      ctx.fillText(numStr, gutterX, y);

      // Code tokens sliced to visibleCount
      if (info.visibleCount > 0) {
        const visibleCode = line.code.slice(0, info.visibleCount);
        const tokens = tokenizeLine(visibleCode, line.kind === 'header');
        let drawX = codeOriginX;

        for (const tok of tokens) {
          ctx.fillStyle = tok.color;
          if (toggleGlow.checked && tok.glow && (isFocused || isOutro)) {
            ctx.shadowColor = tok.glow;
            ctx.shadowBlur = (isFocused ? 18 : 10) * scaleFactor;
          } else {
            ctx.shadowBlur = 0;
          }
          ctx.fillText(tok.text, drawX, y);
          drawX += ctx.measureText(tok.text).width;
        }
      }

      // Blinking cursor on active line
      if (isFocused) {
        const blink = info.isActive || Math.floor(t * 2.6) % 2 === 0;
        if (blink) {
          const cx = codeOriginX + ctx.measureText(line.code.slice(0, info.visibleCount)).width + 2 * scaleFactor;
          ctx.shadowColor = '#ffffff';
          ctx.shadowBlur = 12 * scaleFactor;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx, y - fontSize * 0.62, 4 * scaleFactor, fontSize * 1.24);
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }

  function ensureAudioCtx() {
    if (!state.audioCtx) {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      state.audioCtx = new AudioContextCtor();
    }
    if (state.audioCtx.state === 'suspended') {
      state.audioCtx.resume();
    }
    return state.audioCtx;
  }

  function stopAudioNodes() {
    for (const node of state.activeNodes) {
      try {
        if (typeof node.stop === 'function') node.stop();
        node.disconnect();
      } catch (_) {}
    }
    state.activeNodes = [];
  }

  function scheduleSynthBacking(ac, destNode, durationSec) {
    // Progression G - C - Am - D (key of Cinta Itu Buta)
    const chords = [
      [196.00, 246.94, 293.66, 392.00], // G
      [261.63, 329.63, 392.00, 523.25], // C
      [220.00, 261.63, 329.63, 440.00], // Am
      [293.66, 369.99, 440.00, 587.33]  // D
    ];
    const masterGain = ac.createGain();
    masterGain.gain.value = 0.14;
    masterGain.connect(destNode);

    const beatDur = 2.6;
    const totalBeats = Math.ceil(durationSec / beatDur);
    const now = ac.currentTime;

    for (let i = 0; i < totalBeats; i++) {
      const chord = chords[i % chords.length];
      const startAt = now + i * beatDur;
      const stopAt = Math.min(now + durationSec, startAt + beatDur);

      for (const freq of chord) {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startAt);

        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(0.22, startAt + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.04, stopAt);

        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(startAt);
        osc.stop(stopAt + 0.05);
        state.activeNodes.push(osc, gain);
      }
    }
    state.activeNodes.push(masterGain);
  }

  function startAudioPlayback(destStreamNode = null) {
    stopAudioNodes();
    const mode = audioModeSelect.value;
    if (mode === 'mute') return;

    const ac = ensureAudioCtx();
    const output = ac.createGain();
    output.gain.value = 1.0;
    output.connect(ac.destination);
    if (destStreamNode) {
      output.connect(destStreamNode);
    }
    state.activeNodes.push(output);

    if (state.audioBuffer && mode !== 'synth') {
      const src = ac.createBufferSource();
      src.buffer = state.audioBuffer;
      const offset = Math.max(0, parseFloat(audioOffsetInput.value) || 0);
      src.connect(output);
      src.start(ac.currentTime, Math.min(offset, Math.max(0, state.audioBuffer.duration - 0.1)));
      state.activeNodes.push(src);
    } else {
      scheduleSynthBacking(ac, output, state.totalDuration);
    }
  }

  function updateTimeReadout() {
    timeReadout.textContent = `${state.currentTime.toFixed(1)}s / ${state.totalDuration.toFixed(1)}s`;
  }

  function stopPlayback() {
    state.isPlaying = false;
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    stopAudioNodes();
    if (state.isTapSync) {
      toggleTapSync(false);
    }
    previewBtn.textContent = '▶ Preview';
  }

  function startPreview() {
    if (state.isExporting) return;
    if (state.isPlaying) {
      stopPlayback();
      return;
    }
    parseLyrics();
    state.cam = { x: 0, y: 0, zoom: 0, tiltX: 0, tiltY: 0 };
    state.currentTime = 0;
    state.isPlaying = true;
    previewBtn.textContent = '⏸ Stop';
    startAudioPlayback(null);
    state.playStartPerf = performance.now();

    const tick = (now) => {
      if (!state.isPlaying) return;
      state.currentTime = (now - state.playStartPerf) / 1000;
      if (state.currentTime >= state.totalDuration) {
        state.currentTime = state.totalDuration;
        renderFrame(state.currentTime);
        updateTimeReadout();
        stopPlayback();
        return;
      }
      renderFrame(state.currentTime);
      updateTimeReadout();
      state.rafId = requestAnimationFrame(tick);
    };
    state.rafId = requestAnimationFrame(tick);
  }

  function pickMimeType() {
    const candidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    for (const mime of candidates) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }
    return '';
  }

  function applyResolution() {
    const [w, h] = resolutionSelect.value.split('x').map(Number);
    canvas.width = w || 1080;
    canvas.height = h || 1920;
    renderFrame(state.currentTime);
  }

  async function exportVideo() {
    if (state.isExporting) return;
    stopPlayback();
    parseLyrics();
    applyResolution();

    const mimeType = pickMimeType();
    if (!mimeType) {
      alert('Browser ini belum mendukung perekaman video MediaRecorder. Gunakan Chrome atau Edge terbaru.');
      return;
    }

    state.isExporting = true;
    exportBtn.disabled = true;
    previewBtn.disabled = true;
    progressWrap.hidden = false;
    progressFill.style.width = '0%';
    progressText.textContent = 'Merender & merekam video...';

    const ac = ensureAudioCtx();
    const audioDest = ac.createMediaStreamDestination();
    startAudioPlayback(audioDest);

    const canvasStream = canvas.captureStream(60);
    const tracks = [...canvasStream.getVideoTracks()];
    if (audioModeSelect.value !== 'mute') {
      tracks.push(...audioDest.stream.getAudioTracks());
    }
    const combinedStream = new MediaStream(tracks);

    const chunks = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: 8_000_000
    });

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise((resolve) => {
      recorder.onstop = () => resolve();
    });

    state.cam = { x: 0, y: 0, zoom: 0, tiltX: 0, tiltY: 0 };
    state.currentTime = 0;
    renderFrame(0);

    recorder.start(250);
    const startPerf = performance.now();

    const renderLoop = (now) => {
      if (!state.isExporting) return;
      const elapsed = (now - startPerf) / 1000;
      state.currentTime = Math.min(elapsed, state.totalDuration);
      renderFrame(state.currentTime);
      updateTimeReadout();

      const pct = Math.min(100, Math.round((state.currentTime / state.totalDuration) * 100));
      progressFill.style.width = `${pct}%`;
      progressText.textContent = `Merender video... ${pct}% (${state.currentTime.toFixed(1)}s / ${state.totalDuration.toFixed(1)}s)`;

      if (elapsed >= state.totalDuration) {
        stopAudioNodes();
        recorder.stop();
        return;
      }
      state.rafId = requestAnimationFrame(renderLoop);
    };

    state.rafId = requestAnimationFrame(renderLoop);
    await donePromise;

    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: mimeType });
    if (state.lastDownloadUrl) URL.revokeObjectURL(state.lastDownloadUrl);
    state.lastDownloadUrl = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = state.lastDownloadUrl;
    a.download = `cinta-itu-buta-lyric.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    progressFill.style.width = '100%';
    progressText.innerHTML = `Selesai! Video tersimpan sebagai <strong>cinta-itu-buta-lyric.${ext}</strong>. <a href="${state.lastDownloadUrl}" download="cinta-itu-buta-lyric.${ext}" style="color:#4fe3ff">Download ulang</a>`;

    state.isExporting = false;
    exportBtn.disabled = false;
    previewBtn.disabled = false;
  }

  function toggleTapSync(force) {
    const next = typeof force === 'boolean' ? force : !state.isTapSync;
    state.isTapSync = next;
    tapSyncBtn.classList.toggle('active', next);
    tapOverlay.hidden = !next;

    if (next) {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      parseLyrics();
      state.tapIndex = 0;
      tapNextLine.textContent = state.lines[0] ? `Baris 1: ${state.lines[0].code}` : '';
      if (!state.isPlaying) startPreview();
    }
  }

  function handleTapSpace() {
    if (!state.isTapSync || !state.isPlaying) return;
    if (state.tapIndex >= state.lines.length) return;

    const t = Math.max(0.1, Number(state.currentTime.toFixed(2)));
    const idx = state.tapIndex;
    state.lines[idx].start = t;

    if (idx > 0) {
      const prevGap = t - state.lines[idx - 1].start;
      state.lines[idx - 1].duration = Number(Math.max(0.6, prevGap * 0.88).toFixed(2));
    }

    lyricsEditor.value = state.lines
      .map(l => `${l.start.toFixed(2)} | ${l.duration.toFixed(2)} | ${l.code}`)
      .join('\n');

    state.tapIndex++;
    if (state.tapIndex < state.lines.length) {
      tapNextLine.textContent = `Baris ${state.tapIndex + 1}: ${state.lines[state.tapIndex].code}`;
    } else {
      tapNextLine.textContent = 'Semua baris selesai disinkronkan!';
      setTimeout(() => toggleTapSync(false), 900);
    }
  }

  async function loadAudioFile(file) {
    if (!file) return;
    audioFileName.textContent = `Memuat: ${file.name}...`;
    try {
      const buf = await file.arrayBuffer();
      const ac = ensureAudioCtx();
      state.audioBuffer = await ac.decodeAudioData(buf);
      audioFileName.textContent = `${file.name} (${state.audioBuffer.duration.toFixed(1)} dtk)`;
    } catch (err) {
      audioFileName.textContent = `Gagal membaca audio: ${file.name}`;
      console.error(err);
    }
  }

  // Event bindings
  fileDrop.addEventListener('click', () => audioInput.click());
  audioInput.addEventListener('change', (e) => loadAudioFile(e.target.files[0]));
  fileDrop.addEventListener('dragover', (e) => {
    e.preventDefault();
    fileDrop.classList.add('dragover');
  });
  fileDrop.addEventListener('dragleave', () => fileDrop.classList.remove('dragover'));
  fileDrop.addEventListener('drop', (e) => {
    e.preventDefault();
    fileDrop.classList.remove('dragover');
    loadAudioFile(e.dataTransfer.files[0]);
  });

  presetSelect.addEventListener('change', () => {
    lyricsEditor.value = PRESETS[presetSelect.value];
    parseLyrics();
    renderFrame(0);
  });

  resetTimingBtn.addEventListener('click', () => {
    lyricsEditor.value = PRESETS[presetSelect.value];
    parseLyrics();
    renderFrame(0);
  });

  resolutionSelect.addEventListener('change', applyResolution);
  lyricsEditor.addEventListener('input', () => {
    parseLyrics();
    if (!state.isPlaying) renderFrame(state.currentTime);
  });
  [tabNameInput, funcSigInput, toggleBlur, toggleTilt, toggleGlow].forEach(el => {
    el.addEventListener('input', () => {
      if (!state.isPlaying) renderFrame(state.currentTime);
    });
  });

  previewBtn.addEventListener('click', startPreview);
  stopBtn.addEventListener('click', () => {
    stopPlayback();
    state.currentTime = 0;
    renderFrame(0);
    updateTimeReadout();
  });
  exportBtn.addEventListener('click', exportVideo);
  tapSyncBtn.addEventListener('click', () => toggleTapSync());

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && state.isTapSync) {
      e.preventDefault();
      handleTapSpace();
    }
  });

  // Init
  lyricsEditor.value = PRESETS.reff;
  parseLyrics();
  state.cam = { x: 0, y: 0, zoom: 0, tiltX: 0, tiltY: 0 };
  renderFrame(4.8);
})();
