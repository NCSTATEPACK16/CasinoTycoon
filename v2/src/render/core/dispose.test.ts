import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { disposeMaterial, disposeObject3D } from './dispose';

describe('render/core/dispose', () => {
  it('disposes mesh geometry, material, and owned textures recursively', () => {
    const root = new THREE.Group();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const mat = new THREE.MeshStandardMaterial({ map: tex });
    const mesh = new THREE.Mesh(geo, mat);
    root.add(mesh);

    const geoSpy = vi.spyOn(geo, 'dispose');
    const matSpy = vi.spyOn(mat, 'dispose');
    const texSpy = vi.spyOn(tex, 'dispose');

    disposeObject3D(root);

    expect(geoSpy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
    expect(texSpy).toHaveBeenCalledTimes(1);
  });

  it('respects excludeTextures and skipGeometry options', () => {
    const sharedTex = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const ownedTex = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uShared: { value: sharedTex },
        uOwned: { value: ownedTex },
      },
    });
    const mesh = new THREE.Mesh(geo, mat);

    const geoSpy = vi.spyOn(geo, 'dispose');
    const sharedSpy = vi.spyOn(sharedTex, 'dispose');
    const ownedSpy = vi.spyOn(ownedTex, 'dispose');
    const matSpy = vi.spyOn(mat, 'dispose');

    disposeObject3D(mesh, {
      excludeTextures: new Set([sharedTex]),
      skipGeometry: true,
    });

    expect(geoSpy).not.toHaveBeenCalled();
    expect(sharedSpy).not.toHaveBeenCalled();
    expect(ownedSpy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
  });

  it('deduplicates shared geometries and materials across sibling meshes', () => {
    const root = new THREE.Group();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial();
    root.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, mat));

    const geoSpy = vi.spyOn(geo, 'dispose');
    const matSpy = vi.spyOn(mat, 'dispose');

    disposeObject3D(root);

    expect(geoSpy).toHaveBeenCalledTimes(1);
    expect(matSpy).toHaveBeenCalledTimes(1);
  });

  it('handles null/undefined materials safely', () => {
    expect(() => disposeMaterial(null)).not.toThrow();
    expect(() => disposeMaterial(undefined)).not.toThrow();
  });
});
