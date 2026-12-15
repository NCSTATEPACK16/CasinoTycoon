// Vertex Animation Texture (VAT) and far-LOD billboard shader patches for Crowd.

import * as THREE from 'three';

const VAT_COMMON = /* glsl */ `
  uniform highp usampler2D uVat;
  uniform vec3 uVatMin;
  uniform vec3 uVatSize;
  uniform vec4 uClips[16];
  attribute vec4 aXform;
  attribute vec4 aAnim;
  attribute vec4 aLook;
  attribute float aStyle;
  attribute float aPart;
  void vatRow(int row, out vec3 p, out vec3 n) {
    uvec4 t = texelFetch(uVat, ivec2(gl_VertexID, row), 0);
    p = uVatMin + vec3(t.xyz) * (uVatSize / 65535.0);
    vec2 e = vec2(float(t.w >> 8u), float(t.w & 255u)) / 255.0 * 2.0 - 1.0;
    n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
    if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
    n = normalize(n);
  }
  void vatClip(int clip, float time, out vec3 p, out vec3 n) {
    vec4 c = uClips[clip];
    float f = mod(time * c.z, c.y);
    float f0 = floor(f);
    float t = f - f0;
    int r0 = int(c.x + f0);
    int r1 = int(c.x + mod(f0 + 1.0, c.y));
    vec3 p0; vec3 n0; vatRow(r0, p0, n0);
    vec3 p1; vec3 n1; vatRow(r1, p1, n1);
    p = mix(p0, p1, t);
    n = mix(n0, n1, t);
  }
  void crowdVertex(out vec3 p, out vec3 n) {
    int clipA = int(mod(aAnim.x, 16.0));
    int clipB = int(aAnim.x / 16.0);
    vec3 pa; vec3 na; vatClip(clipA, aAnim.y, pa, na);
    if (aAnim.w < 0.999) {
      vec3 pb; vec3 nb; vatClip(clipB, aAnim.z, pb, nb);
      pa = mix(pb, pa, aAnim.w);
      na = mix(nb, na, aAnim.w);
    }
    // Parts this agent doesn't wear collapse to one point under the floor:
    // their triangles are degenerate and never rasterise.
    int part = int(aPart + 0.5);
    if (part > 0 && ((int(aStyle) >> (part - 1)) & 1) == 0) pa = vec3(0.0, -5.0, 0.0);
    float s = aXform.w;
    float ch = cos(aXform.z);
    float sh = sin(aXform.z);
    // Heading 0 = +z, counter-clockwise from above (contracts.ts).
    mat2 rot = mat2(ch, -sh, sh, ch);
    p = pa * s;
    p.xz = rot * p.xz;
    p.xz += aXform.xy;
    n = na;
    n.xz = rot * n.xz;
  }
`;

export function patchStandard(
  m: THREE.MeshStandardMaterial,
  u: Record<string, THREE.IUniform>,
): void {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${VAT_COMMON}
        uniform sampler2D uPalette;
        attribute float aRegion;
        varying vec3 vCrowdCol;
        vec3 gCrowdPos;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 objectNormal;
        crowdVertex(gCrowdPos, objectNormal);
        {
          int region = int(aRegion + 0.5);
          int outfit = int(aLook.x);
          vec4 col = texelFetch(uPalette, ivec2(region, outfit), 0);
          vec3 skin = texelFetch(uPalette, ivec2(0, 32 + int(aLook.y)), 0).rgb;
          vec3 hair = texelFetch(uPalette, ivec2(0, 40 + int(aLook.z)), 0).rgb;
          if (region == 0 || (region == 6 && col.a < 0.5)) col.rgb = skin;
          if (region == 1) col.rgb = hair;
          // Unhappy guests visibly wilt: their clothes go grey.
          float sad = clamp((0.3 - aLook.w) / 0.3, 0.0, 1.0) * step(1.5, float(region)) * float(region != 7 && region != 9);
          float l = dot(col.rgb, vec3(0.3, 0.59, 0.11));
          vCrowdCol = mix(col.rgb, vec3(l * 0.8), sad * 0.6);
        }`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = gCrowdPos;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCrowdCol;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb *= vCrowdCol;',
      );
  };
  m.customProgramCacheKey = () => 'crowd-vat';
}

export function patchDepth(m: THREE.Material, u: Record<string, THREE.IUniform>): void {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VAT_COMMON}`)
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed; vec3 nIgnored; crowdVertex(transformed, nIgnored);',
      );
  };
  m.customProgramCacheKey = () => 'crowd-vat-depth';
}

export function billboardMaterial(palette: THREE.DataTexture): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ alphaTest: 0.5 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uPalette = { value: palette };
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aXform;
        attribute vec4 aLook;
        varying vec2 vBB;
        varying vec3 vTop; varying vec3 vBottom; varying vec3 vSkin;
        uniform sampler2D uPalette;`,
      )
      .replace(
        '#include <begin_vertex>',
        `vBB = position.xy;
        int outfit = int(aLook.x);
        vTop = texelFetch(uPalette, ivec2(2, outfit), 0).rgb;
        vBottom = texelFetch(uPalette, ivec2(3, outfit), 0).rgb;
        vSkin = texelFetch(uPalette, ivec2(0, 32 + int(aLook.y)), 0).rgb;
        // Cylindrical billboard: face the camera around the vertical axis.
        vec3 base = vec3(aXform.x, 0.0, aXform.y);
        vec3 toCam = cameraPosition - base;
        vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x));
        float s = abs(aXform.w);
        vec3 transformed = base + right * position.x * s + vec3(0.0, position.y * s, 0.0);`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vBB; varying vec3 vTop; varying vec3 vBottom; varying vec3 vSkin;`,
      )
      .replace(
        '#include <color_fragment>',
        `{
          // A person-shaped silhouette from bands: head, shoulders, legs.
          float y = vBB.y;
          float hw = y > 1.5 ? 0.11 * sqrt(max(0.0, 1.0 - pow((y - 1.64) / 0.13, 2.0)))
                   : y > 0.9 ? mix(0.15, 0.2, smoothstep(0.95, 1.4, y))
                   : 0.14;
          if (abs(vBB.x) > hw) discard;
          vec3 c = y > 1.5 ? vSkin : y > 0.92 ? vTop : vBottom;
          // Fake top-light shading so they don't read as flat cut-outs.
          diffuseColor.rgb = c * (0.55 + 0.45 * smoothstep(0.0, 1.8, y)) * (1.0 - abs(vBB.x) * 1.6);
        }`,
      );
  };
  m.customProgramCacheKey = () => 'crowd-billboard';
  return m;
}
