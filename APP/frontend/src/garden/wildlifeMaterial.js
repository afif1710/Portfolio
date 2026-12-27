import * as T from 'three';
import { wingPatterns } from './wingPatterns';

// Per-instance pose holds wing extension, stroke, head turn (or flash intensity), and visibility.
// Reuse the garden's canopy shading, lamplight, fog, and colour management.
export function wildlifeMaterial() {
  const material = new T.MeshLambertMaterial({ map: wingPatterns(), vertexColors: true, side: T.DoubleSide });
  material.customProgramCacheKey = () => 'garden-wildlife';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `
      attribute vec3 extended,extendedNormal;
      attribute float part;
      attribute vec4 pose;
      varying vec2 markings;
      varying float ventralSide;
      mat2 turnJoint(float a){
        float c=cos(a),s=sin(a);
        return mat2(c,s,-s,c);
      }
    ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
      #include <beginnormal_vertex>
      markings=vec2(float(part==5.)*pose.z,step(2.5,part)-step(4.5,part));
      ventralSide=sign(position.x);
      vec3 point=mix(position,extended,pose.x);
      objectNormal=normalize(mix(normal,extendedNormal,pose.x));
      if(part>=6.){
        // Small mammals use the same pose buffer. A head turn carries
        // the eyes and ears with it and the hind legs fold on landing.
        if(part==6. || part==7.){
          mat2 look=turnJoint(pose.z);
          point.xz=look*(point.xz+vec2(0.,100.))-vec2(0.,100.);
          objectNormal.xz=look*objectNormal.xz;
          if(part==7.){
            mat2 flick=turnJoint(pose.y*.47+pose.z*sign(point.x)*.35);
            point.yz=vec2(168.,-98.)+flick*(point.yz-vec2(168.,-98.));
            objectNormal.yz=flick*objectNormal.yz;
          }
        }else if(part==8.){
          mat2 flick=turnJoint(pose.z*.94);
          point.xy=flick*(point.xy-vec2(0.,87.))+vec2(0.,87.);
          objectNormal.xy=flick*objectNormal.xy;
        }else{
          vec2 joint=vec2(68.,part==9.?74.:-64.);
          mat2 stepLeg=turnJoint(pose.y*(part==9.?-.79:.68));
          point.yz=joint+stepLeg*(point.yz-joint);
          objectNormal.yz=stepLeg*objectNormal.yz;
        }
      }else if(part==1.){
        mat2 glance=turnJoint(pose.z);
        point.xz=glance*(point.xz+vec2(0.,35.))-vec2(0.,35.);
        objectNormal.xz=glance*objectNormal.xz;
      }else if(part>=2. && part<=4.){
        float side=sign(point.x);
        bool bird=part==2.;
        float wrist=smoothstep(68.,134.,abs(point.x));
        float angle=bird ? pose.y*pose.x*(1.-.24*wrist)-.09*wrist*pose.x
                         : pose.y*(part==4.?.87:1.)-.065*wrist;
        mat2 flap=turnJoint(side*angle);
        vec2 pivot=bird?vec2(side*20.,10.):vec2(side*1.25,0.);
        point.xy=pivot+flap*(point.xy-pivot);
        objectNormal.xy=flap*objectNormal.xy;
      }`,
        )
        .replace('#include <begin_vertex>', 'vec3 transformed=point*sqrt(pose.w);');
    shader.fragmentShader =
      'varying vec2 markings; varying float ventralSide;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        // Paler undersides, with a thin membrane that transmits skylight.
        if(markings.y>.5){
          float facing=abs(dot(normalize(vNormal),normalize(vViewPosition)));
          diffuseColor.rgb*=.9+.26*pow(1.-facing,2.);
          if(gl_FrontFacing==(ventralSide>0.))diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.17,.10),.16);
        }
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        outgoingLight+=diffuseColor.rgb*(.12+.31*markings.y);
        #include <opaque_fragment>
      `,
        )
        .replace(
          '#include <tonemapping_fragment>',
          `
        gl_FragColor.rgb+=vec3(.47,2.8,.07)*markings.x;
        #include <tonemapping_fragment>
      `,
        );
  };
  return material;
}

export function animalBatch(scene, geometry, material, capacity, reflect = false) {
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  const poses = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  geometry.setAttribute('pose', poses);
  poses.setUsage(T.DynamicDrawUsage);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  if (reflect) mesh.layers.enable(1);
  scene.add(mesh);
  return {
    mesh,
    add(matrix, extension, angle, turn, visibility) {
      if (visibility <= 0 || mesh.count === capacity) return;
      poses.setXYZW(mesh.count, extension, angle, turn, visibility);
      mesh.setMatrixAt(mesh.count++, matrix);
    },
    flush() {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) return;
      poses.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      geometry.dispose();
    },
  };
}
