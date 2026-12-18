import * as T from 'three';

// The sun is fixed at (-50, 65, -35) relative to its target. Intersect a
// ray parallel to its light with y=0, for both casters and receivers. This
// keeps each patch of shade registered on slopes and raised path surfaces.
const projection = `
  vec2 canopyUV(vec3 p) {
    return .5 + (p.xz + p.y * vec2(50.,35.) / 65.) / vec2(768.,576.);
  }
`;

function receiveCanopy(material, texture) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-canopy';
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.canopyLight = { value: texture };
    shader.vertexShader =
      projection +
      'varying vec2 shadeUV;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
      vec4 canopyPoint = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        canopyPoint = instanceMatrix * canopyPoint;
      #endif
      shadeUV = canopyUV((modelMatrix * canopyPoint).xyz);
      #include <worldpos_vertex>
      `,
      );
    shader.fragmentShader =
      'varying vec2 shadeUV; uniform sampler2D canopyLight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float sunlight = texture2D(canopyLight, shadeUV).r;
      outgoingLight *= mix(vec3(.47,.54,.64),vec3(1.),sunlight);
      // Keep detail in the shadows under layered foliage.
      outgoingLight += vec3(.012,.015,.017)*(1.-sunlight)*sqrt(max(diffuseColor.rgb,vec3(0.)));
      #include <opaque_fragment>
      `,
      );
  };
}

// One single-channel render at load, independent of view culling, wind,
// and distance detail. Mips filter the leaf cutouts as the road recedes.
export function bakeCanopy(gl, scene, layers, placements, leaves, compact) {
  const width = Math.min(compact ? 4096 : 6144, gl.capabilities.maxTextureSize);
  const mask = new T.WebGLRenderTarget(width, width * 0.75, {
    format: T.RedFormat,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const pass = new T.Scene();
  const ink = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { leaves: { value: leaves } },
    vertexShader:
      projection +
      `
      varying vec2 branch;
      void main() {
        branch = uv;
        vec3 p = (instanceMatrix * vec4(position,1.)).xyz;
        gl_Position = vec4(2. * canopyUV(p) - 1.,0.,1.);
      }`,
    fragmentShader: `
      varying vec2 branch;
      uniform sampler2D leaves;
      void main() {
        #ifdef LEAVES
          if (texture2D(leaves, branch).a < .36) discard;
        #endif
        gl_FragColor = vec4(0.,0.,0.,1.);
      }`,
  });
  const leafInk = new T.ShaderMaterial({
    vertexShader: ink.vertexShader,
    fragmentShader: ink.fragmentShader,
    uniforms: ink.uniforms,
    side: T.DoubleSide,
    defines: { LEAVES: 1 },
  });
  for (const [kind, models] of layers) {
    const group = placements.filter((p) => p.kind === kind);
    const [wood, crown] = models[0];
    for (const source of [wood, crown]) {
      const batch = new T.InstancedMesh(source.geometry, source === wood ? ink : leafInk, group.length);
      group.forEach((p, i) => batch.setMatrixAt(i, p.transform));
      batch.frustumCulled = false;
      pass.add(batch);
    }
  }
  const previous = gl.getRenderTarget();
  const clear = gl.getClearColor(new T.Color());
  const alpha = gl.getClearAlpha();
  try {
    gl.setRenderTarget(mask);
    gl.setClearColor(0xffffff, 1);
    gl.render(pass, new T.Camera());
  } finally {
    gl.setRenderTarget(previous);
    gl.setClearColor(clear, alpha);
    pass.children.forEach((batch) => batch.dispose());
    ink.dispose();
    leafInk.dispose();
  }
  const receivers = new Set();
  scene.traverse(({ material, receiveShadow }) => {
    if (
      receiveShadow &&
      (material?.isMeshStandardMaterial || material?.isMeshLambertMaterial || material?.userData?.shadeBeds)
    ) {
      receivers.add(material);
    }
  });
  receivers.forEach((material) => receiveCanopy(material, mask.texture));
  return mask;
}
