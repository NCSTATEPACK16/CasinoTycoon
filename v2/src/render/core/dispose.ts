// Reusable Three.js GPU resource disposal helpers.
//
// Shared textures (such as DecalAtlas.texture) can be passed in `excludeTextures`
// so per-layer teardowns never prematurely dispose a texture owned by AssetLibrary.

import * as THREE from 'three';

const MATERIAL_TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'specularColorMap',
  'specularIntensityMap',
] as const;

export interface DisposeOptions {
  /** Shared textures owned elsewhere that should not be disposed here. */
  excludeTextures?: ReadonlySet<THREE.Texture>;
  /** Skip geometry disposal (e.g. when geometries are shared views into AssetLibrary). */
  skipGeometry?: boolean;
}

/** Dispose one or more materials and any textures they directly own. */
export function disposeMaterial(
  mat: THREE.Material | readonly THREE.Material[] | null | undefined,
  excludeTextures?: ReadonlySet<THREE.Texture>,
): void {
  if (!mat) return;
  const list = Array.isArray(mat) ? mat : [mat];
  const seenTextures = new Set<THREE.Texture>();
  for (const m of list) {
    const rec = m as unknown as Record<string, unknown>;
    for (const key of MATERIAL_TEXTURE_KEYS) {
      const tex = rec[key];
      if (tex instanceof THREE.Texture && !excludeTextures?.has(tex) && !seenTextures.has(tex)) {
        seenTextures.add(tex);
        tex.dispose();
      }
    }
    if (m instanceof THREE.ShaderMaterial) {
      for (const uniform of Object.values(m.uniforms)) {
        const val = uniform?.value;
        if (val instanceof THREE.Texture && !excludeTextures?.has(val) && !seenTextures.has(val)) {
          seenTextures.add(val);
          val.dispose();
        }
      }
    }
    m.dispose();
  }
}

/** Recursively dispose geometries, materials, and instanced buffers under an Object3D. */
export function disposeObject3D(root: THREE.Object3D, opts: DisposeOptions = {}): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      obj.dispose();
    }
    const renderable = obj as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (!opts.skipGeometry && renderable.geometry && !seenGeo.has(renderable.geometry)) {
      seenGeo.add(renderable.geometry);
      renderable.geometry.dispose();
    }
    if (renderable.material) {
      const mats = Array.isArray(renderable.material) ? renderable.material : [renderable.material];
      for (const m of mats) {
        if (seenMat.has(m)) continue;
        seenMat.add(m);
        disposeMaterial(m, opts.excludeTextures);
      }
    }
  });
}
