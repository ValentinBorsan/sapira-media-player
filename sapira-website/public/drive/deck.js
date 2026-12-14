/* Sapira Web artwork renderer adapted for Drive's active audio element. */
window.createDriveDeck=function(host,getMedia){
 const root=host.attachShadow({mode:'open'});root.append(document.getElementById('web-deck').content.cloneNode(true));
 host.hidden=false;
 const byId=id=>root.getElementById(id), reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
 const stage=byId('s-art');stage.classList.add('has-audio');
 // Lay the instrument out once at its design size, then fit both axes to its frame.
 function fitFrame(){
   // Sapira Drive artwork fit 1.0
   const compact = matchMedia('(max-width:700px)').matches && !!host.closest('.now');
   host.dataset.driveCompact = String(compact);
   // Sapira Drive Ambient Artwork Fit 1.1
   const ambient = !!host.closest('#ambient-art');
   host.dataset.driveAmbient = String(ambient);
   const wide = (compact || ambient) && ['reel','cassette'].includes(host.dataset.driveArtwork);
   host.dataset.driveWide = String(wide);
   const scale = Math.min(host.clientWidth / 360, host.clientHeight / (wide ? 230 : 360));
   if (scale > 0) stage.style.setProperty('--drive-deck-scale', String(scale));
 }
 fitFrame();
 if (typeof ResizeObserver === 'function') {
   const frameObserver = new ResizeObserver(fitFrame);
   frameObserver.observe(host);
   window.addEventListener('resize', fitFrame);
 } else {
   window.addEventListener('resize', fitFrame);
 }

 let activeDeck='',vinylRpm=33,isScrubbingStage=false,curTiltX=0,curTiltY=0;
  const audioArt = byId("audio-art");
  const audioViz = byId("audio-viz");
  const audioDisc = byId("audio-disc");
  const vinylTonearm = byId("vinyl-tonearm");
  const cdLaserSled = byId("cd-laser-sled");
  const cdLaserLens = byId("cd-laser-lens");
  const deckCassette = byId("deck-cassette");
  const deckReel = byId("deck-reel");
  const auroraCanvas = byId("aurora-canvas");
  const auroraCtx = auroraCanvas ? auroraCanvas.getContext("2d") : null;

  // Cassette sub-elements
  const cassetteStamp = byId("cassette-stamp");
  const cassetteTitle = byId("cassette-title");
  const cassetteSub = byId("cassette-sub");
  const cassettePackL = byId("cassette-pack-l");
  const cassettePackR = byId("cassette-pack-r");
  const cassetteHubL = byId("cassette-hub-l");
  const cassetteHubR = byId("cassette-hub-r");
  const cassetteScaleFill = byId("cassette-scale-fill");
  const cassetteVuLeds = byId("cassette-vu")
    ? [...byId("cassette-vu").querySelectorAll("i")]
    : [];
  const cassetteHead = byId("cassette-head");

  // Reel-to-Reel sub-elements
  const reelPackL = byId("reel-pack-l");
  const reelPackR = byId("reel-pack-r");
  const reelFlangeL = byId("reel-flange-l");
  const reelFlangeR = byId("reel-flange-r");
  const reelTensionL = byId("reel-tension-l");
  const reelTensionR = byId("reel-tension-r");
  const vuNeedleL = byId("vu-needle-l");
  const vuNeedleR = byId("vu-needle-r");
  const vuPeakLed = byId("vu-peak-led");
  const reelSpeedBadge = byId("reel-speed-badge");

  // Physics State
  let physicsRaf = null;
  let lastTs = 0;
  let platterAngle = 0;
  let platterVel = 0;
  let hubAngleL = 0;
  let hubAngleR = 0;
  let vuLeftDeg = -40;
  let vuRightDeg = -40;
  let auroraPhase = 0;
  const auroraMotes = [];
  let fftScratch = null;

 function sampleAudioBands(now,playing){
   const b=playing?.34+.22*Math.sin(now*6.2)+.12*Math.sin(now*12.4):0;
   return {sub:b*.9,bass:b,lowMid:b*.8,highMid:b*.7,treble:b*.5};
 }
  function parseThemeRgb(varName, fallback) {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue(varName)
      .trim();
    const parts = raw.split(",").map((n) => parseInt(n.trim(), 10));
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) return parts;
    return fallback;
  }

  function renderAuroraFrame(dt, nowSec, playing, bands) {
    if (!auroraCtx || !auroraCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = auroraCanvas.getBoundingClientRect();
    const targetW = Math.max(320, Math.round(rect.width * dpr));
    const targetH = Math.max(200, Math.round(rect.height * dpr));
    if (auroraCanvas.width !== targetW || auroraCanvas.height !== targetH) {
      auroraCanvas.width = targetW;
      auroraCanvas.height = targetH;
    }

    const w = auroraCanvas.width;
    const h = auroraCanvas.height;
    const cx = w * 0.5 + curTiltY * w * 0.012;
    const cy = h * 0.52 - curTiltX * h * 0.012;
    const minDim = Math.min(w, h);

    const [r1, g1, b1] = parseThemeRgb("--accent-rgb", [171, 201, 255]);
    const [r2, g2, b2] = parseThemeRgb("--accent-2-rgb", [147, 197, 253]);

    const speed = reduceMotion.matches ? 0 : playing ? 1 + bands.bass * 1.6 : 0.22;
    auroraPhase += dt * speed;

    auroraCtx.clearRect(0, 0, w, h);

    // 1. Deep atmospheric radial wash
    const bgGrad = auroraCtx.createRadialGradient(cx, cy, minDim * 0.04, cx, cy, minDim * 0.62);
    bgGrad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, ${(0.22 + bands.bass * 0.26).toFixed(3)})`);
    bgGrad.addColorStop(0.48, `rgba(${r2}, ${g2}, ${b2}, ${(0.09 + bands.lowMid * 0.14).toFixed(3)})`);
    bgGrad.addColorStop(1, "rgba(4, 5, 10, 0)");
    auroraCtx.fillStyle = bgGrad;
    auroraCtx.fillRect(0, 0, w, h);

    // 2. Four flowing silk harmonic aurora ribbons
    auroraCtx.save();
    auroraCtx.globalCompositeOperation = "screen";
    for (let layer = 0; layer < 4; layer++) {
      const phase = auroraPhase * (0.65 + layer * 0.22) + layer * 1.45;
      const amp = minDim * (0.06 + layer * 0.025 + bands.lowMid * 0.11 + bands.bass * 0.06);
      const yBase = cy + (layer - 1.5) * minDim * 0.055;
      const alpha = (0.14 + bands.highMid * 0.18) * (1 - layer * 0.14);

      const grad = auroraCtx.createLinearGradient(0, yBase - amp, w, yBase + amp);
      grad.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, 0)`);
      grad.addColorStop(0.28, `rgba(${r1}, ${g1}, ${b1}, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.72, `rgba(${r2}, ${g2}, ${b2}, ${(alpha * 1.15).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r2}, ${g2}, ${b2}, 0)`);

      auroraCtx.beginPath();
      const steps = 36;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * w;
        const env = Math.sin(u * Math.PI);
        const y =
          yBase +
          env *
            (Math.sin(u * 5.2 + phase) * amp * 0.68 +
              Math.cos(u * 9.4 - phase * 1.3) * amp * 0.32);
        if (i === 0) auroraCtx.moveTo(x, y);
        else auroraCtx.lineTo(x, y);
      }
      auroraCtx.strokeStyle = grad;
      auroraCtx.lineWidth = Math.max(2, minDim * (0.035 - layer * 0.005));
      auroraCtx.lineCap = "round";
      auroraCtx.stroke();
    }

    // 3. Harmonic Ferrofluid / Liquid Glass Orb
    const baseR = minDim * (0.19 + bands.bass * 0.055 + bands.sub * 0.03);
    const pts = 96;
    auroraCtx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const ang = (i / pts) * Math.PI * 2;
      const deform =
        Math.sin(ang * 3 + auroraPhase * 1.7) * minDim * (0.008 + bands.bass * 0.022) +
        Math.cos(ang * 5 - auroraPhase * 2.3) * minDim * (0.005 + bands.lowMid * 0.016) +
        Math.sin(ang * 8 + auroraPhase * 3.1) * minDim * (bands.treble * 0.012);
      const r = baseR + deform;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0) auroraCtx.moveTo(px, py);
      else auroraCtx.lineTo(px, py);
    }
    auroraCtx.closePath();

    const orbGrad = auroraCtx.createRadialGradient(
      cx - baseR * 0.32,
      cy - baseR * 0.34,
      baseR * 0.05,
      cx,
      cy,
      baseR * 1.18,
    );
    orbGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.72 + bands.treble * 0.24).toFixed(3)})`);
    orbGrad.addColorStop(0.34, `rgba(${r1}, ${g1}, ${b1}, 0.62)`);
    orbGrad.addColorStop(0.76, `rgba(${r2}, ${g2}, ${b2}, 0.26)`);
    orbGrad.addColorStop(1, `rgba(${r1}, ${g1}, ${b1}, 0.04)`);

    auroraCtx.fillStyle = orbGrad;
    auroraCtx.fill();
    auroraCtx.lineWidth = Math.max(1.4, minDim * 0.004);
    auroraCtx.strokeStyle = `rgba(255, 255, 255, ${(0.34 + bands.bass * 0.42).toFixed(3)})`;
    auroraCtx.stroke();

    // Inner orbital ring
    auroraCtx.beginPath();
    auroraCtx.ellipse(
      cx,
      cy,
      baseR * 1.42,
      baseR * 0.46,
      Math.sin(auroraPhase * 0.45) * 0.32,
      0,
      Math.PI * 2,
    );
    auroraCtx.strokeStyle = `rgba(${r1}, ${g1}, ${b1}, ${(0.18 + bands.highMid * 0.34).toFixed(3)})`;
    auroraCtx.lineWidth = Math.max(1, minDim * 0.003);
    auroraCtx.stroke();

    // 4. Starlight beat motes
    if (playing && !reduceMotion.matches && bands.bass > 0.42 && auroraMotes.length < 34) {
      const a = Math.random() * Math.PI * 2;
      auroraMotes.push({
        x: cx + Math.cos(a) * baseR * 0.9,
        y: cy + Math.sin(a) * baseR * 0.9,
        vx: Math.cos(a) * minDim * (0.08 + bands.bass * 0.18),
        vy: Math.sin(a) * minDim * (0.08 + bands.bass * 0.18),
        life: 1,
        size: Math.max(1.5, minDim * (0.004 + Math.random() * 0.005)),
      });
    }
    for (let i = auroraMotes.length - 1; i >= 0; i--) {
      const p = auroraMotes[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 0.95;
      if (p.life <= 0) {
        auroraMotes.splice(i, 1);
        continue;
      }
      auroraCtx.beginPath();
      auroraCtx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      auroraCtx.fillStyle = `rgba(255, 255, 255, ${(p.life * 0.75).toFixed(3)})`;
      auroraCtx.fill();
    }
    auroraCtx.restore();
  }

  function stepPhysics(now) {
    if (!stage.classList.contains("has-audio") || document.hidden) {
      physicsRaf = null;
      lastTs = 0;
      return;
    }

    if (window.__sapiraPerformance && !window.__sapiraPerformance.due(now, lastTs, "art")) {
      physicsRaf = requestAnimationFrame(stepPhysics); return;
    }
    const dt = lastTs ? Math.min(0.1, (now - lastTs) / 1000) : 0.016;
    lastTs = now;
    const nowSec = now / 1000;

    const media=getMedia(),playing=!media.paused && !media.ended;
    const rate = media.playbackRate || 1;
    const isStream = !Number.isFinite(media.duration);
    const dur =
      !isStream && Number.isFinite(media.duration) && media.duration > 0
        ? media.duration
        : 0;
    const prog = isStream
      ? 0.5
      : dur > 0
        ? Math.min(1, Math.max(0, media.currentTime / dur))
        : 0;
    const bands = sampleAudioBands(nowSec, playing);

    let keepAlive = playing;

    if (activeDeck === "vinyl") {
      const rpm = vinylRpm === 45 ? 45 : 100 / 3;
      const targetVel = playing && !reduceMotion.matches ? (rpm / 60) * 360 * rate : 0;
      const accel = playing ? 0.14 : 0.048;
      platterVel += (targetVel - platterVel) * accel;
      if (!playing && Math.abs(platterVel) < 0.35) platterVel = 0;

      if (!isScrubbingStage) {
        platterAngle = (platterAngle + platterVel * dt + 360) % 360;
        audioDisc?.style.setProperty("--vinyl-deg", `${platterAngle.toFixed(2)}deg`);
      }

      if (vinylTonearm) {
        const armDeg = playing || isScrubbingStage ? 2 + prog * 14.5 : -18;
        vinylTonearm.style.setProperty("--arm-deg", `${armDeg.toFixed(2)}deg`);
        vinylTonearm.classList.toggle("is-tracking", playing);
      }
      if (Math.abs(platterVel) > 0) keepAlive = true;
    } else if (activeDeck === "cd") {
      // Optical CLV disc spin (faster on inner tracks, smooth shimmer)
      const baseDegPerSec = (2.1 - prog * 0.75) * 360 * rate;
      const targetVel = playing && !reduceMotion.matches ? baseDegPerSec : 0;
      platterVel += (targetVel - platterVel) * (playing ? 0.1 : 0.04);
      if (!playing && Math.abs(platterVel) < 0.5) platterVel = 0;

      if (!isScrubbingStage) {
        platterAngle = (platterAngle + platterVel * dt + 360) % 360;
        audioDisc?.style.setProperty("--vinyl-deg", `${platterAngle.toFixed(2)}deg`);
      }
      if (cdLaserLens) {
        cdLaserLens.style.setProperty("--laser-pos", `${(prog * 100).toFixed(1)}%`);
        cdLaserLens.style.setProperty(
          "--laser-glow",
          (playing ? 0.55 + bands.treble * 0.45 : 0.2).toFixed(2),
        );
      }
      if (Math.abs(platterVel) > 0) keepAlive = true;
    } else if (activeDeck === "cassette") {
      // Conservation of tape area between supply (L) and take-up (R) reels
      const minR = 0.44;
      const maxR = 1.0;
      const rLeft = Math.sqrt(maxR * maxR - prog * (maxR * maxR - minR * minR));
      const rRight = Math.sqrt(minR * minR + prog * (maxR * maxR - minR * minR));

      cassettePackL?.style.setProperty("--pack-scale", rLeft.toFixed(3));
      cassettePackR?.style.setProperty("--pack-scale", rRight.toFixed(3));
      if (cassetteScaleFill) {
        cassetteScaleFill.style.width = `${(prog * 100).toFixed(1)}%`;
      }
      cassetteHead?.classList.toggle("is-engaged", playing);

      if (playing && !reduceMotion.matches) {
        const linearSpeed = 72 * rate;
        hubAngleL = (hubAngleL - (linearSpeed / rLeft) * dt + 360) % 360;
        hubAngleR = (hubAngleR - (linearSpeed / rRight) * dt + 360) % 360;
        cassetteHubL?.style.setProperty("--hub-deg", `${hubAngleL.toFixed(1)}deg`);
        cassetteHubR?.style.setProperty("--hub-deg", `${hubAngleR.toFixed(1)}deg`);
      }

      // 7-segment stereo peak meter
      const level = playing
        ? Math.min(1, Math.max(bands.bass * 1.1, bands.lowMid * 0.95))
        : 0;
      const litCount = Math.round(level * cassetteVuLeds.length);
      cassetteVuLeds.forEach((led, idx) => {
        led.classList.toggle("is-on", idx < litCount);
        led.classList.toggle("is-hot", idx >= 5 && idx < litCount);
      });
    } else if (activeDeck === "reel") {
      const minR = 0.42;
      const maxR = 0.96;
      const rLeft = Math.sqrt(maxR * maxR - prog * (maxR * maxR - minR * minR));
      const rRight = Math.sqrt(minR * minR + prog * (maxR * maxR - minR * minR));

      reelPackL?.style.setProperty("--pack-scale", rLeft.toFixed(3));
      reelPackR?.style.setProperty("--pack-scale", rRight.toFixed(3));

      if (reelSpeedBadge) {
        reelSpeedBadge.textContent =
          rate > 1.06 ? "30 IPS" : rate < 0.94 ? "7.5 IPS" : "15 IPS";
      }

      if (playing && !reduceMotion.matches) {
        const linearSpeed = 92 * rate;
        hubAngleL = (hubAngleL - (linearSpeed / rLeft) * dt + 360) % 360;
        hubAngleR = (hubAngleR - (linearSpeed / rRight) * dt + 360) % 360;
        reelFlangeL?.style.setProperty("--reel-deg", `${hubAngleL.toFixed(1)}deg`);
        reelFlangeR?.style.setProperty("--reel-deg", `${hubAngleR.toFixed(1)}deg`);
      }

      // Spring tension roller micro-bounce on bass transients
      const flexL = playing ? -bands.bass * 4.5 : 0;
      const flexR = playing ? -bands.lowMid * 4.0 : 0;
      reelTensionL?.setAttribute("transform", `translate(0 ${flexL.toFixed(2)})`);
      reelTensionR?.setAttribute("transform", `translate(0 ${flexR.toFixed(2)})`);

      // Ballistic Analog VU Needles (-42deg rest -> +38deg +3dB)
      const targetL = playing ? -40 + Math.min(1, bands.bass * 1.15 + bands.lowMid * 0.35) * 76 : -42;
      const targetR = playing ? -40 + Math.min(1, bands.lowMid * 0.65 + bands.highMid * 0.78) * 76 : -42;
      vuLeftDeg += (targetL - vuLeftDeg) * (targetL > vuLeftDeg ? 0.32 : 0.1);
      vuRightDeg += (targetR - vuRightDeg) * (targetR > vuRightDeg ? 0.32 : 0.1);

      vuNeedleL?.style.setProperty("--vu-deg", `${vuLeftDeg.toFixed(2)}deg`);
      vuNeedleR?.style.setProperty("--vu-deg", `${vuRightDeg.toFixed(2)}deg`);
      vuPeakLed?.classList.toggle("is-hot", playing && (vuLeftDeg > 20 || vuRightDeg > 20));

      if (Math.abs(vuLeftDeg - -42) > 0.4 || Math.abs(vuRightDeg - -42) > 0.4) {
        keepAlive = true;
      }
    } else if (activeDeck === "aurora") {
      renderAuroraFrame(dt, nowSec, playing, bands);
      keepAlive = !reduceMotion.matches;
    }

    if (keepAlive) {
      physicsRaf = requestAnimationFrame(stepPhysics);
    } else {
      physicsRaf = null;
      lastTs = 0;
    }
  }

  function ensurePhysicsLoop() {
    if (!stage.classList.contains("has-audio") || document.hidden) return;
    if (activeDeck === "aurora") {
      renderAuroraFrame(0.016, performance.now() / 1000, !getMedia().paused && !getMedia().ended, {
        sub: 0.1,
        bass: 0.12,
        lowMid: 0.1,
        highMid: 0.08,
        treble: 0.06,
      });
    }
    if (!physicsRaf) {
      lastTs = 0;
      physicsRaf = requestAnimationFrame(stepPhysics);
    }
  }

  function stopPhysicsLoop() {
    if (physicsRaf) cancelAnimationFrame(physicsRaf);
    physicsRaf = null;
    lastTs = 0;
  }

  // ═══════════════════════════════════════════════════════════════════════════

 let coverUrl='',themeCache='';
 function update(deck,cover,title,artist){
   const changed=deck!==activeDeck;
   if(changed){
    activeDeck=deck;audioArt.dataset.deck=deck;host.dataset.driveArtwork=deck;
    audioArt.classList.toggle('is-vinyl',deck==='vinyl');audioArt.classList.toggle('is-cd',deck==='cd');
    audioDisc.hidden=!['prism','vinyl','cd'].includes(deck);audioViz.hidden=true;
    vinylTonearm.hidden=deck!=='vinyl';cdLaserSled.hidden=deck!=='cd';deckCassette.hidden=deck!=='cassette';deckReel.hidden=deck!=='reel';auroraCanvas.hidden=deck!=='aurora';
   }
   const img=byId('art-image');
   if(cover!==coverUrl){coverUrl=cover;img.src=cassetteStamp.src=cover||'./sapira.svg';img.classList.toggle('cover-image',!!cover);cassetteStamp.classList.toggle('is-cover',!!cover);}
   cassetteTitle.textContent=title;cassetteSub.textContent=artist;
   if(themeCache!==document.documentElement.dataset.theme){themeCache=document.documentElement.dataset.theme;palette();}
   fitFrame();
   if(!physicsRaf||changed)ensurePhysicsLoop();
 }
 document.addEventListener('visibilitychange',()=>document.hidden?stopPhysicsLoop():ensurePhysicsLoop());
 const sampleCanvas=document.createElement('canvas');sampleCanvas.width=sampleCanvas.height=32;
 const sampleCtx=sampleCanvas.getContext('2d',{willReadFrequently:true});
  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        case b:
          h = (r - g) / d + 4;
          break;
      }
      h /= 6;
    }
    return [h * 360, s, l];
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  function rgbHex([r, g, b]) {
    return (
      "#" +
      [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")
    );
  }

  function extractPaletteFromSource(sourceEl) {
    if (!sampleCtx || !sourceEl) return null;
    try {
      sampleCtx.clearRect(0, 0, 32, 32);
      sampleCtx.drawImage(sourceEl, 0, 0, 32, 32);
      const { data } = sampleCtx.getImageData(0, 0, 32, 32);
      const buckets = Array.from({ length: 12 }, () => ({
        weight: 0,
        hSum: 0,
        sSum: 0,
      }));
      let totalChroma = 0;

      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
        if (l < 0.08 || l > 0.94 || s < 0.12) continue;
        const weight = s * (1 - Math.abs(l - 0.5) * 1.35);
        if (weight <= 0) continue;
        const idx = Math.min(11, Math.floor(h / 30));
        buckets[idx].weight += weight;
        buckets[idx].hSum += h * weight;
        buckets[idx].sSum += s * weight;
        totalChroma += weight;
      }

      if (totalChroma < 1.5) {
        return {
          accent: [225, 231, 239],
          accent2: [186, 230, 253],
          art: "#262c3a",
          wash: "#1e2230",
        };
      }

      buckets.sort((a, b) => b.weight - a.weight);
      const primary = buckets[0];
      const baseHue = primary.hSum / primary.weight;
      const baseSat = Math.min(0.88, Math.max(0.58, (primary.sSum / primary.weight) * 1.15));
      const secondBucket = buckets[1]?.weight > primary.weight * 0.28 ? buckets[1] : null;
      const secondHue = secondBucket
        ? secondBucket.hSum / secondBucket.weight
        : (baseHue + 34) % 360;

      const accentRgb = hslToRgb(baseHue, baseSat, 0.78);
      const accent2Rgb = hslToRgb(secondHue, Math.min(0.9, baseSat * 1.05), 0.74);
      const artRgb = hslToRgb(baseHue, Math.min(0.55, baseSat * 0.75), 0.22);
      const washRgb = hslToRgb(baseHue, Math.min(0.5, baseSat * 0.7), 0.16);

      return {
        accent: accentRgb,
        accent2: accent2Rgb,
        art: rgbHex(artRgb),
        wash: rgbHex(washRgb),
      };
    } catch {
      return null;
    }
  }


 function palette(){
   const img=byId('art-image'),p=themeCache==='ambient'&&coverUrl&&img.naturalWidth?extractPaletteFromSource(img):null;
   const values=p?{'--accent':rgbHex(p.accent),'--accent-rgb':p.accent.join(','),'--accent-2':rgbHex(p.accent2),'--accent-2-rgb':p.accent2.join(','),'--art':p.art,'--wash':p.wash}:{};
   for(const k of ['--accent','--accent-rgb','--accent-2','--accent-2-rgb','--art','--wash']){
    if(values[k])document.documentElement.style.setProperty(k,values[k]);else document.documentElement.style.removeProperty(k);
   }
 }
 byId('art-image').addEventListener('load',palette);
 return {update};
};
