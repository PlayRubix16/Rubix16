import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Flag,
  HelpCircle,
  Mail,
  Settings,
  Users,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { BodyColors } from '../types/account';
import type { StudioBrick } from '../types/studio';
import { STUDIO_BASEPLATE_ID } from '../types/studio';
import { resolveBodyColors } from '../lib/avatars';
import { isRubix16Admin } from '../lib/badges';
import { detectSoftwareGl } from '../lib/r6Thumbnailer';
import {
  createClassicSkyTexture,
  createRobloxStudTextures,
  createSpawnLocationTexture,
} from '../lib/baseplateAssets';
import { createTintableStudTextures, sanitizeStudioBricks } from '../lib/studioAssets';
import {
  buildClassicSwordRig,
  buildGravityCoilRig,
  buildPaintBucketRig,
  CLASSIC_TOOLS,
  PAINT_SWATCHES,
  type ClassicToolId,
} from '../lib/clientTools';
import { Rubix16Logo } from './Rubix16Logo';
import { R6AvatarImage } from './R6AvatarImage';
import { AdminBadge } from './AdminBadge';

interface BaseplatePlayerProps {
  username: string;
  bodyColors: BodyColors;
  gameTitle?: string;
  creatorUsername?: string;
  customBricks?: StudioBrick[];
  customBaseplate?: boolean;
  onExit: () => void;
}

interface ChatMessage {
  id: number;
  sender: string;
  text: string;
  system?: boolean;
}

type CameraMode = 'classic' | 'follow';
type SensitivityLevel = 'low' | 'normal' | 'high';
type EmoteType = 'wave' | 'dance' | 'cheer' | 'laugh';

const SENSITIVITY_MULTIPLIER: Record<SensitivityLevel, number> = {
  low: 0.6,
  normal: 1.0,
  high: 1.55,
};

// Authentic 2016 Roblox Physics Constants (studs & studs/sec)
const GRAVITY = 196.2;
const WALK_SPEED = 16.0;
const JUMP_POWER = 50.0;
const BASEPLATE_HALF = 128; // 256 x 256 studs
const SPAWN_HALF = 3.0; // 6 x 6 stud SpawnLocation pad
const SPAWN_TOP_Y = 1.0;
const VOID_RESET_Y = -55;

// Classic 2016 Roblox in-game white triangle arrow cursor (matches ArrowFarCursor)
const ROBLOX_CURSOR_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">` +
    `<path d="M3 2 L17.5 13.8 L10.8 14.4 L7.2 20.5 Z" fill="#000000" fill-opacity="0.35" transform="translate(1,1.2)"/>` +
    `<path d="M3 2 L17.5 13.8 L10.8 14.4 L7.2 20.5 Z" fill="#ffffff" stroke="#1b1b1b" stroke-width="1.6" stroke-linejoin="round"/>` +
  `</svg>`
);
const ROBLOX_HOVER_CURSOR_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">` +
    `<path d="M3 2 L17.5 13.8 L10.8 14.4 L7.2 20.5 Z" fill="#000000" fill-opacity="0.38" transform="translate(1,1.2)"/>` +
    `<path d="M3 2 L17.5 13.8 L10.8 14.4 L7.2 20.5 Z" fill="#e8f6ff" stroke="#0074bd" stroke-width="1.6" stroke-linejoin="round"/>` +
  `</svg>`
);
const ROBLOX_CURSOR_CSS = `url("data:image/svg+xml,${ROBLOX_CURSOR_SVG}") 3 2, default`;
const ROBLOX_HOVER_CURSOR_CSS = `url("data:image/svg+xml,${ROBLOX_HOVER_CURSOR_SVG}") 3 2, pointer`;

// Pre-allocated scratch objects for zero GC in render loop
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _bubbleWorld = new THREE.Vector3();
const _nameplateWorld = new THREE.Vector3();
const _partAxis = new THREE.Vector3();
const _partDeltaQuat = new THREE.Quaternion();
const _partMat = new THREE.Matrix4();
const _torsoCenter = new THREE.Vector3();
const _outwardDir = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _swordTipWorld = new THREE.Vector3();

/**
 * High-fidelity Web Audio foley & vocal-tract synthesizer modeled on the original
 * 2016 Roblox sounds (organic plastic footsteps, airy cloth jump whoosh, warm
 * formant-filtered vocal "Oof", hollow ABS brick clatter, and classic tool foley).
 */
class ClassicSoundEngine {
  private ctx: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private oofGlottalBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        // Warm studio bus with gentle compressor & high-frequency smoothness
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
        compressor.knee.setValueAtTime(14, this.ctx.currentTime);
        compressor.ratio.setValueAtTime(3.2, this.ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
        compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

        const warmthFilter = this.ctx.createBiquadFilter();
        warmthFilter.type = 'lowpass';
        warmthFilter.frequency.setValueAtTime(6200, this.ctx.currentTime);
        warmthFilter.Q.setValueAtTime(0.65, this.ctx.currentTime);

        const master = this.ctx.createGain();
        master.gain.setValueAtTime(0.95, this.ctx.currentTime);

        master.connect(warmthFilter);
        warmthFilter.connect(compressor);
        compressor.connect(this.ctx.destination);
        this.masterBus = master;
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      const sr = this.ctx.sampleRate;

      if (!this.pinkNoiseBuffer) {
        const len = Math.floor(sr * 1.2);
        const buf = this.ctx.createBuffer(1, len, sr);
        const out = buf.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
        this.pinkNoiseBuffer = buf;
      }

      if (!this.whiteNoiseBuffer) {
        const len = Math.floor(sr * 1.0);
        const buf = this.ctx.createBuffer(1, len, sr);
        const out = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          out[i] = Math.random() * 2 - 1;
        }
        this.whiteNoiseBuffer = buf;
      }

      if (!this.oofGlottalBuffer) {
        const duration = 0.25;
        const len = Math.floor(sr * duration);
        const buf = this.ctx.createBuffer(1, len, sr);
        const out = buf.getChannelData(0);

        let phase = 0;
        let breathLp = 0;
        const tp = 0.42;
        const tn = 0.17;

        for (let i = 0; i < len; i++) {
          const t = i / sr;
          const u = t / duration;
          const f0 =
            u < 0.14
              ? 206 + (u / 0.14) * 20
              : 226 * Math.pow(0.74, (u - 0.14) / 0.86);
          const jitter = 1 + Math.sin(t * 48) * 0.008;
          phase += (f0 * jitter) / sr;
          if (phase >= 1) phase -= 1;

          let glottal = 0;
          if (phase < tp) {
            glottal = Math.sin((Math.PI * phase) / tp) * 0.5 + 0.5 * (phase / tp);
          } else if (phase < tp + tn) {
            const x = (phase - tp) / tn;
            glottal = Math.cos((Math.PI * 0.5) * x);
          }
          const breathRaw = Math.random() * 2 - 1;
          breathLp = breathLp * 0.72 + breathRaw * 0.28;
          const sample = (glottal - 0.34) * 0.85 + breathLp * 0.12;

          let env = 1;
          if (t < 0.016) {
            env = t / 0.016;
          } else if (t > 0.125) {
            const decayT = (t - 0.125) / (duration - 0.125);
            env = Math.pow(Math.max(0, 1 - decayT), 1.85);
          }

          out[i] = sample * env;
        }
        this.oofGlottalBuffer = buf;
      }

      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    this.ensureContext();
  }

  private randomOffset(buf: AudioBuffer, clipLen: number): number {
    const maxStart = Math.max(0, buf.duration - clipLen - 0.02);
    return Math.random() * maxStart;
  }

  public playFootstep(stepIndex: number, muted: boolean): void {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterBus || !this.pinkNoiseBuffer || !this.whiteNoiseBuffer) return;

    const now = ctx.currentTime;
    const isLeft = stepIndex % 2 === 0;
    const footTone = (isLeft ? 1.03 : 0.96) + (Math.random() - 0.5) * 0.07;

    const heelSrc = ctx.createBufferSource();
    heelSrc.buffer = this.pinkNoiseBuffer;
    const heelFilter = ctx.createBiquadFilter();
    heelFilter.type = 'lowpass';
    heelFilter.frequency.setValueAtTime(240 * footTone, now);
    heelFilter.Q.setValueAtTime(0.85, now);

    const heelGain = ctx.createGain();
    heelGain.gain.setValueAtTime(0.0001, now);
    heelGain.gain.linearRampToValueAtTime(0.26, now + 0.007);
    heelGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

    heelSrc.connect(heelFilter);
    heelFilter.connect(heelGain);
    heelGain.connect(this.masterBus);
    heelSrc.start(now, this.randomOffset(this.pinkNoiseBuffer, 0.09), 0.08);

    const scuffStart = now + 0.009;
    const scuffSrc = ctx.createBufferSource();
    scuffSrc.buffer = this.pinkNoiseBuffer;

    const scuffBp = ctx.createBiquadFilter();
    scuffBp.type = 'bandpass';
    scuffBp.frequency.setValueAtTime(1180 * footTone, scuffStart);
    scuffBp.frequency.exponentialRampToValueAtTime(760 * footTone, scuffStart + 0.055);
    scuffBp.Q.setValueAtTime(1.15, scuffStart);

    const scuffGain = ctx.createGain();
    scuffGain.gain.setValueAtTime(0.0001, scuffStart);
    scuffGain.gain.linearRampToValueAtTime(0.145, scuffStart + 0.011);
    scuffGain.gain.exponentialRampToValueAtTime(0.001, scuffStart + 0.068);

    scuffSrc.connect(scuffBp);
    scuffBp.connect(scuffGain);
    scuffGain.connect(this.masterBus);
    scuffSrc.start(scuffStart, this.randomOffset(this.pinkNoiseBuffer, 0.09), 0.08);

    const tapSrc = ctx.createBufferSource();
    tapSrc.buffer = this.whiteNoiseBuffer;
    const tapBp = ctx.createBiquadFilter();
    tapBp.type = 'bandpass';
    tapBp.frequency.setValueAtTime(2550 * footTone, now);
    tapBp.Q.setValueAtTime(1.8, now);

    const tapGain = ctx.createGain();
    tapGain.gain.setValueAtTime(0.0001, now);
    tapGain.gain.linearRampToValueAtTime(0.028, now + 0.003);
    tapGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.022);

    tapSrc.connect(tapBp);
    tapBp.connect(tapGain);
    tapGain.connect(this.masterBus);
    tapSrc.start(now, this.randomOffset(this.whiteNoiseBuffer, 0.04), 0.03);
  }

  public playLand(muted: boolean): void {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterBus || !this.pinkNoiseBuffer) return;

    const now = ctx.currentTime;
    const strikes = [
      { delay: 0, gain: 0.34, cutoff: 265 },
      { delay: 0.018, gain: 0.22, cutoff: 215 },
    ];

    for (const s of strikes) {
      const t = now + s.delay;
      const bodySrc = ctx.createBufferSource();
      bodySrc.buffer = this.pinkNoiseBuffer;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(s.cutoff, t);
      lp.Q.setValueAtTime(0.9, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(s.gain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

      bodySrc.connect(lp);
      lp.connect(g);
      g.connect(this.masterBus);
      bodySrc.start(t, this.randomOffset(this.pinkNoiseBuffer, 0.12), 0.11);
    }

    const scuffSrc = ctx.createBufferSource();
    scuffSrc.buffer = this.pinkNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.Q.setValueAtTime(1.1, now);

    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.11, now + 0.012);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    scuffSrc.connect(bp);
    bp.connect(sg);
    sg.connect(this.masterBus);
    scuffSrc.start(now, this.randomOffset(this.pinkNoiseBuffer, 0.1), 0.095);
  }

  public playJump(muted: boolean, coilBoosted = false): void {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterBus || !this.pinkNoiseBuffer) return;

    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;

    const whooshSrc = ctx.createBufferSource();
    whooshSrc.buffer = this.pinkNoiseBuffer;

    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime((coilBoosted ? 360 : 280) * jitter, now);
    bp1.frequency.exponentialRampToValueAtTime((coilBoosted ? 980 : 720) * jitter, now + 0.075);
    bp1.frequency.exponentialRampToValueAtTime(340 * jitter, now + 0.21);
    bp1.Q.setValueAtTime(1.45, now);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.27, now + 0.028);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.205);

    whooshSrc.connect(bp1);
    bp1.connect(g1);
    g1.connect(this.masterBus);
    whooshSrc.start(now, this.randomOffset(this.pinkNoiseBuffer, 0.22), 0.21);

    const airSrc = ctx.createBufferSource();
    airSrc.buffer = this.pinkNoiseBuffer;

    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(1350 * jitter, now);
    bp2.frequency.exponentialRampToValueAtTime(2250 * jitter, now + 0.085);
    bp2.frequency.exponentialRampToValueAtTime(1100 * jitter, now + 0.17);
    bp2.Q.setValueAtTime(0.95, now);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(0.085, now + 0.024);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.175);

    airSrc.connect(bp2);
    bp2.connect(g2);
    g2.connect(this.masterBus);
    airSrc.start(now, this.randomOffset(this.pinkNoiseBuffer, 0.2), 0.19);

    if (coilBoosted) {
      const coilOsc = ctx.createOscillator();
      coilOsc.type = 'sine';
      coilOsc.frequency.setValueAtTime(220, now);
      coilOsc.frequency.exponentialRampToValueAtTime(520, now + 0.17);

      const coilGain = ctx.createGain();
      coilGain.gain.setValueAtTime(0.0001, now);
      coilGain.gain.linearRampToValueAtTime(0.09, now + 0.02);
      coilGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);

      coilOsc.connect(coilGain);
      coilGain.connect(this.masterBus);
      coilOsc.start(now);
      coilOsc.stop(now + 0.21);
    }
  }

  public playSwordSlash(muted: boolean): void {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterBus || !this.pinkNoiseBuffer || !this.whiteNoiseBuffer) return;

    const now = ctx.currentTime;
    const pitch = 0.94 + Math.random() * 0.12;

    // Air-cutting steel swish
    const swishSrc = ctx.createBufferSource();
    swishSrc.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950 * pitch, now);
    bp.frequency.exponentialRampToValueAtTime(3400 * pitch, now + 0.065);
    bp.frequency.exponentialRampToValueAtTime(750 * pitch, now + 0.165);
    bp.Q.setValueAtTime(2.1, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.175);

    swishSrc.connect(bp);
    bp.connect(g);
    g.connect(this.masterBus);
    swishSrc.start(now, this.randomOffset(this.whiteNoiseBuffer, 0.19), 0.18);

    // Subtle crisp metallic steel resonance
    const ringSrc = ctx.createBufferSource();
    ringSrc.buffer = this.pinkNoiseBuffer;
    const ringBp = ctx.createBiquadFilter();
    ringBp.type = 'bandpass';
    ringBp.frequency.setValueAtTime(2950 * pitch, now + 0.02);
    ringBp.Q.setValueAtTime(14, now + 0.02);

    const ringGain = ctx.createGain();
    ringGain.gain.setValueAtTime(0.0001, now + 0.02);
    ringGain.gain.linearRampToValueAtTime(0.075, now + 0.032);
    ringGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);

    ringSrc.connect(ringBp);
    ringBp.connect(ringGain);
    ringGain.connect(this.masterBus);
    ringSrc.start(now + 0.02, this.randomOffset(this.pinkNoiseBuffer, 0.22), 0.21);
  }

  public playPaintSplash(muted: boolean): void {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterBus || !this.pinkNoiseBuffer) return;

    const now = ctx.currentTime;
    const pitch = 0.92 + Math.random() * 0.16;

    const splatSrc = ctx.createBufferSource();
    splatSrc.buffer = this.pinkNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1680 * pitch, now);
    bp.frequency.exponentialRampToValueAtTime(520 * pitch, now + 0.095);
    bp.Q.setValueAtTime(2.4, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.009);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    splatSrc.connect(bp);
    bp.connect(g);
    g.connect(this.masterBus);
    splatSrc.start(now, this.randomOffset(this.pinkNoiseBuffer, 0.12), 0.115);

    const popOsc = ctx.createOscillator();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(420 * pitch, now);
    popOsc.frequency.exponentialRampToValueAtTime(790 * pitch, now + 0.045);

    const popGain = ctx.createGain();
    popGain.gain.setValueAtTime(0.0001, now);
    popGain.gain.linearRampToValueAtTime(0.065, now + 0.006);
    popGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

    popOsc.connect(popGain);
    popGain.connect(this.masterBus);
    popOsc.start(now);
    popOsc.stop(now + 0.06);
  }

  public playCoilEquip(muted: boolean): void {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);

    osc.connect(gain);
    gain.connect(this.masterBus);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playDeath(muted: boolean): void {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterBus || !this.oofGlottalBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.oofGlottalBuffer;

    const vocalMix = ctx.createGain();
    vocalMix.gain.setValueAtTime(0.85, now);

    const formants = [
      { fStart: 470, fEnd: 405, q: 4.0, gain: 1.0 },
      { fStart: 1090, fEnd: 900, q: 4.8, gain: 0.62 },
      { fStart: 2380, fEnd: 2120, q: 6.2, gain: 0.22 },
    ];

    for (const f of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f.fStart, now);
      bp.frequency.exponentialRampToValueAtTime(f.fEnd, now + 0.22);
      bp.Q.setValueAtTime(f.q, now);

      const fg = ctx.createGain();
      fg.gain.setValueAtTime(f.gain, now);

      src.connect(bp);
      bp.connect(fg);
      fg.connect(vocalMix);
    }

    const micTone = ctx.createBiquadFilter();
    micTone.type = 'lowpass';
    micTone.frequency.setValueAtTime(2900, now);
    micTone.Q.setValueAtTime(0.7, now);

    vocalMix.connect(micTone);
    micTone.connect(this.masterBus);

    src.start(now);
  }

  public playPartBounce(impactSpeed: number, muted: boolean): void {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterBus || !this.pinkNoiseBuffer || !this.whiteNoiseBuffer) return;

    const now = ctx.currentTime;
    const strength = THREE.MathUtils.clamp(impactSpeed / 34, 0.22, 1.0);
    const pitch = 0.86 + Math.random() * 0.3;

    const modes = [
      { buf: this.pinkNoiseBuffer, freq: 540 * pitch, q: 4.5, gain: 0.24 * strength, decay: 0.055 },
      { buf: this.pinkNoiseBuffer, freq: 1320 * pitch, q: 5.5, gain: 0.16 * strength, decay: 0.036 },
      { buf: this.whiteNoiseBuffer, freq: 2650 * pitch, q: 3.2, gain: 0.065 * strength, decay: 0.022 },
    ];

    for (const m of modes) {
      const src = ctx.createBufferSource();
      src.buffer = m.buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(m.freq, now);
      bp.Q.setValueAtTime(m.q, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(m.gain, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0008, now + m.decay);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterBus);
      src.start(now, this.randomOffset(m.buf, m.decay + 0.02), m.decay + 0.015);
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterBus = null;
      this.pinkNoiseBuffer = null;
      this.whiteNoiseBuffer = null;
      this.oofGlottalBuffer = null;
    }
  }
}

function createR6HeadGeometry(): THREE.LatheGeometry {
  const r = 0.61;
  const h = 1.18;
  const bevel = 0.21;
  const halfH = h / 2;
  const pts: THREE.Vector2[] = [];

  pts.push(new THREE.Vector2(0, -halfH));
  pts.push(new THREE.Vector2(r - bevel, -halfH));

  const bevelSteps = 8;
  for (let i = 1; i <= bevelSteps; i++) {
    const theta = -Math.PI / 2 + (i / bevelSteps) * (Math.PI / 2);
    pts.push(
      new THREE.Vector2(
        r - bevel + Math.cos(theta) * bevel,
        -halfH + bevel + Math.sin(theta) * bevel
      )
    );
  }

  for (let i = 1; i <= 6; i++) {
    pts.push(new THREE.Vector2(r, -halfH + bevel + (i / 6) * (h - bevel * 2)));
  }

  for (let i = 1; i <= bevelSteps; i++) {
    const theta = (i / bevelSteps) * (Math.PI / 2);
    pts.push(
      new THREE.Vector2(
        r - bevel + Math.cos(theta) * bevel,
        halfH - bevel + Math.sin(theta) * bevel
      )
    );
  }
  pts.push(new THREE.Vector2(0, halfH));

  const geom = new THREE.LatheGeometry(pts, 36);
  const posAttr = geom.attributes.position;
  const uvAttr = geom.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    uvAttr.setY(i, THREE.MathUtils.clamp((y + halfH) / h, 0, 1));
  }
  uvAttr.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function createFaceCanvasTexture(headHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = headHex;
    ctx.fillRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.52;
    const eyeOffsetX = 44;
    const eyeY = cy - 42;

    ctx.fillStyle = '#141414';
    ctx.beginPath();
    ctx.ellipse(cx - eyeOffsetX, eyeY, 14.5, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + eyeOffsetX, eyeY, 14.5, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - eyeOffsetX - 3.5, eyeY - 9, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + eyeOffsetX - 3.5, eyeY - 9, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 13.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 58, cy + 36);
    ctx.quadraticCurveTo(cx, cy + 92, cx + 58, cy + 36);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createPartBox(w: number, h: number, d: number): THREE.ExtrudeGeometry {
  const bevel = 0.03;
  const shape = new THREE.Shape();
  const hw = (w - bevel * 2) / 2;
  const hh = (h - bevel * 2) / 2;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: d - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 2,
  });
  geom.center();
  geom.computeVertexNormals();
  return geom;
}

interface DetachedR6Part {
  mesh: THREE.Mesh;
  sourceMesh: THREE.Mesh;
  halfExtents: THREE.Vector3;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  bounces: number;
  isHead: boolean;
}

interface ArticulatedR6Rig {
  root: THREE.Group;
  headMesh: THREE.Mesh;
  torsoMesh: THREE.Mesh;
  debrisGroup: THREE.Group;
  debrisParts: DetachedR6Part[];
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  dispose: () => void;
}

function buildArticulatedR6(
  rawColors: BodyColors,
  maxAnisotropy: number
): ArticulatedR6Rig {
  const colors = resolveBodyColors(rawColors);
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const makeMat = (hex: string, roughness = 0.5) => {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      roughness,
      metalness: 0.0,
      envMapIntensity: 0.25,
    });
    materials.push(mat);
    return mat;
  };

  // Head (+Z forward)
  const headGeo = createR6HeadGeometry();
  const faceTex = createFaceCanvasTexture(colors.head, maxAnisotropy);
  const headMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.44,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });
  geometries.push(headGeo);
  textures.push(faceTex);
  materials.push(headMat);

  const head = new THREE.Mesh(headGeo, headMat);
  head.position.set(0, 4.6, 0);
  head.rotation.y = Math.PI;
  head.castShadow = true;
  root.add(head);

  const neckGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.14, 18);
  geometries.push(neckGeo);
  const neck = new THREE.Mesh(neckGeo, makeMat(colors.head, 0.65));
  neck.position.set(0, 4.02, 0);
  root.add(neck);

  // Torso (centered at y = 3.0, feet touch y = 0.0)
  const torsoGeo = createPartBox(2.0, 2.0, 1.0);
  geometries.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, makeMat(colors.torso, 0.52));
  torso.position.set(0, 3.0, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  root.add(torso);

  // Articulated Shoulder Pivots at y = 3.8
  const armGeo = createPartBox(1.0, 2.0, 1.0);
  geometries.push(armGeo);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-1.515, 3.8, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, makeMat(colors.rightArm, 0.48));
  rightArmMesh.position.set(0, -0.8, 0);
  rightArmMesh.castShadow = true;
  rightArmPivot.add(rightArmMesh);
  root.add(rightArmPivot);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(1.515, 3.8, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, makeMat(colors.leftArm, 0.48));
  leftArmMesh.position.set(0, -0.8, 0);
  leftArmMesh.castShadow = true;
  leftArmPivot.add(leftArmMesh);
  root.add(leftArmPivot);

  // Articulated Hip Pivots at y = 2.0
  const legGeo = createPartBox(0.99, 2.0, 1.0);
  geometries.push(legGeo);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-0.505, 2.0, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, makeMat(colors.rightLeg, 0.54));
  rightLegMesh.position.set(0, -1.0, 0);
  rightLegMesh.castShadow = true;
  rightLegPivot.add(rightLegMesh);
  root.add(rightLegPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(0.505, 2.0, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, makeMat(colors.leftLeg, 0.54));
  leftLegMesh.position.set(0, -1.0, 0);
  leftLegMesh.castShadow = true;
  leftLegPivot.add(leftLegMesh);
  root.add(leftLegPivot);

  // Build reusable 6-part BreakJoints debris pool sharing exact geometries & materials
  const debrisGroup = new THREE.Group();
  debrisGroup.visible = false;

  const partSpecs: {
    sourceMesh: THREE.Mesh;
    halfExtents: THREE.Vector3;
    isHead: boolean;
  }[] = [
    { sourceMesh: head, halfExtents: new THREE.Vector3(0.61, 0.59, 0.61), isHead: true },
    { sourceMesh: torso, halfExtents: new THREE.Vector3(1.0, 1.0, 0.5), isHead: false },
    { sourceMesh: rightArmMesh, halfExtents: new THREE.Vector3(0.5, 1.0, 0.5), isHead: false },
    { sourceMesh: leftArmMesh, halfExtents: new THREE.Vector3(0.5, 1.0, 0.5), isHead: false },
    { sourceMesh: rightLegMesh, halfExtents: new THREE.Vector3(0.495, 1.0, 0.5), isHead: false },
    { sourceMesh: leftLegMesh, halfExtents: new THREE.Vector3(0.495, 1.0, 0.5), isHead: false },
  ];

  const debrisParts: DetachedR6Part[] = partSpecs.map((spec) => {
    const clone = new THREE.Mesh(spec.sourceMesh.geometry, spec.sourceMesh.material);
    clone.castShadow = true;
    clone.receiveShadow = true;
    clone.visible = false;
    debrisGroup.add(clone);
    return {
      mesh: clone,
      sourceMesh: spec.sourceMesh,
      halfExtents: spec.halfExtents,
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      bounces: 0,
      isHead: spec.isHead,
    };
  });

  return {
    root,
    headMesh: head,
    torsoMesh: torso,
    debrisGroup,
    debrisParts,
    rightArmPivot,
    leftArmPivot,
    rightLegPivot,
    leftLegPivot,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export const BaseplatePlayer: React.FC<BaseplatePlayerProps> = ({
  username,
  bodyColors,
  gameTitle = 'Baseplate',
  creatorUsername = 'Rubix16',
  customBricks,
  customBaseplate = false,
  onExit,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const nameplateRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const [joinPhase, setJoinPhase] = useState<'connecting' | 'ready'>('connecting');
  const [joinProgress, setJoinProgress] = useState(25);
  const [webGlError, setWebGlError] = useState<string | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<'players' | 'settings' | 'help'>('players');
  const [inviteCopied, setInviteCopied] = useState(false);
  const [inspectingSelf, setInspectingSelf] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [hotbarVisible, setHotbarVisible] = useState(true);
  const [backpackDrawerOpen, setBackpackDrawerOpen] = useState(false);
  const [playerListOpen, setPlayerListOpen] = useState(true);
  const [muted, setMuted] = useState(false);
  const [shiftLockEnabled, setShiftLockEnabled] = useState(true);
  const [shiftLock, setShiftLock] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('classic');
  const [sensitivity, setSensitivity] = useState<SensitivityLevel>('normal');
  const [equippedTool, setEquippedTool] = useState<ClassicToolId | null>(null);
  const [paintColor, setPaintColor] = useState<string>(PAINT_SWATCHES[0].hex);
  const [isDeadUi, setIsDeadUi] = useState(false);
  const [chatFocused, setChatFocused] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 1,
      sender: 'System',
      text: "Welcome! Press 1-3 for tools, or chat '/?' for commands.",
      system: true,
    },
  ]);

  const joinReadyRef = useRef(false);
  const menuOpenRef = useRef(menuOpen);
  const mutedRef = useRef(muted);
  const shiftLockEnabledRef = useRef(shiftLockEnabled);
  const shiftLockRef = useRef(shiftLock);
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  const sensitivityRef = useRef<SensitivityLevel>(sensitivity);
  const equippedToolRef = useRef<ClassicToolId | null>(equippedTool);
  const paintColorRef = useRef(paintColor);
  const onExitRef = useRef(onExit);
  const chatFocusedRef = useRef(false);
  const bubbleTextRef = useRef<{ text: string; expiresAt: number } | null>(null);
  const emoteRef = useRef<{ type: EmoteType; expiresAt: number } | null>(null);
  const resetFnRef = useRef<(() => void) | null>(null);
  const useToolFnRef = useRef<((clientX?: number, clientY?: number) => void) | null>(null);
  const soundUnlockFnRef = useRef<(() => void) | null>(null);
  const playCoilEquipFnRef = useRef<(() => void) | null>(null);
  const exitPointerLockFnRef = useRef<(() => void) | null>(null);
  const clearInputsFnRef = useRef<(() => void) | null>(null);
  const prevToolRef = useRef<ClassicToolId | null>(null);

  const virtualInputRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
  });

  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);

  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    shiftLockEnabledRef.current = shiftLockEnabled;
    if (!shiftLockEnabled) {
      shiftLockRef.current = false;
      setShiftLock(false);
      exitPointerLockFnRef.current?.();
    }
  }, [shiftLockEnabled]);

  useEffect(() => {
    shiftLockRef.current = shiftLock;
    if (!shiftLock) {
      exitPointerLockFnRef.current?.();
    }
  }, [shiftLock]);

  useEffect(() => {
    if (menuOpen || chatFocused) {
      exitPointerLockFnRef.current?.();
      clearInputsFnRef.current?.();
    }
  }, [menuOpen, chatFocused]);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    sensitivityRef.current = sensitivity;
  }, [sensitivity]);

  useEffect(() => {
    equippedToolRef.current = equippedTool;
    if (equippedTool === 'coil' && prevToolRef.current !== 'coil') {
      playCoilEquipFnRef.current?.();
    }
    prevToolRef.current = equippedTool;
  }, [equippedTool]);

  useEffect(() => {
    paintColorRef.current = paintColor;
  }, [paintColor]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, chatOpen]);

  // Smooth 2016 Rubix16 Player joining splash sequence while WebGL scene initializes
  useEffect(() => {
    joinReadyRef.current = false;
    setJoinPhase('connecting');
    setJoinProgress(28);

    const t1 = window.setTimeout(() => setJoinProgress(72), 220);
    const t2 = window.setTimeout(() => setJoinProgress(100), 540);
    const t3 = window.setTimeout(() => {
      joinReadyRef.current = true;
      setJoinPhase('ready');
    }, 760);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [gameTitle, creatorUsername, customBricks, customBaseplate]);

  const toggleToolSlot = (toolId: ClassicToolId) => {
    soundUnlockFnRef.current?.();
    setEquippedTool((prev) => (prev === toolId ? null : toolId));
  };

  const handleInviteFriends = () => {
    try {
      if (navigator.clipboard && window.location?.href) {
        void navigator.clipboard.writeText(window.location.href);
      }
    } catch {
      // Clipboard may be unavailable in embedded contexts
    }
    setInviteCopied(true);
    window.setTimeout(() => setInviteCopied(false), 2200);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim().slice(0, 120);
    setChatInput('');
    chatInputRef.current?.blur();

    if (!text) return;

    const lower = text.toLowerCase();
    if (lower === '/?' || lower === '/help') {
      setMessages((prev) => [
        ...prev.slice(-24),
        {
          id: Date.now(),
          sender: 'System',
          text: 'Commands: /e wave, /e dance, /e cheer, /e laugh, /clear, /reset',
          system: true,
        },
      ]);
      return;
    }
    if (lower === '/clear' || lower === '/cls') {
      setMessages([
        {
          id: Date.now(),
          sender: 'System',
          text: "Welcome! Press 1-3 for tools, or chat '/?' for commands.",
          system: true,
        },
      ]);
      return;
    }
    if (lower === '/reset') {
      resetFnRef.current?.();
      return;
    }
    if (lower === '/e wave') {
      emoteRef.current = { type: 'wave', expiresAt: performance.now() + 2600 };
      return;
    }
    if (lower === '/e dance') {
      emoteRef.current = { type: 'dance', expiresAt: performance.now() + 5000 };
      return;
    }
    if (lower === '/e cheer') {
      emoteRef.current = { type: 'cheer', expiresAt: performance.now() + 2800 };
      return;
    }
    if (lower === '/e laugh') {
      emoteRef.current = { type: 'laugh', expiresAt: performance.now() + 2600 };
      return;
    }

    setMessages((prev) => [
      ...prev.slice(-24),
      { id: Date.now(), sender: username, text },
    ]);
    bubbleTextRef.current = { text, expiresAt: performance.now() + 5500 };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const soundEngine = new ClassicSoundEngine();
    soundUnlockFnRef.current = () => soundEngine.unlock();
    playCoilEquipFnRef.current = () => soundEngine.playCoilEquip(mutedRef.current);

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || window.innerWidth || 1024;
    const height = container.clientHeight || window.innerHeight || 680;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false });
      } catch {
        setWebGlError('WebGL 3D rendering is unavailable in this window.');
        return;
      }
    }
    setWebGlError(null);
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = ROBLOX_CURSOR_CSS;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#6eb6f5');
    scene.fog = new THREE.Fog('#8ac6f7', 220, 560);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const skyTex = createClassicSkyTexture();
    const skyGeo = new THREE.SphereGeometry(640, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyMesh);

    const hemi = new THREE.HemisphereLight('#ffffff', '#8b99a8', 1.15);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff8eb', 1.45);
    sun.position.set(55, 110, 48);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -45;
      sun.shadow.camera.right = 45;
      sun.shadow.camera.top = 45;
      sun.shadow.camera.bottom = -45;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 240;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.025;
    }
    scene.add(sun);
    scene.add(sun.target);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const worldBricks: StudioBrick[] =
      customBricks && customBricks.length > 0 ? sanitizeStudioBricks(customBricks) : [];
    const useCustomBaseplate =
      Boolean(customBaseplate) || worldBricks.some((b) => b.id === STUDIO_BASEPLATE_ID);

    const paintableMeshes: THREE.Object3D[] = [];

    let plateGeo: THREE.BoxGeometry | null = null;
    let plateSideMat: THREE.MeshStandardMaterial | null = null;
    let plateTopMat: THREE.MeshStandardMaterial | null = null;
    let colorMap: THREE.Texture | null = null;
    let bumpMap: THREE.Texture | null = null;

    if (!useCustomBaseplate) {
      const studTextures = createRobloxStudTextures(maxAnisotropy);
      colorMap = studTextures.colorMap;
      bumpMap = studTextures.bumpMap;
      colorMap.repeat.set(BASEPLATE_HALF * 2, BASEPLATE_HALF * 2);
      bumpMap.repeat.set(BASEPLATE_HALF * 2, BASEPLATE_HALF * 2);

      plateGeo = new THREE.BoxGeometry(BASEPLATE_HALF * 2, 16, BASEPLATE_HALF * 2);
      plateSideMat = new THREE.MeshStandardMaterial({
        color: '#635F62',
        roughness: 0.6,
        metalness: 0.0,
      });
      plateTopMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: colorMap,
        bumpMap,
        bumpScale: 0.09,
        roughness: 0.52,
        metalness: 0.0,
      });
      const baseplate = new THREE.Mesh(plateGeo, [
        plateSideMat,
        plateSideMat,
        plateTopMat,
        plateSideMat,
        plateSideMat,
        plateSideMat,
      ]);
      baseplate.position.set(0, -8, 0);
      baseplate.receiveShadow = true;
      baseplate.userData.paintTarget = { sideMat: plateSideMat, topMat: plateTopMat };
      paintableMeshes.push(baseplate);
      scene.add(baseplate);
    }

    // Classic 6x1x6 SpawnLocation Pad at (0, 0.5, 0)
    const spawnTex = createSpawnLocationTexture(maxAnisotropy);
    const spawnGeo = new THREE.BoxGeometry(SPAWN_HALF * 2, SPAWN_TOP_Y, SPAWN_HALF * 2);
    const spawnSideMat = new THREE.MeshStandardMaterial({
      color: '#A3A2A5',
      roughness: 0.55,
    });
    const spawnTopMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: spawnTex,
      roughness: 0.48,
    });
    const spawnPad = new THREE.Mesh(spawnGeo, [
      spawnSideMat,
      spawnSideMat,
      spawnTopMat,
      spawnSideMat,
      spawnSideMat,
      spawnSideMat,
    ]);
    spawnPad.position.set(0, SPAWN_TOP_Y / 2, 0);
    spawnPad.receiveShadow = true;
    spawnPad.castShadow = true;
    spawnPad.userData.paintTarget = { sideMat: spawnSideMat, topMat: spawnTopMat };
    paintableMeshes.push(spawnPad);
    scene.add(spawnPad);

    const customBrickGeos: THREE.BufferGeometry[] = [];
    const customBrickMats: THREE.Material[] = [];
    const customBrickTexs: THREE.Texture[] = [];

    if (worldBricks.length > 0) {
      const { colorMap: studColorBase, bumpMap: studBumpBase } =
        createTintableStudTextures(maxAnisotropy);
      customBrickTexs.push(studColorBase, studBumpBase);

      const unitBrickGeo = new THREE.BoxGeometry(1, 1, 1);
      customBrickGeos.push(unitBrickGeo);

      for (const b of worldBricks) {
        const topColorTex = studColorBase.clone();
        topColorTex.colorSpace = THREE.SRGBColorSpace;
        topColorTex.wrapS = THREE.RepeatWrapping;
        topColorTex.wrapT = THREE.RepeatWrapping;
        topColorTex.repeat.set(Math.max(0.5, b.sx), Math.max(0.5, b.sz));
        topColorTex.anisotropy = maxAnisotropy;
        topColorTex.needsUpdate = true;

        const topBumpTex = studBumpBase.clone();
        topBumpTex.wrapS = THREE.RepeatWrapping;
        topBumpTex.wrapT = THREE.RepeatWrapping;
        topBumpTex.repeat.set(Math.max(0.5, b.sx), Math.max(0.5, b.sz));
        topBumpTex.anisotropy = maxAnisotropy;
        topBumpTex.needsUpdate = true;

        const sideMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(b.color),
          roughness: 0.48,
          metalness: 0.0,
          envMapIntensity: 0.3,
        });
        const topMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(b.color),
          map: topColorTex,
          bumpMap: topBumpTex,
          bumpScale: 0.085,
          roughness: 0.44,
          metalness: 0.0,
          envMapIntensity: 0.3,
        });

        customBrickTexs.push(topColorTex, topBumpTex);
        customBrickMats.push(sideMat, topMat);

        const mesh = new THREE.Mesh(unitBrickGeo, [
          sideMat,
          sideMat,
          topMat,
          sideMat,
          sideMat,
          sideMat,
        ]);
        mesh.position.set(b.x, b.y, b.z);
        mesh.scale.set(b.sx, b.sy, b.sz);
        mesh.castShadow = b.id !== STUDIO_BASEPLATE_ID;
        mesh.receiveShadow = true;
        mesh.userData.paintTarget = { sideMat, topMat };
        paintableMeshes.push(mesh);
        scene.add(mesh);
      }
    }

    // Player's Articulated Custom-Colored R6 Avatar + BreakJoints Debris Pool
    const r6 = buildArticulatedR6(bodyColors, maxAnisotropy);
    scene.add(r6.root);
    scene.add(r6.debrisGroup);

    // Classic 2016 Translucent Spawn Forcefield Bubble
    const forceFieldGeo = new THREE.SphereGeometry(3.4, 24, 18);
    const forceFieldMat = new THREE.MeshBasicMaterial({
      color: '#4fc3ff',
      transparent: true,
      opacity: 0.24,
      wireframe: true,
      depthWrite: false,
    });
    const forceFieldShellGeo = new THREE.SphereGeometry(3.38, 24, 18);
    const forceFieldShellMat = new THREE.MeshBasicMaterial({
      color: '#2da6ff',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const forceFieldGroup = new THREE.Group();
    forceFieldGroup.position.set(0, 2.7, 0);
    forceFieldGroup.add(new THREE.Mesh(forceFieldGeo, forceFieldMat));
    forceFieldGroup.add(new THREE.Mesh(forceFieldShellGeo, forceFieldShellMat));
    r6.root.add(forceFieldGroup);

    // Classic 2016 Equipable 3D Tools attached to R6 Right Hand
    const swordRig = buildClassicSwordRig();
    const paintBucket = buildPaintBucketRig(paintColorRef.current);
    const gravityCoilRig = buildGravityCoilRig();
    swordRig.group.visible = false;
    paintBucket.rig.group.visible = false;
    gravityCoilRig.group.visible = false;
    r6.rightArmPivot.add(swordRig.group);
    r6.rightArmPivot.add(paintBucket.rig.group);
    r6.rightArmPivot.add(gravityCoilRig.group);

    // Brief Sword Slash Spark / Paint Splash Effect Ring
    const fxRingGeo = new THREE.RingGeometry(0.35, 0.72, 18);
    const fxRingMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const fxRingMesh = new THREE.Mesh(fxRingGeo, fxRingMat);
    fxRingMesh.visible = false;
    scene.add(fxRingMesh);

    const camera = new THREE.PerspectiveCamera(70, width / height, 0.1, 1100);

    let spawnY = SPAWN_TOP_Y;
    for (const b of worldBricks) {
      if (Math.abs(b.x) <= b.sx * 0.5 + 0.5 && Math.abs(b.z) <= b.sz * 0.5 + 0.5) {
        const topY = b.y + b.sy * 0.5;
        if (topY > spawnY && topY <= 260) {
          spawnY = topY;
        }
      }
    }

    // 2016 Roblox Player & Camera State
    const pos = new THREE.Vector3(0, spawnY, 0);
    const vel = new THREE.Vector3(0, 0, 0);
    let grounded = true;
    let charYaw = Math.PI;
    let walkPhase = 0;
    let footstepAccum = 0;
    let stepIndex = 0;

    let isDead = false;
    let diedInVoid = false;
    let respawnAt = 0;
    let forceFieldUntil = performance.now() + 2600;
    let swordSlashUntil = 0;
    let paintTiltUntil = 0;
    let fxRingUntil = 0;
    const deathFocus = new THREE.Vector3(0, spawnY + 4.5, 0);

    let camYaw = 0;
    let camPitch = 0.28;
    let camDist = 13.5;
    let shiftShoulderBlend = 0;

    const triggerActiveTool = (clientX?: number, clientY?: number) => {
      if (isDead || menuOpenRef.current || !joinReadyRef.current) return;
      const tool = equippedToolRef.current;
      if (!tool) return;

      const now = performance.now();
      if (tool === 'sword') {
        if (now < swordSlashUntil - 60) return;
        swordSlashUntil = now + 340;
        emoteRef.current = null;
        soundEngine.playSwordSlash(mutedRef.current);

        // Slight classic forward sword lunge when grounded
        if (grounded) {
          vel.x += Math.sin(charYaw) * 10.5;
          vel.z += Math.cos(charYaw) * 10.5;
        }

        // Flash crisp golden slash spark in front of blade
        _swordTipWorld.set(
          pos.x + Math.sin(charYaw) * 3.1,
          pos.y + 3.0,
          pos.z + Math.cos(charYaw) * 3.1
        );
        fxRingMesh.position.copy(_swordTipWorld);
        fxRingMesh.rotation.set(Math.PI * 0.35, charYaw, 0);
        fxRingMat.color.set('#ffe47a');
        fxRingMesh.scale.setScalar(1);
        fxRingMesh.visible = true;
        fxRingUntil = now + 180;
        return;
      }

      if (tool === 'paint') {
        paintTiltUntil = now + 260;
        emoteRef.current = null;
        if (
          typeof clientX === 'number' &&
          typeof clientY === 'number' &&
          !shiftLockRef.current &&
          camDist > 0.9 &&
          document.pointerLockElement !== renderer.domElement
        ) {
          const rect = renderer.domElement.getBoundingClientRect();
          _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
          _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        } else {
          _pointerNdc.set(0, 0);
        }

        _raycaster.setFromCamera(_pointerNdc, camera);
        const hits = _raycaster.intersectObjects(paintableMeshes, false);
        const chosenColor = paintColorRef.current;

        if (hits.length > 0 && hits[0].distance <= 95) {
          const hit = hits[0];
          const target = hit.object.userData.paintTarget as
            | { sideMat: THREE.MeshStandardMaterial; topMat: THREE.MeshStandardMaterial }
            | undefined;
          if (target) {
            target.sideMat.color.set(chosenColor);
            target.topMat.color.set(chosenColor);
          }
          fxRingMesh.position.copy(hit.point);
          fxRingMesh.position.y += 0.06;
          fxRingMesh.rotation.set(-Math.PI / 2, 0, 0);
          fxRingMat.color.set(chosenColor);
          fxRingMesh.scale.setScalar(1.2);
          fxRingMesh.visible = true;
          fxRingUntil = now + 240;
          soundEngine.playPaintSplash(mutedRef.current);
        } else {
          soundEngine.playPaintSplash(mutedRef.current);
        }
      }
    };
    useToolFnRef.current = triggerActiveTool;

    const respawnCharacter = () => {
      isDead = false;
      diedInVoid = false;
      setIsDeadUi(false);

      r6.debrisGroup.visible = false;
      r6.debrisParts.forEach((p) => {
        p.mesh.visible = false;
      });

      pos.set(0, spawnY + 0.05, 0);
      vel.set(0, 0, 0);
      grounded = false;
      charYaw = Math.PI;
      walkPhase = 0;
      footstepAccum = 0.24;
      emoteRef.current = null;
      forceFieldUntil = performance.now() + 2600;

      r6.rightArmPivot.rotation.set(0, 0, 0);
      r6.leftArmPivot.rotation.set(0, 0, 0);
      r6.rightLegPivot.rotation.set(0, 0, 0);
      r6.leftLegPivot.rotation.set(0, 0, 0);
      r6.root.position.copy(pos);
      r6.root.rotation.y = charYaw;
      r6.root.visible = camDist > 0.9;
    };

    const triggerDeath = (fromVoid = false) => {
      if (isDead) return;
      isDead = true;
      diedInVoid = fromVoid;
      setIsDeadUi(true);
      emoteRef.current = null;
      bubbleTextRef.current = null;
      forceFieldUntil = 0;
      respawnAt = performance.now() + (fromVoid ? 1850 : 3200);

      r6.root.position.copy(pos);
      r6.root.rotation.y = charYaw;
      r6.root.updateMatrixWorld(true);

      _torsoCenter.set(pos.x, pos.y + 3.0, pos.z);
      deathFocus.set(pos.x, pos.y + 4.5, pos.z);

      r6.debrisParts.forEach((part) => {
        part.sourceMesh.getWorldPosition(part.mesh.position);
        part.sourceMesh.getWorldQuaternion(part.mesh.quaternion);

        _outwardDir.subVectors(part.mesh.position, _torsoCenter);
        if (_outwardDir.lengthSq() < 0.01) {
          _outwardDir.set((Math.random() - 0.5) * 2, 0.6, (Math.random() - 0.5) * 2);
        }
        _outwardDir.normalize();

        const burstSpeed = part.isHead ? 7.5 : 4.5 + Math.random() * 4.5;
        part.vel.set(
          vel.x * 0.55 + _outwardDir.x * burstSpeed + (Math.random() - 0.5) * 3.5,
          Math.max(vel.y * 0.35, 0) + (part.isHead ? 13.5 : 5.5 + Math.random() * 6.5),
          vel.z * 0.55 + _outwardDir.z * burstSpeed + (Math.random() - 0.5) * 3.5
        );

        part.angVel.set(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 14
        );
        part.bounces = 0;
        part.mesh.visible = true;
      });

      r6.root.visible = false;
      r6.debrisGroup.visible = true;
      soundEngine.playDeath(mutedRef.current);
    };
    resetFnRef.current = () => triggerDeath(false);

    // Input Tracking & Pointer Lock Helpers
    const keys = new Set<string>();
    let isDraggingCam = false;
    let pointerDownButton = -1;
    let downPointerX = 0;
    let downPointerY = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let lastFreePointerX: number | null = null;
    let lastFreePointerY: number | null = null;

    const applyCameraLookDelta = (dx: number, dy: number) => {
      const sensScale = SENSITIVITY_MULTIPLIER[sensitivityRef.current];
      camYaw -= dx * 0.0062 * sensScale;
      camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0055 * sensScale, -1.25, 1.38);
    };

    const requestPointerLockSafe = () => {
      try {
        const canvas = renderer.domElement;
        if (!canvas || document.pointerLockElement === canvas) return;
        if (typeof canvas.requestPointerLock === 'function') {
          const maybePromise = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {
              // Sandboxed iframes or gesture rules may decline Pointer Lock; free-look fallback still handles camera rotation
            });
          }
        }
      } catch {
        // Ignore if unavailable
      }
    };

    const exitPointerLockSafe = () => {
      try {
        if (document.pointerLockElement === renderer.domElement && document.exitPointerLock) {
          document.exitPointerLock();
        }
      } catch {
        // Ignore
      }
    };

    const clearAllInputs = () => {
      keys.clear();
      isDraggingCam = false;
      pointerDownButton = -1;
      lastFreePointerX = null;
      lastFreePointerY = null;
    };

    exitPointerLockFnRef.current = exitPointerLockSafe;
    clearInputsFnRef.current = clearAllInputs;

    const onKeyDown = (e: KeyboardEvent) => {
      soundEngine.unlock();
      if (!joinReadyRef.current) return;

      if (e.code === 'Space') {
        e.preventDefault();
      }
      if (e.repeat) return;

      if (e.code === 'Escape') {
        if (chatFocusedRef.current) {
          chatInputRef.current?.blur();
        } else {
          setMenuOpen((prev) => !prev);
        }
        return;
      }

      if (chatFocusedRef.current) return;

      if (e.key === '/' && !menuOpenRef.current) {
        e.preventDefault();
        setChatOpen(true);
        window.setTimeout(() => {
          chatInputRef.current?.focus();
        }, 0);
        return;
      }

      if (e.code === 'Tab' && !menuOpenRef.current) {
        e.preventDefault();
        setPlayerListOpen((prev) => !prev);
        return;
      }

      if (menuOpenRef.current) {
        if (e.code === 'KeyR') {
          e.preventDefault();
          triggerDeath(false);
          setMenuOpen(false);
          return;
        }
        if (e.code === 'KeyL') {
          e.preventDefault();
          onExitRef.current();
          return;
        }
        return;
      }

      // Hotbar keys 1-3 equip/unequip classic 2016 tools
      if (e.code === 'Digit1') {
        setEquippedTool((prev) => (prev === 'sword' ? null : 'sword'));
        return;
      }
      if (e.code === 'Digit2') {
        setEquippedTool((prev) => (prev === 'paint' ? null : 'paint'));
        return;
      }
      if (e.code === 'Digit3') {
        setEquippedTool((prev) => (prev === 'coil' ? null : 'coil'));
        return;
      }

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (!shiftLockEnabledRef.current) return;
        const nextLocked = !shiftLockRef.current;
        shiftLockRef.current = nextLocked;
        isDraggingCam = false;
        pointerDownButton = -1;
        lastFreePointerX = null;
        lastFreePointerY = null;
        setShiftLock(nextLocked);
        if (nextLocked) {
          requestPointerLockSafe();
        } else {
          exitPointerLockSafe();
        }
        return;
      }
      if (e.code === 'KeyI') {
        camDist = THREE.MathUtils.clamp(camDist - 2.2, 0.5, 34);
        return;
      }
      if (e.code === 'KeyO') {
        camDist = THREE.MathUtils.clamp(camDist + 2.2, 0.5, 34);
        return;
      }
      keys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onPointerDown = (e: PointerEvent) => {
      soundEngine.unlock();
      if (menuOpenRef.current || !joinReadyRef.current || chatFocusedRef.current) return;

      if (shiftLockRef.current) {
        if (e.button === 0) {
          if (document.pointerLockElement !== renderer.domElement) {
            requestPointerLockSafe();
          }
          if (equippedToolRef.current) {
            triggerActiveTool();
          }
        }
        return;
      }

      if (e.button === 2 || e.button === 0) {
        isDraggingCam = true;
        pointerDownButton = e.button;
        downPointerX = e.clientX;
        downPointerY = e.clientY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        renderer.domElement.setPointerCapture(e.pointerId);
      }
    };

    const onDocumentMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;
      if (menuOpenRef.current || chatFocusedRef.current || !joinReadyRef.current) return;
      const dx = THREE.MathUtils.clamp(e.movementX || 0, -250, 250);
      const dy = THREE.MathUtils.clamp(e.movementY || 0, -250, 250);
      if (dx !== 0 || dy !== 0) {
        applyCameraLookDelta(dx, dy);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (document.pointerLockElement === renderer.domElement) return;
      if (menuOpenRef.current || chatFocusedRef.current || !joinReadyRef.current) return;

      if (shiftLockRef.current) {
        if (lastFreePointerX === null || lastFreePointerY === null) {
          lastFreePointerX = e.clientX;
          lastFreePointerY = e.clientY;
          return;
        }
        const dx = e.clientX - lastFreePointerX;
        const dy = e.clientY - lastFreePointerY;
        lastFreePointerX = e.clientX;
        lastFreePointerY = e.clientY;
        if (Math.abs(dx) > 160 || Math.abs(dy) > 160) return;
        applyCameraLookDelta(dx, dy);
        return;
      }

      if (!isDraggingCam) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      applyCameraLookDelta(dx, dy);
    };

    const onPointerLeave = () => {
      lastFreePointerX = null;
      lastFreePointerY = null;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDraggingCam) {
        const dragDistSq =
          (e.clientX - downPointerX) * (e.clientX - downPointerX) +
          (e.clientY - downPointerY) * (e.clientY - downPointerY);
        const wasLeftTap = pointerDownButton === 0 && dragDistSq <= 25;

        isDraggingCam = false;
        pointerDownButton = -1;
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }

        if (wasLeftTap && equippedToolRef.current) {
          triggerActiveTool(e.clientX, e.clientY);
        }
      }
    };

    const onPointerLockChange = () => {
      lastFreePointerX = null;
      lastFreePointerY = null;
    };

    const onWheel = (e: WheelEvent) => {
      if (menuOpenRef.current) return;
      e.preventDefault();
      camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.012, 0.5, 34);
    };

    const onResize = () => {
      const nextW = container.clientWidth || window.innerWidth;
      const nextH = container.clientHeight || window.innerHeight;
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAllInputs);
    window.addEventListener('resize', onResize);
    document.addEventListener('mousemove', onDocumentMouseMove);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const PLAYER_RADIUS = 0.72;
    const PLAYER_HEIGHT = 5.05;

    const getSupportHeight = (x: number, z: number, currentY: number): number | null => {
      let best: number | null = null;
      if (
        !useCustomBaseplate &&
        Math.abs(x) <= BASEPLATE_HALF + PLAYER_RADIUS * 0.5 &&
        Math.abs(z) <= BASEPLATE_HALF + PLAYER_RADIUS * 0.5
      ) {
        best = 0;
      }
      if (
        Math.abs(x) <= SPAWN_HALF + PLAYER_RADIUS &&
        Math.abs(z) <= SPAWN_HALF + PLAYER_RADIUS &&
        currentY >= SPAWN_TOP_Y - 0.85
      ) {
        best = best === null ? SPAWN_TOP_Y : Math.max(best, SPAWN_TOP_Y);
      }
      for (let i = 0; i < worldBricks.length; i++) {
        const b = worldBricks[i];
        const halfX = b.sx * 0.5 + PLAYER_RADIUS;
        const halfZ = b.sz * 0.5 + PLAYER_RADIUS;
        if (Math.abs(x - b.x) <= halfX && Math.abs(z - b.z) <= halfZ) {
          const topY = b.y + b.sy * 0.5;
          if (currentY >= topY - 0.95) {
            best = best === null ? topY : Math.max(best, topY);
          }
        }
      }
      return best;
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const nowMs = performance.now();

      // Sync 3D Tool Visibility & Paint Color
      const activeTool = equippedToolRef.current;
      swordRig.group.visible = !isDead && activeTool === 'sword';
      paintBucket.rig.group.visible = !isDead && activeTool === 'paint';
      gravityCoilRig.group.visible = !isDead && activeTool === 'coil';
      if (activeTool === 'paint') {
        paintBucket.setPaintColor(paintColorRef.current);
      }

      // Fade out spark / splash ring
      if (fxRingMesh.visible) {
        if (nowMs >= fxRingUntil) {
          fxRingMesh.visible = false;
        } else {
          const remain = (fxRingUntil - nowMs) / 220;
          fxRingMat.opacity = THREE.MathUtils.clamp(remain, 0, 0.85);
          fxRingMesh.scale.addScalar(dt * 3.5);
        }
      }

      // Sync classic spawn ForceField pulse
      if (!isDead && nowMs < forceFieldUntil && camDist > 0.9) {
        forceFieldGroup.visible = true;
        forceFieldGroup.rotation.y += dt * 1.1;
        const pulse = 0.16 + Math.sin(nowMs * 0.008) * 0.08;
        forceFieldMat.opacity = pulse + 0.1;
        forceFieldShellMat.opacity = pulse * 0.7;
      } else {
        forceFieldGroup.visible = false;
      }

      if (!menuOpenRef.current && joinReadyRef.current) {
        if (keys.has('ArrowLeft') || keys.has('Comma')) camYaw += 2.2 * dt;
        if (keys.has('ArrowRight') || keys.has('Period')) camYaw -= 2.2 * dt;

        if (isDead) {
          for (let i = 0; i < r6.debrisParts.length; i++) {
            const part = r6.debrisParts[i];
            part.vel.y -= 155 * dt;
            part.mesh.position.addScaledVector(part.vel, dt);

            const angSpeed = part.angVel.length();
            if (angSpeed > 0.001) {
              _partAxis.copy(part.angVel).divideScalar(angSpeed);
              _partDeltaQuat.setFromAxisAngle(_partAxis, angSpeed * dt);
              part.mesh.quaternion.premultiply(_partDeltaQuat);
              part.mesh.quaternion.normalize();
            }

            _partMat.makeRotationFromQuaternion(part.mesh.quaternion);
            const me = _partMat.elements;
            const halfY =
              Math.abs(me[1]) * part.halfExtents.x +
              Math.abs(me[5]) * part.halfExtents.y +
              Math.abs(me[9]) * part.halfExtents.z;

            let floorY: number | null = null;
            if (
              !useCustomBaseplate &&
              Math.abs(part.mesh.position.x) <= BASEPLATE_HALF &&
              Math.abs(part.mesh.position.z) <= BASEPLATE_HALF
            ) {
              floorY = 0;
            }
            if (
              Math.abs(part.mesh.position.x) <= SPAWN_HALF &&
              Math.abs(part.mesh.position.z) <= SPAWN_HALF &&
              part.mesh.position.y >= SPAWN_TOP_Y - 0.25
            ) {
              floorY = floorY === null ? SPAWN_TOP_Y : Math.max(floorY, SPAWN_TOP_Y);
            }
            for (let bi = 0; bi < worldBricks.length; bi++) {
              const b = worldBricks[bi];
              const topY = b.y + b.sy * 0.5;
              if (
                Math.abs(part.mesh.position.x - b.x) <= b.sx * 0.5 + 0.2 &&
                Math.abs(part.mesh.position.z - b.z) <= b.sz * 0.5 + 0.2 &&
                part.mesh.position.y >= topY - 0.35
              ) {
                floorY = floorY === null ? topY : Math.max(floorY, topY);
              }
            }

            if (floorY !== null && part.mesh.position.y - halfY <= floorY) {
              part.mesh.position.y = floorY + halfY;
              if (part.vel.y < -3.8) {
                if (part.bounces < 2) {
                  soundEngine.playPartBounce(Math.abs(part.vel.y), mutedRef.current);
                }
                part.bounces += 1;
                part.vel.y = -part.vel.y * 0.34;
                part.angVel.x += (Math.random() - 0.5) * 3.2;
                part.angVel.z += (Math.random() - 0.5) * 3.2;
              } else {
                part.vel.y = 0;
              }
              const groundFric = Math.max(0, 1 - dt * 6.5);
              part.vel.x *= groundFric;
              part.vel.z *= groundFric;
              part.angVel.multiplyScalar(Math.max(0, 1 - dt * 8.0));
            }

            if (part.isHead && !diedInVoid) {
              deathFocus.lerp(part.mesh.position, Math.min(1, dt * 8));
            }
          }

          if (nowMs >= respawnAt) {
            respawnCharacter();
          }
        } else {
          const vIn = virtualInputRef.current;
          const moveF =
            (keys.has('KeyW') || keys.has('ArrowUp') || vIn.forward ? 1 : 0) -
            (keys.has('KeyS') || keys.has('ArrowDown') || vIn.backward ? 1 : 0);
          const moveR =
            (keys.has('KeyD') || vIn.right ? 1 : 0) -
            (keys.has('KeyA') || vIn.left ? 1 : 0);

          _forward.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
          _right.set(Math.cos(camYaw), 0, -Math.sin(camYaw));

          _moveDir.set(0, 0, 0);
          if (moveF !== 0) _moveDir.addScaledVector(_forward, moveF);
          if (moveR !== 0) _moveDir.addScaledVector(_right, moveR);

          const isMoving = _moveDir.lengthSq() > 0.001;
          if (isMoving) {
            emoteRef.current = null;
            _moveDir.normalize();
            vel.x = _moveDir.x * WALK_SPEED;
            vel.z = _moveDir.z * WALK_SPEED;

            if (!shiftLockRef.current && camDist > 0.9) {
              const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
              let diff = targetYaw - charYaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              charYaw += diff * Math.min(1, dt * 16);

              // Classic "Follow" Camera Mode gently tracks movement direction
              if (cameraModeRef.current === 'follow' && !isDraggingCam && moveR !== 0 && moveF >= 0) {
                camYaw -= moveR * 1.15 * dt;
              }
            }
          } else {
            const damp = grounded ? Math.max(0, 1 - dt * 24) : Math.max(0, 1 - dt * 4);
            vel.x *= damp;
            vel.z *= damp;
          }

          if (shiftLockRef.current || camDist <= 0.9) {
            charYaw = camYaw + Math.PI;
          }

          const hasGravityCoil = activeTool === 'coil';
          if ((keys.has('Space') || vIn.jump) && grounded) {
            vel.y = hasGravityCoil ? JUMP_POWER * 1.44 : JUMP_POWER;
            grounded = false;
            emoteRef.current = null;
            soundEngine.playJump(mutedRef.current, hasGravityCoil);
          }

          const prevGrounded = grounded;
          const prevVelY = vel.y;

          const effectiveGravity = hasGravityCoil ? GRAVITY * 0.56 : GRAVITY;
          vel.y -= effectiveGravity * dt;

          let nextX = pos.x + vel.x * dt;
          let nextZ = pos.z + vel.z * dt;
          let nextY = pos.y + vel.y * dt;

          for (let i = 0; i < worldBricks.length; i++) {
            const b = worldBricks[i];
            const minY = b.y - b.sy * 0.5;
            const maxY = b.y + b.sy * 0.5;
            if (pos.y + 0.92 < maxY && pos.y + PLAYER_HEIGHT > minY + 0.1) {
              const halfX = b.sx * 0.5 + PLAYER_RADIUS;
              const halfZ = b.sz * 0.5 + PLAYER_RADIUS;
              const dx = nextX - b.x;
              const dz = nextZ - b.z;
              if (Math.abs(dx) < halfX && Math.abs(dz) < halfZ) {
                const overlapX = halfX - Math.abs(dx);
                const overlapZ = halfZ - Math.abs(dz);
                if (overlapX < overlapZ) {
                  nextX = b.x + (dx >= 0 ? halfX : -halfX);
                  vel.x = 0;
                } else {
                  nextZ = b.z + (dz >= 0 ? halfZ : -halfZ);
                  vel.z = 0;
                }
              }
            }
          }

          const blockedBySpawnSide =
            pos.y < SPAWN_TOP_Y - 0.15 &&
            Math.abs(nextX) < SPAWN_HALF + PLAYER_RADIUS &&
            Math.abs(nextZ) < SPAWN_HALF + PLAYER_RADIUS &&
            (Math.abs(pos.x) >= SPAWN_HALF + PLAYER_RADIUS ||
              Math.abs(pos.z) >= SPAWN_HALF + PLAYER_RADIUS);

          pos.x = nextX;
          pos.z = nextZ;
          if (blockedBySpawnSide && grounded) {
            pos.y = SPAWN_TOP_Y;
          }

          if (vel.y > 0) {
            for (let i = 0; i < worldBricks.length; i++) {
              const b = worldBricks[i];
              const minY = b.y - b.sy * 0.5;
              const halfX = b.sx * 0.5 + PLAYER_RADIUS * 0.85;
              const halfZ = b.sz * 0.5 + PLAYER_RADIUS * 0.85;
              if (
                Math.abs(pos.x - b.x) < halfX &&
                Math.abs(pos.z - b.z) < halfZ &&
                pos.y + PLAYER_HEIGHT <= minY + 0.35 &&
                nextY + PLAYER_HEIGHT > minY
              ) {
                nextY = minY - PLAYER_HEIGHT;
                vel.y = 0;
              }
            }
          }

          const supportY = getSupportHeight(pos.x, pos.z, pos.y);
          if (supportY !== null && nextY <= supportY && vel.y <= 0) {
            pos.y = supportY;
            vel.y = 0;
            grounded = true;
            if (!prevGrounded && prevVelY < -14) {
              soundEngine.playLand(mutedRef.current);
            }
          } else {
            pos.y = nextY;
            if (supportY === null || pos.y > supportY + 0.05) {
              grounded = false;
            }
          }

          if (pos.y < VOID_RESET_Y) {
            triggerDeath(true);
          }

          // Authentic 2016 R6 Animations + Held Tool Pose + Emotes
          const horizSpeed = Math.hypot(vel.x, vel.z);
          const activeEmote =
            emoteRef.current && nowMs < emoteRef.current.expiresAt ? emoteRef.current : null;
          const holdingHandTool = activeTool === 'sword' || activeTool === 'paint';

          if (!grounded) {
            footstepAccum = 0.24;
            const airBlend = Math.min(1, dt * 16);
            r6.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
              r6.rightArmPivot.rotation.x,
              -Math.PI * 0.96,
              airBlend
            );
            r6.leftArmPivot.rotation.x = THREE.MathUtils.lerp(
              r6.leftArmPivot.rotation.x,
              -Math.PI * 0.96,
              airBlend
            );
            r6.rightArmPivot.rotation.z = THREE.MathUtils.lerp(r6.rightArmPivot.rotation.z, 0, airBlend);
            r6.leftArmPivot.rotation.z = THREE.MathUtils.lerp(r6.leftArmPivot.rotation.z, 0, airBlend);
            r6.rightLegPivot.rotation.x = THREE.MathUtils.lerp(
              r6.rightLegPivot.rotation.x,
              0.12,
              airBlend
            );
            r6.leftLegPivot.rotation.x = THREE.MathUtils.lerp(
              r6.leftLegPivot.rotation.x,
              -0.12,
              airBlend
            );
          } else if (horizSpeed > 0.8) {
            walkPhase += dt * horizSpeed * 0.68;
            const swing = Math.sin(walkPhase) * 0.76;
            r6.rightArmPivot.rotation.x = holdingHandTool ? -Math.PI * 0.48 : swing;
            r6.leftArmPivot.rotation.x = -swing;
            r6.rightArmPivot.rotation.z = 0;
            r6.leftArmPivot.rotation.z = 0;
            r6.rightLegPivot.rotation.x = -swing;
            r6.leftLegPivot.rotation.x = swing;

            const stepInterval = THREE.MathUtils.clamp(4.65 / Math.max(horizSpeed, 4), 0.26, 0.45);
            footstepAccum += dt;
            if (footstepAccum >= stepInterval) {
              footstepAccum -= stepInterval;
              soundEngine.playFootstep(stepIndex++, mutedRef.current);
            }
          } else if (activeEmote) {
            footstepAccum = 0.2;
            const t = nowMs * 0.008;
            if (activeEmote.type === 'wave') {
              r6.rightArmPivot.rotation.x = THREE.MathUtils.lerp(r6.rightArmPivot.rotation.x, -2.6, dt * 12);
              r6.rightArmPivot.rotation.z = Math.sin(t * 2.1) * 0.35 - 0.15;
              r6.leftArmPivot.rotation.x = THREE.MathUtils.lerp(r6.leftArmPivot.rotation.x, 0, dt * 10);
              r6.leftArmPivot.rotation.z = THREE.MathUtils.lerp(r6.leftArmPivot.rotation.z, 0, dt * 10);
            } else if (activeEmote.type === 'cheer') {
              r6.rightArmPivot.rotation.x = -2.75 + Math.sin(t * 2.2) * 0.25;
              r6.leftArmPivot.rotation.x = -2.75 - Math.sin(t * 2.2) * 0.25;
              r6.rightArmPivot.rotation.z = -0.25;
              r6.leftArmPivot.rotation.z = 0.25;
              r6.rightLegPivot.rotation.x = Math.sin(t * 2.2) * 0.12;
              r6.leftLegPivot.rotation.x = -Math.sin(t * 2.2) * 0.12;
            } else if (activeEmote.type === 'laugh') {
              r6.rightArmPivot.rotation.x = -0.65 + Math.sin(t * 4.2) * 0.22;
              r6.leftArmPivot.rotation.x = -0.65 - Math.sin(t * 4.2) * 0.22;
              r6.rightArmPivot.rotation.z = 0.35;
              r6.leftArmPivot.rotation.z = -0.35;
              r6.rightLegPivot.rotation.x = 0.08;
              r6.leftLegPivot.rotation.x = -0.08;
            } else {
              r6.rightArmPivot.rotation.x = Math.sin(t) * 1.05 - 0.6;
              r6.leftArmPivot.rotation.x = -Math.sin(t) * 1.05 - 0.6;
              r6.rightArmPivot.rotation.z = Math.cos(t) * 0.3;
              r6.leftArmPivot.rotation.z = -Math.cos(t) * 0.3;
              r6.rightLegPivot.rotation.x = Math.sin(t) * 0.35;
              r6.leftLegPivot.rotation.x = -Math.sin(t) * 0.35;
            }
          } else {
            footstepAccum = 0.24;
            walkPhase += dt * 1.4;
            const idleSway = Math.sin(walkPhase) * 0.035;
            const settle = Math.min(1, dt * 14);
            r6.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
              r6.rightArmPivot.rotation.x,
              holdingHandTool ? -Math.PI * 0.48 + idleSway : idleSway,
              settle
            );
            r6.leftArmPivot.rotation.x = THREE.MathUtils.lerp(
              r6.leftArmPivot.rotation.x,
              -idleSway,
              settle
            );
            r6.rightArmPivot.rotation.z = THREE.MathUtils.lerp(r6.rightArmPivot.rotation.z, 0, settle);
            r6.leftArmPivot.rotation.z = THREE.MathUtils.lerp(r6.leftArmPivot.rotation.z, 0, settle);
            r6.rightLegPivot.rotation.x = THREE.MathUtils.lerp(r6.rightLegPivot.rotation.x, 0, settle);
            r6.leftLegPivot.rotation.x = THREE.MathUtils.lerp(r6.leftLegPivot.rotation.x, 0, settle);
          }

          // Active Sword Slash or Paint Splash Arm Override
          if (nowMs < swordSlashUntil && activeTool === 'sword') {
            const p = 1 - (swordSlashUntil - nowMs) / 340;
            const swingAngle =
              p < 0.35
                ? THREE.MathUtils.lerp(-Math.PI * 0.48, -2.35, p / 0.35)
                : THREE.MathUtils.lerp(-2.35, -0.55, (p - 0.35) / 0.65);
            r6.rightArmPivot.rotation.x = swingAngle;
            r6.rightArmPivot.rotation.z = Math.sin(p * Math.PI) * 0.28;
          } else if (nowMs < paintTiltUntil && activeTool === 'paint') {
            const p = 1 - (paintTiltUntil - nowMs) / 260;
            r6.rightArmPivot.rotation.x = -Math.PI * 0.48 - Math.sin(p * Math.PI) * 0.45;
          }
        }
      }

      if (!isDead) {
        r6.root.position.copy(pos);
        r6.root.rotation.y = charYaw;
        r6.root.visible = camDist > 0.9;
      }

      const focusPos = isDead ? deathFocus : pos;
      skyMesh.position.copy(focusPos);
      sun.position.set(focusPos.x + 55, focusPos.y + 110, focusPos.z + 48);
      sun.target.position.copy(focusPos);
      sun.target.updateMatrixWorld();

      if (isDead) {
        const deathDist = Math.max(camDist, 10.5);
        _camTarget.copy(deathFocus);
        const horizD = Math.cos(camPitch) * deathDist;
        const vertD = Math.sin(camPitch) * deathDist;
        const camX = _camTarget.x + Math.sin(camYaw) * horizD;
        const camZ = _camTarget.z + Math.cos(camYaw) * horizD;
        let camY = _camTarget.y + vertD;
        if (
          !useCustomBaseplate &&
          Math.abs(camX) <= BASEPLATE_HALF &&
          Math.abs(camZ) <= BASEPLATE_HALF &&
          camY < 0.85
        ) {
          camY = 0.85;
        }
        camera.position.set(camX, camY, camZ);
        camera.lookAt(_camTarget);
      } else {
        const targetShoulderBlend = shiftLockRef.current && camDist > 0.9 ? 1 : 0;
        shiftShoulderBlend = THREE.MathUtils.lerp(
          shiftShoulderBlend,
          targetShoulderBlend,
          Math.min(1, dt * 18)
        );
        if (shiftShoulderBlend < 0.002 && targetShoulderBlend === 0) shiftShoulderBlend = 0;

        const eyeY = pos.y + 4.55;
        const targetY = THREE.MathUtils.lerp(eyeY, pos.y + 4.25, shiftShoulderBlend);
        const shoulderOffset = 1.75 * shiftShoulderBlend;
        _camTarget.set(
          pos.x + Math.cos(camYaw) * shoulderOffset,
          targetY,
          pos.z - Math.sin(camYaw) * shoulderOffset
        );

        if (camDist <= 0.9) {
          camera.position.set(pos.x, eyeY + 0.05, pos.z);
          camera.lookAt(
            pos.x - Math.sin(camYaw) * Math.cos(camPitch),
            eyeY + 0.05 - Math.sin(camPitch),
            pos.z - Math.cos(camYaw) * Math.cos(camPitch)
          );
        } else {
          const horizD = Math.cos(camPitch) * camDist;
          const vertD = Math.sin(camPitch) * camDist;
          const camX = _camTarget.x + Math.sin(camYaw) * horizD;
          const camZ = _camTarget.z + Math.cos(camYaw) * horizD;
          let camY = _camTarget.y + vertD;
          if (
            !useCustomBaseplate &&
            Math.abs(camX) <= BASEPLATE_HALF &&
            Math.abs(camZ) <= BASEPLATE_HALF &&
            camY < 0.65
          ) {
            camY = 0.65;
          }
          camera.position.set(camX, camY, camZ);
          camera.lookAt(_camTarget);
        }
      }

      renderer.render(scene, camera);

      // Project Classic Overhead R6 Nameplate (above head in third-person)
      const nameplateEl = nameplateRef.current;
      if (nameplateEl) {
        if (!isDead && camDist > 0.9 && joinReadyRef.current) {
          _nameplateWorld.set(pos.x, pos.y + 5.75, pos.z);
          _nameplateWorld.project(camera);
          if (_nameplateWorld.z < 1) {
            const nx = ((_nameplateWorld.x + 1) / 2) * container.clientWidth;
            const ny = ((-_nameplateWorld.y + 1) / 2) * container.clientHeight;
            nameplateEl.style.display = 'flex';
            nameplateEl.style.transform = `translate(-50%, -100%) translate(${nx}px, ${ny}px)`;
          } else {
            nameplateEl.style.display = 'none';
          }
        } else {
          nameplateEl.style.display = 'none';
        }
      }

      // Project classic 2016 Bubble Chat above R6 nameplate
      const bubbleEl = bubbleRef.current;
      if (bubbleEl) {
        const activeBubble = bubbleTextRef.current;
        if (activeBubble && nowMs < activeBubble.expiresAt && !isDead && camDist > 0.9) {
          _bubbleWorld.set(pos.x, pos.y + 6.55, pos.z);
          _bubbleWorld.project(camera);
          if (_bubbleWorld.z < 1) {
            const bx = ((_bubbleWorld.x + 1) / 2) * container.clientWidth;
            const by = ((-_bubbleWorld.y + 1) / 2) * container.clientHeight;
            bubbleEl.style.display = 'block';
            bubbleEl.style.transform = `translate(-50%, -100%) translate(${bx}px, ${by}px)`;
            bubbleEl.textContent = activeBubble.text;
          } else {
            bubbleEl.style.display = 'none';
          }
        } else {
          bubbleEl.style.display = 'none';
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      exitPointerLockSafe();
      exitPointerLockFnRef.current = null;
      clearInputsFnRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAllInputs);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('mousemove', onDocumentMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);

      soundEngine.dispose();
      swordRig.dispose();
      paintBucket.rig.dispose();
      gravityCoilRig.dispose();
      forceFieldGeo.dispose();
      forceFieldMat.dispose();
      forceFieldShellGeo.dispose();
      forceFieldShellMat.dispose();
      fxRingGeo.dispose();
      fxRingMat.dispose();
      r6.dispose();
      customBrickGeos.forEach((g) => g.dispose());
      customBrickMats.forEach((m) => m.dispose());
      customBrickTexs.forEach((t) => t.dispose());
      skyGeo.dispose();
      skyMat.dispose();
      skyTex.dispose();
      plateGeo?.dispose();
      plateSideMat?.dispose();
      plateTopMat?.dispose();
      colorMap?.dispose();
      bumpMap?.dispose();
      spawnGeo.dispose();
      spawnSideMat.dispose();
      spawnTopMat.dispose();
      spawnTex.dispose();
      envTarget.dispose();
      roomEnv.dispose();
      renderer.dispose();
      renderer.getContext()?.getExtension('WEBGL_lose_context')?.loseContext();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [bodyColors, customBricks, customBaseplate]);

  const activeToolDef = CLASSIC_TOOLS.find((t) => t.id === equippedTool) || null;
  const hideCursorForShiftLock = shiftLock && !menuOpen && !chatFocused && joinPhase === 'ready';

  return (
    <div
      style={{ cursor: hideCursorForShiftLock ? 'none' : ROBLOX_CURSOR_CSS }}
      className="fixed inset-0 z-50 bg-[#6eb6f5] overflow-hidden select-none"
    >
      {/* Isolated Full-Viewport WebGL Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {webGlError && (
        <div className="fixed inset-0 z-50 bg-[#e3e3e3] flex items-center justify-center p-4">
          <div className="bg-white rounded-[3px] shadow-md border border-[#d4d4d4] p-6 max-w-md w-full text-center space-y-4">
            <h2 className="text-[18px] font-semibold text-[#191919]">{webGlError}</h2>
            <button
              type="button"
              onClick={onExit}
              className="px-5 py-2 bg-[#0074bd] hover:bg-[#005f9e] text-white text-[14px] font-semibold rounded-[3px] cursor-pointer"
            >
              Back to Games
            </button>
          </div>
        </div>
      )}

      {/* Authentic 2016 Rubix16 Joining Splash Screen */}
      {joinPhase === 'connecting' && (
        <div className="fixed inset-0 z-50 bg-[#e3e3e3] flex items-center justify-center p-4">
          <div className="w-full max-w-[440px] bg-white rounded-[3px] shadow-[0_4px_18px_rgba(0,0,0,0.22)] border border-[#d4d4d4] overflow-hidden">
            <div className="bg-[#0074bd] px-5 py-3.5 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <Rubix16Logo variant="icon" />
                <span className="text-[16px] font-semibold tracking-tight">Rubix16 Player</span>
              </div>
              <span className="text-[12px] text-white/85">2016 In-App Client</span>
            </div>

            <div className="p-6 text-center space-y-4">
              <div className="flex justify-center">
                <R6AvatarImage
                  bodyColors={bodyColors}
                  mode="headshot"
                  sizePx={160}
                  sizeClass="w-[88px] h-[88px]"
                />
              </div>

              <div>
                <h1 className="text-[20px] font-semibold text-[#191919] truncate">
                  Joining {gameTitle}...
                </h1>
                <p className="mt-1 text-[13.5px] text-[#606266]">
                  Playing as <span className="font-semibold text-[#191919]">{username}</span> · by{' '}
                  {creatorUsername}
                </p>
              </div>

              <div className="w-full h-[10px] bg-[#eaecef] rounded-[2px] border border-[#d4d8dd] overflow-hidden">
                <div
                  className="h-full bg-[#00a2ff] transition-[width] duration-300 ease-out"
                  style={{ width: `${joinProgress}%` }}
                />
              </div>

              <button
                type="button"
                onClick={onExit}
                className="px-5 h-[34px] bg-[#f4f4f5] hover:bg-[#e5e7eb] text-[#3a3c40] text-[13px] font-semibold rounded-[3px] border border-[#d0d3d9] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Classic 2016 Centered Shift Lock Crosshair Reticle */}
      {shiftLock && !menuOpen && !chatFocused && joinPhase === 'ready' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center"
        >
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            <circle cx="14" cy="14" r="9.5" stroke="#1b1b1b" strokeWidth="3.2" strokeOpacity="0.6" />
            <circle cx="14" cy="14" r="9.5" stroke="#ffffff" strokeWidth="1.9" />
            <circle cx="14" cy="14" r="2.1" fill="#ffffff" stroke="#1b1b1b" strokeWidth="0.9" />
          </svg>
        </div>
      )}

      {/* Projected Floating Overhead R6 Username Nameplate */}
      <div
        ref={nameplateRef}
        style={{ display: 'none' }}
        className="pointer-events-none absolute top-0 left-0 z-10 items-center gap-1 px-2 py-0.5 rounded-[2px] text-white text-[13px] font-bold tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
      >
        {isRubix16Admin(username) && <AdminBadge variant="compact" />}
        <span>{username}</span>
      </div>

      {/* Projected Classic 2016 White Bubble Chat */}
      <div
        ref={bubbleRef}
        style={{ display: 'none' }}
        className="pointer-events-none absolute top-0 left-0 z-20 max-w-[230px] px-3 py-1.5 bg-white text-[#191919] text-[13.5px] font-semibold rounded-[6px] border border-[#c8c8c8] shadow-md text-center break-words"
      />

      {/* Authentic 2016 Roblox CoreGui Topbar */}
      <div className="absolute top-0 inset-x-0 z-30 h-[36px] bg-[rgba(31,31,31,0.52)] flex items-center justify-between px-2.5 text-white">
        <div className="flex items-center gap-3.5">
          {/* Hamburger Menu Icon */}
          <button
            type="button"
            style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
            onClick={() => setMenuOpen((prev) => !prev)}
            title="Menu (Esc)"
            aria-label="Game Menu"
            className="w-7 h-7 flex items-center justify-center hover:bg-white/15 rounded-[2px] transition-colors"
          >
            <svg width="20" height="16" viewBox="0 0 20 16" fill="none" aria-hidden="true">
              <rect y="1" width="20" height="2.4" rx="1" fill="#ffffff" />
              <rect y="6.8" width="20" height="2.4" rx="1" fill="#ffffff" />
              <rect y="12.6" width="20" height="2.4" rx="1" fill="#ffffff" />
            </svg>
          </button>

          {/* Classic 2016 Chat Speech Bubble Icon */}
          <button
            type="button"
            style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
            onClick={() => setChatOpen((prev) => !prev)}
            title="Toggle Chat"
            aria-label="Toggle Chat"
            className="w-7 h-7 flex items-center justify-center hover:bg-white/15 rounded-[2px] transition-colors"
          >
            <svg width="21" height="19" viewBox="0 0 21 19" fill="none" aria-hidden="true">
              <path
                d="M2.5 2H18.5C19.33 2 20 2.67 20 3.5V12.5C20 13.33 19.33 14 18.5 14H8.5L4 17.5V14H2.5C1.67 14 1 13.33 1 12.5V3.5C1 2.67 1.67 2 2.5 2Z"
                stroke={chatOpen ? '#00a2ff' : '#d6d6d6'}
                strokeWidth="1.8"
                fill={chatOpen ? 'rgba(0,162,255,0.18)' : 'none'}
              />
              <circle cx="6.5" cy="8" r="1.25" fill={chatOpen ? '#00a2ff' : '#d6d6d6'} />
              <circle cx="10.5" cy="8" r="1.25" fill={chatOpen ? '#00a2ff' : '#d6d6d6'} />
              <circle cx="14.5" cy="8" r="1.25" fill={chatOpen ? '#00a2ff' : '#d6d6d6'} />
            </svg>
          </button>

          {/* Classic 2016 Backpack Icon */}
          <button
            type="button"
            style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
            onClick={() => {
              setHotbarVisible(true);
              setBackpackDrawerOpen((prev) => !prev);
            }}
            title="Backpack (`)"
            aria-label="Toggle Backpack"
            className={`w-7 h-7 flex items-center justify-center rounded-[2px] transition-colors ${
              backpackDrawerOpen ? 'bg-white/25' : 'hover:bg-white/15'
            }`}
          >
            <svg width="18" height="20" viewBox="0 0 18 20" fill="none" aria-hidden="true">
              <path
                d="M6.2 4.5V3.2C6.2 2.1 7.1 1.2 8.2 1.2H9.8C10.9 1.2 11.8 2.1 11.8 3.2V4.5"
                stroke={backpackDrawerOpen ? '#00a2ff' : '#ffffff'}
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <rect
                x="2.5"
                y="4.8"
                width="13"
                height="13.4"
                rx="2.2"
                stroke={backpackDrawerOpen ? '#00a2ff' : '#ffffff'}
                strokeWidth="1.7"
              />
              <path
                d="M5.5 10.5H12.5"
                stroke={backpackDrawerOpen ? '#00a2ff' : '#ffffff'}
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <rect
                x="7.8"
                y="9.2"
                width="2.4"
                height="2.6"
                rx="0.6"
                fill={backpackDrawerOpen ? '#00a2ff' : '#ffffff'}
              />
            </svg>
          </button>
        </div>

        {/* Top-Right CoreGui Account Header + Classic 2016 Health Bar on Death */}
        <div className="flex items-center gap-3">
          {isDeadUi && (
            <div
              aria-label="Health empty"
              className="w-[74px] h-[9px] bg-[#2a0a0a] border border-[#ff3b3b]/80 rounded-[1px] overflow-hidden"
            >
              <div className="h-full w-0 bg-[#02b757]" />
            </div>
          )}
          <button
            type="button"
            style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
            onClick={() => setPlayerListOpen((prev) => !prev)}
            title="Toggle Player List (Tab)"
            className="text-right leading-tight pr-1 hover:opacity-90 transition-opacity"
          >
            <div className="flex items-center justify-end gap-1 text-[12.5px] font-bold text-white tracking-tight max-w-[185px]">
              {isRubix16Admin(username) && <AdminBadge variant="compact" />}
              <span className="truncate">{username}</span>
            </div>
            <div className="text-[10px] text-white/75 font-normal">Account: 13+</div>
          </button>
        </div>
      </div>

      {/* Authentic 2016 Top-Left Translucent Chat Box */}
      {chatOpen && (
        <div className="absolute top-[38px] left-1 z-20 w-[300px] sm:w-[365px] h-[186px] flex flex-col justify-between bg-[rgba(25,25,25,0.44)] border border-white/10 text-white">
          <div
            ref={chatScrollRef}
            className="flex-1 overflow-y-auto px-2.5 py-2 flex flex-col justify-end gap-1 text-[13px] leading-snug"
          >
            {messages.map((msg) => (
              <div key={msg.id} className="break-words drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                {msg.system ? (
                  <span className="text-white font-semibold">{msg.text}</span>
                ) : (
                  <>
                    {isRubix16Admin(msg.sender) && (
                      <span className="inline-flex align-middle mr-1">
                        <AdminBadge variant="compact" />
                      </span>
                    )}
                    <span
                      className={`font-bold ${
                        isRubix16Admin(msg.sender) ? 'text-[#ffd470]' : 'text-[#7cc8ff]'
                      }`}
                    >
                      [{msg.sender}]:{' '}
                    </span>
                    <span className="text-white">{msg.text}</span>
                  </>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleSendChat} className="p-1.5 pt-0.5">
            <input
              ref={chatInputRef}
              type="text"
              value={chatInput}
              maxLength={120}
              style={{ cursor: ROBLOX_CURSOR_CSS }}
              onFocus={() => {
                chatFocusedRef.current = true;
                setChatFocused(true);
              }}
              onBlur={() => {
                chatFocusedRef.current = false;
                setChatFocused(false);
              }}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder='To chat click here or press "/" key'
              className={`w-full px-2 py-1 text-[12.5px] border border-black/50 rounded-[1px] focus:outline-none transition-colors ${
                chatFocused
                  ? 'bg-[rgba(245,245,245,0.92)] text-[#191919] placeholder:text-[#555]'
                  : 'bg-[rgba(210,210,210,0.62)] text-[#1d1d1d] placeholder:text-[#2a2a2a]/85'
              }`}
            />
          </form>
        </div>
      )}

      {/* Authentic 2016 Top-Right Compact Player List */}
      {playerListOpen && (
        <div className="hidden sm:block absolute top-[38px] right-0 z-20 w-[184px] bg-[rgba(31,31,31,0.5)] text-white border-l border-b border-white/10">
          <div className="px-2.5 py-1.5 flex items-center gap-2 text-[12.5px] font-semibold">
            {isRubix16Admin(username) ? (
              <AdminBadge variant="compact" />
            ) : (
              <span
                aria-hidden="true"
                className="w-4 h-4 rounded-full bg-[#e69d2c] border border-[#ffcf70] flex items-center justify-center text-[9px] font-extrabold text-[#3d2300] shrink-0"
              >
                R
              </span>
            )}
            <span className="truncate">{username}</span>
          </div>
        </div>
      )}

      {/* Bottom-Center 2016 Backpack Drawer + Paint Color Strip + Classic 3-Slot Hotbar */}
      {hotbarVisible && !menuOpen && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2">
          {/* Expanded Backpack Info Drawer when Backpack Icon is Toggled */}
          {backpackDrawerOpen && (
            <div className="bg-[rgba(26,28,32,0.82)] border border-white/20 rounded-[3px] px-3.5 py-2.5 text-white text-[12px] shadow-lg max-w-[320px]">
              <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-white/10">
                <span className="font-bold text-[12.5px]">2016 Classic Backpack</span>
                <button
                  type="button"
                  style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                  onClick={() => setBackpackDrawerOpen(false)}
                  className="text-white/70 hover:text-white text-[11px]"
                >
                  Close
                </button>
              </div>
              <div className="space-y-1 text-white/85">
                <div>
                  <span className="font-bold text-white">[1] Classic Sword:</span> Click to slash & lunge
                </div>
                <div>
                  <span className="font-bold text-white">[2] Paint Bucket:</span> Click any brick to repaint
                </div>
                <div>
                  <span className="font-bold text-white">[3] Gravity Coil:</span> Equip for super jump
                </div>
              </div>
            </div>
          )}

          {/* Classic BrickColor Swatch Picker while Paint Bucket is Equipped */}
          {equippedTool === 'paint' && (
            <div className="bg-[rgba(28,30,34,0.82)] border border-white/20 rounded-[3px] px-2 py-1.5 flex items-center gap-1.5 shadow">
              {PAINT_SWATCHES.map((swatch) => {
                const isSelected = paintColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    style={{ backgroundColor: swatch.hex, cursor: ROBLOX_HOVER_CURSOR_CSS }}
                    onClick={() => setPaintColor(swatch.hex)}
                    title={swatch.name}
                    aria-label={`Select paint color ${swatch.name}`}
                    className={`w-5 h-5 rounded-[2px] border transition-transform ${
                      isSelected ? 'border-white scale-110 ring-1 ring-[#00a2ff]' : 'border-black/45'
                    }`}
                  />
                );
              })}
            </div>
          )}

          {/* Active Tool Hint */}
          {activeToolDef && (
            <div className="px-2.5 py-0.5 bg-[rgba(22,24,28,0.65)] rounded-[2px] text-[11px] font-semibold text-white/90">
              {activeToolDef.name}
              {activeToolDef.id === 'sword' && ' · Click to Slash'}
              {activeToolDef.id === 'paint' && ' · Click Brick to Paint'}
              {activeToolDef.id === 'coil' && ' · Low Gravity Active'}
            </div>
          )}

          {/* Classic 2016 Dark Translucent Tool Hotbar Slots */}
          <div className="flex items-center gap-1.5">
            {CLASSIC_TOOLS.map((tool) => {
              const isSelected = equippedTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                  onClick={() => toggleToolSlot(tool.id)}
                  title={`${tool.name} (${tool.slot})`}
                  className={`relative w-[62px] h-[62px] rounded-[3px] flex flex-col items-center justify-center gap-1 transition-colors border-2 ${
                    isSelected
                      ? 'bg-[rgba(45,50,60,0.86)] border-[#00a2ff] text-white'
                      : 'bg-[rgba(31,31,31,0.62)] hover:bg-[rgba(48,48,48,0.75)] border-white/15 text-white/85'
                  }`}
                >
                  <span className="absolute top-1 left-1.5 text-[10px] font-bold text-white/80 leading-none">
                    {tool.slot}
                  </span>

                  {/* Clean crisp SVG emblem for each 2016 gear */}
                  {tool.id === 'sword' && (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M19 3L10.5 11.5L12.5 13.5L21 5L19 3Z"
                        fill="#d8dee9"
                        stroke="#ffffff"
                        strokeWidth="1.1"
                      />
                      <path d="M7.5 10.5L13.5 16.5" stroke="#9aa4b2" strokeWidth="2.2" strokeLinecap="round" />
                      <path d="M9.5 14.5L5.2 18.8" stroke="#c89d66" strokeWidth="2.4" strokeLinecap="round" />
                    </svg>
                  )}
                  {tool.id === 'paint' && (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M7 9.5C7 6.5 9.2 4.5 12 4.5C14.8 4.5 17 6.5 17 9.5"
                        stroke="#c8cfd8"
                        strokeWidth="1.6"
                      />
                      <rect x="6" y="9" width="12" height="10.5" rx="1.5" fill="#d0d6df" />
                      <rect x="6" y="11" width="12" height="3.2" fill={paintColor} />
                      <ellipse cx="12" cy="9.2" rx="5.2" ry="1.6" fill={paintColor} />
                    </svg>
                  )}
                  {tool.id === 'coil' && (
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M7 7.5C7 6 17 6 17 8.5C17 11 7 10 7 12.5C7 15 17 14 17 16.5C17 19 7 18 7 19"
                        stroke="#3db4ff"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}

                  <span className="text-[10.5px] font-semibold leading-none">{tool.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile Touch Controls */}
      <div className="md:hidden absolute bottom-20 inset-x-4 z-20 flex items-end justify-between pointer-events-none">
        <div className="grid grid-cols-3 gap-1.5 pointer-events-auto">
          <div />
          <button
            type="button"
            onPointerDown={() => {
              virtualInputRef.current.forward = true;
            }}
            onPointerUp={() => {
              virtualInputRef.current.forward = false;
            }}
            onPointerLeave={() => {
              virtualInputRef.current.forward = false;
            }}
            className="w-12 h-12 bg-[rgba(25,25,25,0.62)] text-white font-bold rounded-[4px]"
          >
            W
          </button>
          <div />
          <button
            type="button"
            onPointerDown={() => {
              virtualInputRef.current.left = true;
            }}
            onPointerUp={() => {
              virtualInputRef.current.left = false;
            }}
            onPointerLeave={() => {
              virtualInputRef.current.left = false;
            }}
            className="w-12 h-12 bg-[rgba(25,25,25,0.62)] text-white font-bold rounded-[4px]"
          >
            A
          </button>
          <button
            type="button"
            onPointerDown={() => {
              virtualInputRef.current.backward = true;
            }}
            onPointerUp={() => {
              virtualInputRef.current.backward = false;
            }}
            onPointerLeave={() => {
              virtualInputRef.current.backward = false;
            }}
            className="w-12 h-12 bg-[rgba(25,25,25,0.62)] text-white font-bold rounded-[4px]"
          >
            S
          </button>
          <button
            type="button"
            onPointerDown={() => {
              virtualInputRef.current.right = true;
            }}
            onPointerUp={() => {
              virtualInputRef.current.right = false;
            }}
            onPointerLeave={() => {
              virtualInputRef.current.right = false;
            }}
            className="w-12 h-12 bg-[rgba(25,25,25,0.62)] text-white font-bold rounded-[4px]"
          >
            D
          </button>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          {(equippedTool === 'sword' || equippedTool === 'paint') && (
            <button
              type="button"
              onClick={() => useToolFnRef.current?.()}
              className="w-14 h-14 rounded-full bg-[#0074bd]/90 border-2 border-white/50 text-white text-[12px] font-bold"
            >
              USE
            </button>
          )}
          <button
            type="button"
            onPointerDown={() => {
              virtualInputRef.current.jump = true;
            }}
            onPointerUp={() => {
              virtualInputRef.current.jump = false;
            }}
            onPointerLeave={() => {
              virtualInputRef.current.jump = false;
            }}
            className="w-16 h-16 rounded-full bg-[rgba(25,25,25,0.68)] border-2 border-white/40 text-white text-[13px] font-bold"
          >
            JUMP
          </button>
        </div>
      </div>

      {/* Classic 2016 Roblox In-Game Escape Menu Overlay */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[rgba(12,14,18,0.68)] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Rubix16 Game Menu"
        >
          <div className="w-full max-w-[660px] flex flex-col text-white">
            {/* Top 5-Tab Header Bar */}
            <div className="bg-[rgba(78,84,96,0.94)] h-[52px] grid grid-cols-5 border-b border-black/30 rounded-t-[2px] overflow-hidden">
              <button
                type="button"
                style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                onClick={() => {
                  setMenuTab('players');
                  setInspectingSelf(false);
                }}
                className={`relative flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                  menuTab === 'players'
                    ? 'text-white'
                    : 'text-white/75 hover:text-white hover:bg-white/5'
                }`}
              >
                <Users className="w-5 h-5" strokeWidth={1.75} />
                <span className="hidden sm:inline">Players</span>
                {menuTab === 'players' && (
                  <span className="absolute bottom-0 inset-x-0 h-[3px] bg-[#00a2ff]" />
                )}
              </button>

              <button
                type="button"
                style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                onClick={() => setMenuTab('settings')}
                className={`relative flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                  menuTab === 'settings'
                    ? 'text-white'
                    : 'text-white/75 hover:text-white hover:bg-white/5'
                }`}
              >
                <Settings className="w-5 h-5" strokeWidth={1.75} />
                <span className="hidden sm:inline">Settings</span>
                {menuTab === 'settings' && (
                  <span className="absolute bottom-0 inset-x-0 h-[3px] bg-[#00a2ff]" />
                )}
              </button>

              <button
                type="button"
                disabled
                title="Report"
                className="flex items-center justify-center gap-2 text-[14px] font-semibold text-white/50"
              >
                <Flag className="w-4 h-4" strokeWidth={1.75} />
                <span className="hidden sm:inline">Report</span>
              </button>

              <button
                type="button"
                style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                onClick={() => setMenuTab('help')}
                className={`relative flex items-center justify-center gap-2 text-[14px] font-semibold transition-colors ${
                  menuTab === 'help'
                    ? 'text-white'
                    : 'text-white/75 hover:text-white hover:bg-white/5'
                }`}
              >
                <HelpCircle className="w-5 h-5" strokeWidth={1.75} />
                <span className="hidden sm:inline">Help</span>
                {menuTab === 'help' && (
                  <span className="absolute bottom-0 inset-x-0 h-[3px] bg-[#00a2ff]" />
                )}
              </button>

              <button
                type="button"
                disabled
                title="Record"
                className="flex items-center justify-center gap-2 text-[14px] font-semibold text-white/50"
              >
                <Video className="w-5 h-5" strokeWidth={1.75} />
                <span className="hidden sm:inline">Record</span>
              </button>
            </div>

            {/* Menu Body Panel */}
            <div className="bg-[rgba(24,26,30,0.45)] px-0 py-3 min-h-[340px] max-h-[380px] overflow-y-auto">
              {menuTab === 'players' && (
                <div className="space-y-2.5 pr-1">
                  <button
                    type="button"
                    style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                    onClick={handleInviteFriends}
                    className="w-full h-[46px] px-4 bg-[rgba(76,79,86,0.74)] hover:bg-[rgba(94,98,107,0.84)] rounded-[2px] flex items-center justify-between text-left transition-colors"
                  >
                    <span className="flex items-center gap-3 text-[15px] font-medium text-white">
                      <Mail className="w-5 h-5 text-white/90" strokeWidth={1.8} />
                      <span>Invite friends to play</span>
                    </span>
                    {inviteCopied && (
                      <span className="text-[12.5px] font-semibold text-[#66d9ff]">
                        Invite link copied!
                      </span>
                    )}
                  </button>

                  <div className="bg-[rgba(76,79,86,0.74)] rounded-[2px] px-3.5 py-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <R6AvatarImage
                        bodyColors={bodyColors}
                        mode="fullbody"
                        sizePx={160}
                        sizeClass="w-9 h-9"
                        rounded={false}
                        alt={username}
                        className="!bg-[rgba(30,33,38,0.6)] !border-white/10 !shadow-none"
                      />
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[15px] font-medium text-white truncate">
                          {username}
                        </span>
                        {isRubix16Admin(username) && <AdminBadge variant="inline" />}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        title="Report Player"
                        className="p-1.5 text-white/40"
                        aria-hidden="true"
                      >
                        <Flag className="w-4 h-4" strokeWidth={1.8} />
                      </span>

                      <button
                        type="button"
                        style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                        onClick={() => setInspectingSelf((prev) => !prev)}
                        className="w-[88px] py-1.5 bg-[rgba(104,111,125,0.88)] hover:bg-[rgba(124,132,148,0.95)] text-white text-[13.5px] font-semibold rounded-[2px] border border-white/10 transition-colors"
                      >
                        {inspectingSelf ? 'Close' : 'View'}
                      </button>

                      <button
                        type="button"
                        disabled
                        className="w-[126px] py-1.5 bg-[rgba(96,102,115,0.52)] text-white/55 text-[13.5px] font-semibold rounded-[2px] border border-white/5"
                      >
                        You
                      </button>
                    </div>
                  </div>

                  {inspectingSelf && (
                    <div className="bg-[rgba(56,60,68,0.85)] rounded-[2px] p-4 border border-white/10 flex items-center gap-4">
                      <R6AvatarImage
                        bodyColors={bodyColors}
                        mode="fullbody"
                        sizePx={240}
                        sizeClass="w-24 h-24"
                        rounded={false}
                        alt={username}
                        className="!bg-[rgba(24,26,30,0.6)] !border-white/10 !shadow-none"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[16px] font-bold text-white truncate">
                            {username}
                          </span>
                          {isRubix16Admin(username) && <AdminBadge variant="inline" />}
                        </div>
                        <div className="text-[13px] text-white/75">
                          R6 Avatar · {gameTitle} by {creatorUsername}
                        </div>
                        <div className="text-[12px] text-white/55">
                          Customize your body colors anytime from the Character page.
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {menuTab === 'settings' && (
                <div className="space-y-2.5">
                  <div className="h-[48px] px-4 bg-[rgba(76,79,86,0.74)] rounded-[2px] flex items-center justify-between">
                    <span className="text-[14.5px] font-medium text-white">Camera Mode</span>
                    <button
                      type="button"
                      style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                      onClick={() =>
                        setCameraMode((prev) => (prev === 'classic' ? 'follow' : 'classic'))
                      }
                      className="w-[120px] py-1.5 bg-[rgba(104,111,125,0.88)] hover:bg-[rgba(124,132,148,0.95)] rounded-[2px] text-[13.5px] font-semibold text-white transition-colors"
                    >
                      {cameraMode === 'classic' ? 'Classic' : 'Follow'}
                    </button>
                  </div>

                  <div className="h-[48px] px-4 bg-[rgba(76,79,86,0.74)] rounded-[2px] flex items-center justify-between">
                    <span className="text-[14.5px] font-medium text-white">Mouse Sensitivity</span>
                    <button
                      type="button"
                      style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                      onClick={() =>
                        setSensitivity((prev) =>
                          prev === 'low' ? 'normal' : prev === 'normal' ? 'high' : 'low'
                        )
                      }
                      className="w-[120px] py-1.5 bg-[rgba(104,111,125,0.88)] hover:bg-[rgba(124,132,148,0.95)] rounded-[2px] text-[13.5px] font-semibold text-white capitalize transition-colors"
                    >
                      {sensitivity}
                    </button>
                  </div>

                  <div className="h-[48px] px-4 bg-[rgba(76,79,86,0.74)] rounded-[2px] flex items-center justify-between">
                    <span className="text-[14.5px] font-medium text-white">Shift Lock Switch</span>
                    <button
                      type="button"
                      style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                      onClick={() => setShiftLockEnabled((prev) => !prev)}
                      className={`w-[120px] py-1.5 rounded-[2px] text-[13.5px] font-semibold transition-colors ${
                        shiftLockEnabled
                          ? 'bg-[#0074bd] text-white'
                          : 'bg-[rgba(104,111,125,0.88)] hover:bg-[rgba(124,132,148,0.95)] text-white'
                      }`}
                    >
                      {shiftLockEnabled ? 'On' : 'Off'}
                    </button>
                  </div>

                  <div className="h-[48px] px-4 bg-[rgba(76,79,86,0.74)] rounded-[2px] flex items-center justify-between">
                    <span className="text-[14.5px] font-medium text-white">Sound Volume</span>
                    <button
                      type="button"
                      style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                      onClick={() => setMuted((prev) => !prev)}
                      className="w-[120px] py-1.5 bg-[rgba(104,111,125,0.88)] hover:bg-[rgba(124,132,148,0.95)] rounded-[2px] text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      <span>{muted ? 'Muted' : 'On'}</span>
                    </button>
                  </div>
                </div>
              )}

              {menuTab === 'help' && (
                <div className="bg-[rgba(76,79,86,0.74)] rounded-[2px] p-4 space-y-2 text-[13.5px] text-white/90">
                  <div className="font-semibold text-white text-[15px] pb-1">Controls</div>
                  <div><span className="font-bold text-white">W A S D / Arrows:</span> Move character</div>
                  <div><span className="font-bold text-white">Space:</span> Jump</div>
                  <div><span className="font-bold text-white">1 / 2 / 3 Keys:</span> Equip Classic Sword, Paint Bucket, or Gravity Coil</div>
                  <div><span className="font-bold text-white">Left Click:</span> Use equipped tool (Slash / Repaint bricks)</div>
                  <div><span className="font-bold text-white">Drag Mouse / Left-Right Arrows:</span> Rotate camera</div>
                  <div><span className="font-bold text-white">Scroll / I / O:</span> Zoom camera (into First-Person)</div>
                  <div><span className="font-bold text-white">Shift:</span> Toggle Shift Lock</div>
                  <div><span className="font-bold text-white">/ Key:</span> Chat (`/e wave`, `/e dance`, `/e cheer`, `/e laugh`, `/reset`)</div>
                  <div><span className="font-bold text-white">Tab:</span> Toggle Player List</div>
                </div>
              )}
            </div>

            {/* Bottom 3 Classic Keycap Action Buttons */}
            <div className="pt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                onClick={() => {
                  resetFnRef.current?.();
                  setMenuOpen(false);
                }}
                className="h-[46px] px-3 bg-[rgba(88,95,108,0.92)] hover:bg-[rgba(108,116,132,0.96)] border border-white/10 rounded-[3px] flex items-center gap-3 transition-colors"
              >
                <span className="w-7 h-7 rounded-[3px] border-2 border-white/90 flex items-center justify-center text-[13px] font-bold text-white shrink-0">
                  R
                </span>
                <span className="text-[14.5px] font-semibold text-white">Reset Character</span>
              </button>

              <button
                type="button"
                style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                onClick={onExit}
                className="h-[46px] px-3 bg-[rgba(88,95,108,0.92)] hover:bg-[rgba(108,116,132,0.96)] border border-white/10 rounded-[3px] flex items-center gap-3 transition-colors"
              >
                <span className="w-7 h-7 rounded-[3px] border-2 border-white/90 flex items-center justify-center text-[13px] font-bold text-white shrink-0">
                  L
                </span>
                <span className="text-[14.5px] font-semibold text-white">Leave Game</span>
              </button>

              <button
                type="button"
                style={{ cursor: ROBLOX_HOVER_CURSOR_CSS }}
                onClick={() => setMenuOpen(false)}
                className="h-[46px] px-3 bg-[rgba(88,95,108,0.92)] hover:bg-[rgba(108,116,132,0.96)] border border-white/10 rounded-[3px] flex items-center gap-3 transition-colors"
              >
                <span className="px-1.5 h-7 rounded-[3px] border-2 border-white/90 flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                  ESC
                </span>
                <span className="text-[14.5px] font-semibold text-white">Resume Game</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
