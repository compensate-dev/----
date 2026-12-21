// 回廊环境声：雨、石阶脚步与檐下风铃全部由 Web Audio 实时合成。
// 不引入额外音频文件，进入三维回廊、首次手势或按键后即可发声。
const TAU = Math.PI * 2;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const random = (min, max) => min + Math.random() * (max - min);

function makeImpulse(context) {
  const seconds = 2.6;
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.7) * (1 - t * .42);
    }
  }
  return buffer;
}

// 5.2 秒无缝循环的粉噪底：末尾与开头交叉淡化，避免雨声循环出现接缝。
function makeRainNoise(context) {
  const seconds = 5.2;
  const fadeSeconds = .22;
  const length = Math.floor(context.sampleRate * seconds);
  const fade = Math.floor(context.sampleRate * fadeSeconds);
  const raw = new Float32Array(length + fade);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < raw.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = .99765 * b0 + white * .099046;
      b1 = .963 * b1 + white * .2965164;
      b2 = .57 * b2 + white * 1.0526913;
      raw[i] = clamp((b0 + b1 + b2 + white * .1848) * .27, -1, 1);
    }
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      if (i < fade) {
        const t = i / fade;
        data[i] = raw[i] * t + raw[length + i] * (1 - t);
      } else data[i] = raw[i];
    }
  }
  return buffer;
}

export function createAmbience() {
  let context = null;
  let master = null;
  let reverb = null;
  let environmentDry = null;
  let environmentWet = null;
  let noiseBuffer = null;
  let rainBed = null;
  let rainHiss = null;
  let rainBedGain = null;
  let rainHissGain = null;
  let persistent = [];
  const timers = new Set();
  let running = false;
  let scheduled = false;
  let garden = false;
  let environment = true;
  let disposed = false;
  let steps = 0, drips = 0, bells = 0;

  const raindropLevels = () => ({
    bed: environment ? (garden ? .2 : .16) : 0,
    hiss: environment ? (garden ? .065 : .05) : 0,
  });

  function panner(pan = 0) {
    if (context.createStereoPanner) {
      const node = context.createStereoPanner();
      node.pan.value = clamp(pan, -1, 1);
      return node;
    }
    return context.createGain();
  }

  function later(callback, delay) {
    if (disposed || !running) return 0;
    const id = setTimeout(() => {
      timers.delete(id);
      if (!disposed && running) callback();
    }, delay);
    timers.add(id);
    return id;
  }

  function stopSchedulers() {
    scheduled = false;
    for (const id of timers) clearTimeout(id);
    timers.clear();
  }

  function fadeMaster(target, timeConstant) {
    if (!context || !master) return;
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(target, now, timeConstant);
  }

  function fadeRain() {
    if (!context || !rainBedGain || !rainHissGain) return;
    const now = context.currentTime;
    const levels = raindropLevels();
    rainBedGain.gain.cancelScheduledValues(now);
    rainHissGain.gain.cancelScheduledValues(now);
    rainBedGain.gain.setTargetAtTime(levels.bed, now, .55);
    rainHissGain.gain.setTargetAtTime(levels.hiss, now, .55);
  }

  function fadeEnvironment() {
    if (!context || !environmentDry || !environmentWet) return;
    const now = context.currentTime;
    const level = environment ? 1 : .0001;
    environmentDry.gain.cancelScheduledValues(now);
    environmentWet.gain.cancelScheduledValues(now);
    environmentDry.gain.setTargetAtTime(level, now, .32);
    environmentWet.gain.setTargetAtTime(level, now, .32);
  }

  function startRain() {
    const levels = raindropLevels();

    rainBed = context.createBufferSource();
    rainBed.buffer = noiseBuffer;
    rainBed.loop = true;
    rainBed.playbackRate.value = .93;
    const bedHigh = context.createBiquadFilter();
    bedHigh.type = 'highpass';
    bedHigh.frequency.value = 170;
    bedHigh.Q.value = .22;
    const bedLow = context.createBiquadFilter();
    bedLow.type = 'lowpass';
    bedLow.frequency.value = 4300;
    bedLow.Q.value = .18;
    rainBedGain = context.createGain();
    rainBedGain.gain.value = .0001;
    rainBed.connect(bedHigh).connect(bedLow).connect(rainBedGain).connect(environmentDry);
    const bedSend = context.createGain();
    bedSend.gain.value = .15;
    rainBedGain.connect(bedSend).connect(environmentWet);

    rainHiss = context.createBufferSource();
    rainHiss.buffer = noiseBuffer;
    rainHiss.loop = true;
    rainHiss.playbackRate.value = 1.11;
    rainHiss.detune.value = 90;
    const hissBand = context.createBiquadFilter();
    hissBand.type = 'bandpass';
    hissBand.frequency.value = 2700;
    hissBand.Q.value = .58;
    rainHissGain = context.createGain();
    rainHissGain.gain.value = .0001;
    const hissPan = panner(-.18);
    rainHiss.connect(hissBand).connect(rainHissGain).connect(hissPan).connect(environmentDry);
    const hissSend = context.createGain();
    hissSend.gain.value = .065;
    hissPan.connect(hissSend).connect(environmentWet);

    const bedLfo = context.createOscillator();
    bedLfo.frequency.value = .085;
    const bedLfoGain = context.createGain();
    bedLfoGain.gain.value = .022;
    bedLfo.connect(bedLfoGain).connect(rainBedGain.gain);

    const hissLfo = context.createOscillator();
    hissLfo.frequency.value = .127;
    const hissLfoGain = context.createGain();
    hissLfoGain.gain.value = .012;
    hissLfo.connect(hissLfoGain).connect(rainHissGain.gain);

    for (const node of [rainBed, rainHiss, bedLfo, hissLfo]) {
      persistent.push(node);
      node.start();
    }
    rainBedGain.gain.setTargetAtTime(levels.bed, context.currentTime + .05, 1.1);
    rainHissGain.gain.setTargetAtTime(levels.hiss, context.currentTime + .05, 1.1);
  }

  function ensureContext() {
    if (context || disposed) return context;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    context = new Audio({ latencyHint: 'interactive' });

    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = .018;
    compressor.release.value = .32;
    compressor.connect(context.destination);

    master = context.createGain();
    master.gain.value = .0001;
    master.connect(compressor);

    reverb = context.createConvolver();
    reverb.buffer = makeImpulse(context);
    const wet = context.createGain();
    wet.gain.value = .52;
    reverb.connect(wet).connect(master);

    environmentDry = context.createGain();
    environmentWet = context.createGain();
    environmentDry.gain.value = environment ? 1 : .0001;
    environmentWet.gain.value = environment ? 1 : .0001;
    environmentDry.connect(master);
    environmentWet.connect(reverb);

    noiseBuffer = makeRainNoise(context);
    startRain();
    return context;
  }

  function scheduleDrips() {
    if (!scheduled || !environment) return;
    later(() => {
      if (!scheduled || !environment) return;
      if (context?.state === 'running') playDrip();
      scheduleDrips();
    }, random(180, 880));
  }

  function scheduleBell(delay = random(1200, 2800)) {
    if (!scheduled || !environment) return;
    later(() => {
      if (!scheduled || !environment) return;
      if (context?.state === 'running') {
        const burst = Math.random() < .24;
        playBell(burst ? random(.64, .8) : random(.82, 1));
        if (burst) {
          later(() => { if (context?.state === 'running') playBell(random(.55, .75)); }, random(170, 430));
        }
      }
      scheduleBell(random(3200, 7600));
    }, delay);
  }

  function startSchedulers() {
    if (scheduled || disposed || !running || !environment) return;
    scheduled = true;
    scheduleDrips();
    scheduleBell();
  }

  function playDrip() {
    if (!context || !noiseBuffer || !running || !environment) return;
    drips++;
    const now = context.currentTime + .004;
    const duration = random(.035, .085);
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.playbackRate.value = random(.9, 1.2);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = random(1500, 3900);
    band.Q.value = random(2.8, 6.2);
    const gain = context.createGain();
    const peak = random(.04, .09);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    const pan = panner(random(-.72, .72));
    const send = context.createGain();
    send.gain.value = .2;
    source.connect(band).connect(gain).connect(pan);
    pan.connect(environmentDry);
    pan.connect(send).connect(environmentWet);
    source.start(now, random(0, 4), duration + .02);
    source.stop(now + duration + .03);
  }

  function playBell(strength = 1) {
    if (!context || !noiseBuffer || !running || !environment) return;
    bells++;
    const now = context.currentTime + .006;
    const scale = [1568, 1760, 1976, 2349];
    const base = scale[Math.floor(Math.random() * scale.length)] * random(.994, 1.006);
    const ratios = [1, 2.005, 2.72, 3.96];
    const gains = [.082, .043, .024, .012];
    const decays = [2.15, 1.42, .92, .62];
    const pan = panner(random(-.68, .68));
    const sum = context.createGain();
    sum.gain.value = .86;
    sum.connect(pan);
    pan.connect(environmentDry);
    const send = context.createGain();
    send.gain.value = .26;
    pan.connect(send).connect(environmentWet);

    for (let i = 0; i < ratios.length; i++) {
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = base * ratios[i];
      osc.detune.value = random(-7, 7);
      const gain = context.createGain();
      const peak = gains[i] * strength;
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + .006);
      gain.gain.exponentialRampToValueAtTime(.0001, now + decays[i]);
      osc.connect(gain).connect(sum);
      osc.start(now);
      osc.stop(now + decays[i] + .05);
    }

    // 铃舌轻碰金属的瞬态。
    const tick = context.createBufferSource();
    tick.buffer = noiseBuffer;
    const tickBand = context.createBiquadFilter();
    tickBand.type = 'bandpass';
    tickBand.frequency.value = random(3400, 4600);
    tickBand.Q.value = 3.2;
    const tickGain = context.createGain();
    tickGain.gain.setValueAtTime(.0001, now);
    tickGain.gain.exponentialRampToValueAtTime(.014 * strength, now + .003);
    tickGain.gain.exponentialRampToValueAtTime(.0001, now + .036);
    tick.connect(tickBand).connect(tickGain).connect(pan);
    tick.start(now, random(0, 4), .05);
    tick.stop(now + .055);
  }

  function footstep({ side = 1, strength = 1, wet = true } = {}) {
    if (!context || !noiseBuffer || !running || !environment || context.state !== 'running') return;
    steps++;
    const now = context.currentTime + .004;
    const pan = panner(side * .14 + random(-.025, .025));
    const send = context.createGain();
    send.gain.value = .1;
    pan.connect(environmentDry);
    pan.connect(send).connect(environmentWet);

    const stone = context.createBufferSource();
    stone.buffer = noiseBuffer;
    stone.playbackRate.value = random(.84, 1.12);
    const low = context.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = random(420, 680);
    low.Q.value = .72;
    const stoneGain = context.createGain();
    stoneGain.gain.setValueAtTime(.0001, now);
    stoneGain.gain.exponentialRampToValueAtTime(.17 * strength, now + .011);
    stoneGain.gain.exponentialRampToValueAtTime(.0001, now + .17);
    stone.connect(low).connect(stoneGain).connect(pan);
    stone.start(now, random(0, 4), .2);
    stone.stop(now + .22);

    const thump = context.createOscillator();
    thump.type = 'sine';
    const base = random(74, 96);
    thump.frequency.setValueAtTime(base, now);
    thump.frequency.exponentialRampToValueAtTime(base * .58, now + .115);
    const thumpGain = context.createGain();
    thumpGain.gain.setValueAtTime(.0001, now);
    thumpGain.gain.exponentialRampToValueAtTime(.125 * strength, now + .009);
    thumpGain.gain.exponentialRampToValueAtTime(.0001, now + .135);
    thump.connect(thumpGain).connect(pan);
    thump.start(now);
    thump.stop(now + .15);

    if (wet) {
      const scuff = context.createBufferSource();
      scuff.buffer = noiseBuffer;
      scuff.playbackRate.value = random(1, 1.28);
      const high = context.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = 1750;
      high.Q.value = .55;
      const scuffGain = context.createGain();
      scuffGain.gain.setValueAtTime(.0001, now);
      scuffGain.gain.exponentialRampToValueAtTime(.022 * strength, now + .005);
      scuffGain.gain.exponentialRampToValueAtTime(.0001, now + .055);
      scuff.connect(high).connect(scuffGain).connect(pan);
      scuff.start(now, random(0, 4), .075);
      scuff.stop(now + .08);
    }
  }

  function resume() {
    if (disposed) return;
    running = true;
    const ctx = ensureContext();
    if (!ctx) return;
    const ready = () => {
      if (!running || ctx.state !== 'running') return;
      fadeMaster(.82, .32);
      fadeEnvironment();
      fadeRain();
      startSchedulers();
    };
    const attempt = ctx.resume();
    if (ctx.state === 'running') ready();
    else attempt?.then(ready).catch(() => {});
  }

  function pause() {
    running = false;
    stopSchedulers();
    fadeMaster(.0001, .12);
  }

  function setGarden(next) {
    garden = !!next;
    if (running) fadeRain();
  }

  // 伴乐开启时整组回廊环境声退场；关闭伴乐后雨、檐铃与脚步一起恢复。
  function setEnvironment(next) {
    environment = !!next;
    if (!context) return;
    fadeEnvironment();
    fadeRain();
    if (!environment) stopSchedulers();
    else if (running) startSchedulers();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    running = false;
    stopSchedulers();
    for (const node of persistent) {
      try { node.stop(); } catch { /* 已停止的节点 */ }
    }
    persistent = [];
    if (context && context.state !== 'closed') context.close().catch(() => {});
    context = null;
    master = reverb = environmentDry = environmentWet = noiseBuffer = rainBed = rainHiss = rainBedGain = rainHissGain = null;
  }

  return {
    start: resume,
    resume,
    pause,
    dispose,
    footstep,
    setGarden,
    setEnvironment,
    status: () => ({
      created: !!context,
      running,
      state: context?.state || 'none',
      environment,
      steps,
      drips,
      bells,
    }),
  };
}
