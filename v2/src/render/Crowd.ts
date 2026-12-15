// Every agent through vertex animation textures: one instanced draw per LOD
// tier, no SkinnedMesh anywhere. The human and its clips are baked in Blender
// (assets/blender/human.py) into a uint16 texture, one row per frame (position
// quantised to the LOD's bounds, normal octahedral in the 4th channel), and the
// vertex shader fetches by gl_VertexID.
//
// Per instance: aXform (x, z, heading, scale), aAnim (clipA + 16·clipB,
// timeA, timeB, weightA) for 0.25 s cross-fades, aLook (outfit row, skin,
// hair, mood) and aStyle, a bitmask of the mesh parts this agent wears (body
// build, hairstyle, hat, garments; A9). Parts not worn collapse to a point.
// Walk time advances with distance travelled, not wall time, so feet don't slide.

import * as THREE from 'three';
import { AGENT_STRIDE, AgentKind, Anim, type Snapshot } from '@/shared/contracts';
import vatJsonUrl from '../../assets/models/human.vat.json?url';
import vatBinUrl from '../../assets/models/human.vat.bin?url';
import {
  CLIP_CLAP,
  CROWD_LOD,
  FEMALE_BIT,
  FEMALE_NEVER,
  HAIR,
  MALE_NEVER,
  SKIN,
  hash32,
  lookFor,
  paletteTexture,
  simClip,
} from './crowd/appearance';
import { billboardMaterial, patchDepth, patchStandard } from './crowd/shaders';

export {
  CLIP_CHIPS,
  CLIP_CLAP,
  CLIP_PRESS,
  CLIP_SPIN,
  CROWD_LOD,
  FEMALE_NEVER,
  MALE_NEVER,
  PARTS,
  lookFor,
  partBit,
  simClip,
  type Part,
} from './crowd/appearance';

const MAX = 2048;
/** Metres per walk cycle at the baked 1 s cycle (two steps). */
const STRIDE = 1.3;
const FADE_S = 0.25;
/** Most guests drawn at full detail (LOD0, which also casts the shadow) in one
 *  frame: the nearest ones. A dense crowd inside the LOD0 band would otherwise
 *  take High past its 1.5M-triangle budget; the rest of the band draws LOD1. */
export const FULL_DETAIL_MAX = 32;

/** Pure: which of these agents (by distance) keep full detail, nearest first. */
export function nearestFirst(dists: readonly number[], max: number): Set<number> {
  const idx = dists.map((_, i) => i);
  if (idx.length > max) idx.sort((p, q) => dists[p]! - dists[q]! || p - q);
  return new Set(idx.slice(0, Math.max(0, max)));
}
/** A guest who gets up from a stool without walking off (done playing, now
 *  looking around, or cheering) steps this far back so it isn't standing in
 *  the stool; the sim parks it on the seat marker either way. */
const STEP_OFF = 0.4;
const STEP_OFF_S = 0.35;

interface VatMeta {
  clips: { name: string; start: number; frames: number; fps: number; loop: boolean }[];
  frames: number;
  lods: {
    vertexCount: number;
    indexCount: number;
    width: number;
    height: number;
    indexOffset: number;
    regionOffset: number;
    partOffset: number;
    vatOffset: number;
    boundsMin: [number, number, number];
    boundsMax: [number, number, number];
  }[];
  parts: string[];
}

// ---------- tiers ----------

class Tier {
  readonly mesh: THREE.Mesh;
  readonly geo: THREE.InstancedBufferGeometry;
  readonly xform = new Float32Array(MAX * 4);
  readonly anim = new Float32Array(MAX * 4);
  readonly look = new Float32Array(MAX * 4);
  readonly style = new Float32Array(MAX);
  count = 0;

  constructor(base: THREE.BufferGeometry, material: THREE.Material, depth?: THREE.Material) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
    for (const [k, arr] of [
      ['aXform', this.xform],
      ['aAnim', this.anim],
      ['aLook', this.look],
    ] as const) {
      const a = new THREE.InstancedBufferAttribute(arr, 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
    }
    const st = new THREE.InstancedBufferAttribute(this.style, 1);
    st.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aStyle', st);
    g.instanceCount = 0;
    this.geo = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false; // agents are culled per instance on the CPU
    if (depth) {
      this.mesh.customDepthMaterial = depth;
      this.mesh.castShadow = true;
    }
    this.mesh.receiveShadow = true;
  }

  begin(): void {
    this.count = 0;
  }

  push(x: number, z: number, heading: number, scale: number, a: Float32Array, l: Float32Array, style: number) {
    this.style[this.count] = style;
    const i = this.count++ * 4;
    this.xform[i] = x;
    this.xform[i + 1] = z;
    this.xform[i + 2] = heading;
    this.xform[i + 3] = scale;
    this.anim.set(a, i);
    this.look.set(l, i);
  }

  end(): void {
    this.geo.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    for (const k of ['aXform', 'aAnim', 'aLook']) {
      const a = this.geo.attributes[k] as THREE.InstancedBufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * 4);
      a.needsUpdate = true;
    }
    const st = this.geo.attributes.aStyle as THREE.InstancedBufferAttribute;
    st.clearUpdateRanges();
    st.addUpdateRange(0, this.count);
    st.needsUpdate = true;
  }
}

/**
 * Casts the shadows of a LOD0 tier with the matching LOD1 mesh (A9). LOD0 is
 * the 2.4–2.8k-triangle close-up body; drawing it a second time into the shadow
 * map doubled the crowd's cost in dense close views. The proxy shares the LOD0
 * tier's instance attributes, so it needs no per-frame copy. Its draw range is
 * empty except inside the shadow pass: other passes still issue one empty call.
 */
class ShadowProxy {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.InstancedBufferGeometry();

  constructor(
    private readonly of: Tier,
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    depth: THREE.Material,
  ) {
    const g = this.geo;
    g.index = shape.index;
    for (const [k, a] of Object.entries(shape.attributes)) g.setAttribute(k, a);
    for (const k of ['aXform', 'aAnim', 'aLook', 'aStyle']) g.setAttribute(k, of.geo.attributes[k]!);
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = true;
    this.mesh.onBeforeShadow = () => g.setDrawRange(0, Infinity);
    this.mesh.onAfterShadow = () => g.setDrawRange(0, 0);
  }

  sync(): void {
    this.geo.instanceCount = this.of.count;
    this.mesh.visible = this.of.count > 0;
  }
}

// ---------- agents ----------

interface AgentState {
  x: number;
  z: number;
  heading: number;
  clip: number;
  prevClip: number;
  tA: number;
  tB: number;
  fade: number;
  frame: number;
  look: Float32Array;
  scale: number;
  /** Parts worn (aStyle). */
  style: number;
  /** The sim's last anim, and the clip it maps to here (play/deal by what's nearby). */
  sim: number;
  simClip: number;
  /** Cheers or claps at a big win. */
  cheerClip: number;
  /** Where the agent last sat, facing the table; NaN when it isn't on a seat. */
  seatX: number;
  seatZ: number;
  seatHeading: number;
  /** 0 on the seat, 1 stepped back off it. */
  off: number;
}

const animBuf = new Float32Array(4);
const sphere = new THREE.Sphere();
const frustum = new THREE.Frustum();
const projScreen = new THREE.Matrix4();

export class Crowd {
  readonly group = new THREE.Group();
  /** Distances where agents drop to LOD1 and LOD2; Low quality shortens them (A8). */
  lodBands: readonly [number, number] = CROWD_LOD;
  /** Big-win cheers (A12): standing guests inside a circle cheer until `until` (performance.now s). */
  private cheers: { x: number; z: number; r2: number; until: number }[] = [];
  private tiers: Tier[] = [];
  private shadows: ShadowProxy[] = [];
  private vatTextures: THREE.DataTexture[] = [];
  private ownedMaterials: THREE.Material[] = [];
  private disposed = false;
  private states = new Map<number, AgentState>();
  private prevIndex = new Map<number, number>();
  private indexedPrev: Snapshot | null = null;
  private frame = 0;
  private palette = paletteTexture();
  ready = false;
  /** This frame's LOD0-band agents, waiting for the full-detail budget. */
  private near: { d: number; x: number; z: number; st: AgentState; anim: [number, number, number, number] }[] = [];
  /** Agents drawn last frame: [key, x, z] for picking. */
  private drawn: { id: number; x: number; z: number }[] = [];
  private clipDur: number[] = [];
  /** What game (catalog `game`, or '' for a seated machine with none) is at
   *  (x, z), for picking the play clip; Stage sets it from the object list. */
  gameAt: (x: number, z: number) => string | undefined = () => undefined;

  constructor() {
    this.group.name = 'crowd';
    void this.load();
  }

  private async load(): Promise<void> {
    const [meta, bin] = await Promise.all([
      fetch(vatJsonUrl).then((r) => r.json() as Promise<VatMeta>),
      fetch(vatBinUrl).then((r) => r.arrayBuffer()),
    ]);
    if (this.disposed) return;
    const clips = Array.from({ length: 16 }, (_, i) => {
      const c = meta.clips[i];
      return c ? new THREE.Vector4(c.start, c.frames, c.fps, c.loop ? 1 : 0) : new THREE.Vector4(0, 1, 1, 1);
    });
    this.clipDur = meta.clips.map((c) => c.frames / c.fps);
    for (let li = 0; li < meta.lods.length; li++) {
      const L = meta.lods[li]!;
      const tex = new THREE.DataTexture(
        new Uint16Array(bin, L.vatOffset, L.width * L.height * 4),
        L.width,
        L.height,
        THREE.RGBAIntegerFormat,
        THREE.UnsignedShortType,
      );
      tex.internalFormat = 'RGBA16UI';
      tex.minFilter = tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      this.vatTextures.push(tex);
      const lo = new THREE.Vector3(...L.boundsMin);
      const size = new THREE.Vector3(...L.boundsMax).sub(lo);
      const u = {
        uVat: { value: tex },
        uVatMin: { value: lo },
        uVatSize: { value: size },
        uClips: { value: clips },
        uPalette: { value: this.palette },
      };
      const geo = new THREE.BufferGeometry();
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, L.indexOffset, L.indexCount), 1));
      const region = new Float32Array(L.vertexCount);
      const r8 = new Uint8Array(bin, L.regionOffset, L.vertexCount);
      for (let i = 0; i < L.vertexCount; i++) region[i] = r8[i]!;
      geo.setAttribute('aRegion', new THREE.BufferAttribute(region, 1));
      const part = new Float32Array(L.vertexCount);
      const p8 = new Uint8Array(bin, L.partOffset, L.vertexCount);
      for (let i = 0; i < L.vertexCount; i++) part[i] = p8[i]!;
      geo.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
      // Rest positions only satisfy three's attribute bookkeeping; the shader
      // reads the pose from the VAT.
      const rest = new Float32Array(L.vertexCount * 3);
      const q = new Uint16Array(bin, L.vatOffset, L.width * 4);
      for (let i = 0; i < L.vertexCount; i++)
        for (let k = 0; k < 3; k++) rest[i * 3 + k] = L.boundsMin[k]! + (q[i * 4 + k]! / 65535) * (L.boundsMax[k]! - L.boundsMin[k]!);
      geo.setAttribute('position', new THREE.BufferAttribute(rest, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(L.vertexCount * 3), 3));
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0 });
      patchStandard(mat, u);
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      patchDepth(depth, u);
      this.ownedMaterials.push(mat, depth);
      // One draw per build (tiers: LOD0 male, LOD0 female, LOD1 male, LOD1 female).
      const all = geo.index!.array as Uint16Array;
      for (const never of [MALE_NEVER, FEMALE_NEVER]) {
        const keep: number[] = [];
        for (let t = 0; t < all.length; t += 3) {
          const pt = p8[all[t]!]!;
          if (pt === 0 || !((never >> (pt - 1)) & 1)) keep.push(all[t]!, all[t + 1]!, all[t + 2]!);
        }
        const g = geo.clone();
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1));
        // LOD0 casts no shadow itself; a proxy below casts it with LOD1.
        const tier = new Tier(g, mat);
        this.tiers.push(tier);
        this.group.add(tier.mesh);
        if (li === 1) {
          const proxy = new ShadowProxy(this.tiers[this.tiers.length - 3]!, g, mat, depth);
          this.shadows.push(proxy);
          this.group.add(proxy.mesh);
        }
      }
      geo.dispose();
    }
    const quad = new THREE.PlaneGeometry(0.5, 1.82).translate(0, 0.91, 0);
    const bbMat = billboardMaterial(this.palette);
    this.ownedMaterials.push(bbMat);
    const bb = new Tier(quad, bbMat);
    this.tiers.push(bb);
    this.group.add(bb.mesh);
    this.ready = true;
  }

  get count(): number {
    return this.drawn.length;
  }

  update(prev: Snapshot | null, curr: Snapshot, alpha: number, camera: THREE.Camera, dt: number): void {
    if (!this.ready) return;
    this.frame++;
    if (prev !== this.indexedPrev) {
      this.prevIndex.clear();
      if (prev)
        for (let i = 0; i < prev.agentCount; i++) {
          const o = i * AGENT_STRIDE;
          this.prevIndex.set(prev.agents[o + 7]! * 8 + prev.agents[o + 4]!, o);
        }
      this.indexedPrev = prev;
    }
    camera.updateMatrixWorld();
    projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);
    const cam = camera.position;
    for (const t of this.tiers) t.begin();
    this.drawn.length = 0;
    const a = curr.agents;
    const n = Math.min(MAX, curr.agentCount);
    const walkDur = this.clipDur[1] ?? 1;
    const nowS = performance.now() / 1000;
    for (let i = 0; i < n; i++) {
      const o = i * AGENT_STRIDE;
      const kind = a[o + 4]!;
      const id = a[o + 7]!;
      const key = id * 8 + kind;
      let x = a[o]!;
      let z = a[o + 1]!;
      const po = prev ? this.prevIndex.get(key) : undefined;
      if (prev && po !== undefined) {
        x = prev.agents[po]! + (x - prev.agents[po]!) * alpha;
        z = prev.agents[po + 1]! + (z - prev.agents[po + 1]!) * alpha;
      }
      let st = this.states.get(key);
      if (!st) {
        st = this.spawn(key, kind, a[o + 5]!, x, z, a[o + 2]!);
        this.states.set(key, st);
      }
      st.frame = this.frame;
      const dx = x - st.x;
      const dz = z - st.z;
      const dist = Math.hypot(dx, dz);
      st.x = x;
      st.z = z;
      const simAnim = a[o + 3]!;
      if (simAnim !== st.sim) {
        st.sim = simAnim;
        st.simClip = simClip(simAnim, kind, simAnim === Anim.Play ? this.gameAt(x, z) : undefined);
      }
      let clip = st.simClip;
      // The sim may still say Idle for a tick while the agent is visibly moving.
      if (clip === Anim.Idle && dist > 0.6 * dt) clip = Anim.Walk;
      // Bystanders standing near a big win cheer along (cosmetic; the sim keeps its pose).
      if (clip === Anim.Idle && kind === AgentKind.Guest && this.cheers.length && this.cheering(x, z, nowS))
        clip = st.cheerClip;
      if (clip !== st.clip) {
        st.prevClip = st.clip;
        st.tB = st.tA;
        st.tA = clip === Anim.Walk ? st.tA % walkDur : 0;
        st.clip = clip;
        st.fade = 0;
      }
      st.fade = Math.min(1, st.fade + dt / FADE_S);
      st.tA += clip === Anim.Walk ? (dist / STRIDE) * walkDur : dt;
      st.tB += dt;
      // Face the direction of travel while moving, the sim's heading otherwise;
      // ease toward it so a 10 Hz heading doesn't snap.
      const target = dist > 0.15 * dt ? Math.atan2(dx, dz) : a[o + 2]!;
      let dh = target - st.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      st.heading += dh * (1 - Math.exp(-dt * 10));
      st.look[3] = a[o + 6]!;
      if (kind === AgentKind.Guest) {
        const seated = clip === Anim.Sit || clip === Anim.Play;
        if (seated) {
          st.seatX = x;
          st.seatZ = z;
          st.seatHeading = a[o + 2]!;
        } else if (Math.hypot(x - st.seatX, z - st.seatZ) > 0.05) st.seatX = NaN;
        const want = seated || Number.isNaN(st.seatX) ? 0 : 1;
        st.off += Math.sign(want - st.off) * Math.min(Math.abs(want - st.off), dt / STEP_OFF_S);
        if (st.off > 0) {
          const k = STEP_OFF * st.off * st.off * (3 - 2 * st.off);
          x -= Math.sin(st.seatHeading) * k;
          z -= Math.cos(st.seatHeading) * k;
        }
      }
      sphere.center.set(x, 0.9, z);
      sphere.radius = 1.1;
      if (!frustum.intersectsSphere(sphere)) continue;
      const d = cam.distanceTo(sphere.center);
      const lod = d < this.lodBands[0] ? 0 : d < this.lodBands[1] ? 1 : 2;
      animBuf[0] = st.clip + 16 * st.prevClip;
      animBuf[1] = st.tA;
      animBuf[2] = st.tB;
      animBuf[3] = st.fade;
      this.drawn.push({ id, x, z });
      // LOD0 candidates wait for the full-detail budget below.
      if (lod === 0) {
        this.near.push({ d, x, z, st, anim: [animBuf[0], animBuf[1], animBuf[2], animBuf[3]] });
        continue;
      }
      const tier = lod === 2 ? 4 : 2 + (st.style & FEMALE_BIT ? 1 : 0);
      this.tiers[tier]!.push(x, z, st.heading, st.scale, animBuf, st.look, st.style);
    }
    // The nearest FULL_DETAIL_MAX get LOD0; the rest of the band draws LOD1.
    const full = nearestFirst(
      this.near.map((e) => e.d),
      FULL_DETAIL_MAX,
    );
    this.near.forEach((e, i) => {
      animBuf.set(e.anim);
      const tier = (full.has(i) ? 0 : 2) + (e.st.style & FEMALE_BIT ? 1 : 0);
      this.tiers[tier]!.push(e.x, e.z, e.st.heading, e.st.scale, animBuf, e.st.look, e.st.style);
    });
    this.near.length = 0;
    for (const t of this.tiers) t.end();
    for (const s of this.shadows) s.sync();
    // Forget agents that left; keeps the map from growing over a long day.
    if (this.frame % 120 === 0)
      for (const [k, s] of this.states) if (this.frame - s.frame > 60) this.states.delete(k);
  }

  /** Standing guests within `radius` m of (x, z) cheer for `secs`. */
  cheerNear(x: number, z: number, radius: number, secs: number): void {
    const now = performance.now() / 1000;
    this.cheers = this.cheers.filter((c) => c.until > now);
    this.cheers.push({ x, z, r2: radius * radius, until: now + secs });
  }

  private cheering(x: number, z: number, now: number): boolean {
    for (const c of this.cheers)
      if (c.until > now && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r2) return true;
    return false;
  }

  /** Agents drawn last frame, for labels and icons that follow them. */
  get drawnAgents(): readonly { id: number; x: number; z: number }[] {
    return this.drawn;
  }

  private spawn(key: number, kind: number, variant: number, x: number, z: number, heading: number): AgentState {
    const h = hash32(key);
    const look = lookFor(kind, variant, h);
    return {
      x,
      z,
      heading,
      clip: Anim.Idle,
      prevClip: Anim.Idle,
      tA: ((h >>> 4) % 100) / 37,
      tB: 0,
      fade: 1,
      frame: this.frame,
      look: new Float32Array([look.outfit, (h >>> 16) % SKIN.length, (h >>> 20) % HAIR.length, 0.6]),
      scale: look.scale,
      style: look.style,
      sim: -1,
      simClip: Anim.Idle,
      cheerClip: (h >>> 24) % 2 ? Anim.Cheer : CLIP_CLAP,
      seatX: NaN,
      seatZ: NaN,
      seatHeading: 0,
      off: 0,
    };
  }

  /** Nearest drawn agent hit by the ray (a 0.6 × 1.8 m column per agent). */
  pick(ray: THREE.Ray): number | null {
    let best: number | null = null;
    let bestD = Infinity;
    const box = new THREE.Box3();
    const hit = new THREE.Vector3();
    for (const d of this.drawn) {
      box.min.set(d.x - 0.3, 0, d.z - 0.3);
      box.max.set(d.x + 0.3, 1.8, d.z + 0.3);
      if (!ray.intersectBox(box, hit)) continue;
      const dist = hit.distanceToSquared(ray.origin);
      if (dist < bestD) {
        bestD = dist;
        best = d.id;
      }
    }
    return best;
  }

  /** Where an agent is drawn right now (for camera follow, inspectors). */
  positionOf(id: number): { x: number; z: number } | null {
    return this.drawn.find((d) => d.id === id) ?? null;
  }

  tierCounts(): number[] {
    return this.tiers.map((t) => t.count);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.ready = false;
    const seenGeo = new Set<THREE.BufferGeometry>();
    for (const s of this.shadows) {
      s.mesh.removeFromParent();
      s.mesh.dispose();
    }
    for (const t of this.tiers) {
      t.mesh.removeFromParent();
      if (!seenGeo.has(t.mesh.geometry)) {
        seenGeo.add(t.mesh.geometry);
        t.mesh.geometry.dispose();
      }
      t.mesh.dispose();
    }
    for (const m of this.ownedMaterials) m.dispose();
    for (const tex of this.vatTextures) tex.dispose();
    this.palette.dispose();
    this.tiers.length = 0;
    this.shadows.length = 0;
    this.ownedMaterials.length = 0;
    this.vatTextures.length = 0;
    this.near.length = 0;
    this.states.clear();
  }
}
