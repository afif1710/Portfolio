// Both representations coexist across a short distance interval. Use opposite
// halves of the same screen-space mask so the depth buffer stays opaque.
export function blendLevels(material) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-foliage';
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.vertexShader =
      'attribute vec4 levelRange; varying float levelBlend;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        float viewRange=length(instanceMatrix[3].xz-cameraPosition.xz);
        float incoming=smoothstep(levelRange.x,levelRange.y,viewRange);
        float outgoing=smoothstep(levelRange.z,levelRange.w,viewRange);
        levelBlend=incoming<1.?incoming-1.:outgoing;
        #include <project_vertex>
      `,
      );
    shader.fragmentShader =
      'varying float levelBlend;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `
      #include <alphatest_fragment>
      if(levelBlend!=0.){
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(levelBlend>0. ? grain<levelBlend : grain>=1.+levelBlend)discard;
      }
    `,
      );
  };
  return material;
}

export function makeRanges(T, mesh, count) {
  const attr = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  attr.setUsage(T.DynamicDrawUsage);
  mesh.geometry.setAttribute('levelRange', attr);
  return attr;
}

export function upload(attr, count) {
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, count * attr.itemSize);
  attr.needsUpdate = true;
}

// A margin wider than the refresh step keeps the edge outside the frustum,
// including while turning or changing from portrait to landscape.
export function viewSlope(camera) {
  if (!camera) return 0;
  const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
  return Math.cos(Math.min(Math.PI, half + 0.29 + Math.abs(camera.rotation.x) * 0.92));
}
