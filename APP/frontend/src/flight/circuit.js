import { courseLength, obstacles, onCourse } from './simulation';
import { groundAt } from './region';

export function buildCircuit(T) {
  const root=new T.Group(), batches=new Map();
  const mat=(color,roughness=.62,metalness=.15)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const steel=mat(0x495052,.44,.68), concrete=mat(0xa7a79c,.9,.04);
  const white=mat(0xe5e1cb), dark=mat(0x252b2a), orange=mat(0xcc592d), glazing=mat(0x536c73,.18,.67);
  const light=new T.MeshStandardMaterial({color:0xffeed1,emissive:0xffb675,emissiveIntensity:1.8});
  const box=new T.BoxGeometry(), cylinder=new T.CylinderGeometry(.5,.55,1,10);
  const dummy=new T.Object3D(),up=new T.Vector3(0,1,0);
  function pack(shape,material){
    const key=shape.uuid+material.uuid;
    if(!batches.has(key))batches.set(key,{shape,material,matrices:[]});
    dummy.updateMatrix();batches.get(key).matrices.push(dummy.matrix.clone());
  }
  function piece(material,point,w,h,d,shape=box){
    dummy.position.set(point.x,point.y,point.z);dummy.scale.set(w,h,d);
    dummy.rotation.set(0,-(point.yaw||0),0);pack(shape,material);
  }
  function span(a,b,material,wide,deep){
    const direction=new T.Vector3(b.x-a.x,b.y-a.y,b.z-a.z);
    dummy.position.set((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
    dummy.scale.set(wide,direction.length()+.07,deep);
    dummy.quaternion.setFromUnitVectors(up,direction.normalize());pack(cylinder,material);
  }
  function at(m,lane,y){
    const p=onCourse(m,lane);p.y+=y;return p;
  }
  const segments=192, step=courseLength/segments, vertices=[],uv=[],indices=[];
  for(let i=0;i<=segments;i++){
    for(const side of [-1,1]){
      const p=at(i*step,side*37,-3.2);
      vertices.push(p.x,p.y,p.z);uv.push(side===-1?0:9,i*step/8);
    }
    if(i===segments)break;
    const v=i*2;indices.push(v,v+2,v+1,v+1,v+2,v+3);
    for(const side of [-1,1]){
      const m=i*step,lane=side*36.4;
      span(at(m,lane,-1.8),at(m+step,lane,-1.8),steel,.35,.41);
      piece(concrete,at(m,lane,-2.47),.65,1.5,.7);
      piece(i%4===0?orange:white,at(m,lane-side*1.6,-3.12),.42,.12,step*.94);
      if(i%4===0)piece(light,at(m,lane,-1.44),.43,.19,1.15);
      if(i%6===0){
        const p=at(m,side*26,-4.8),base=groundAt(p.x,p.z)-1;
        piece(concrete,{...p,y:(p.y+base)/2},3.9,Math.max(1,p.y-base),5,cylinder);
        span(at(m,side*26,-10),at(m,side*35,-3.65),steel,1.2,1.2);
      }
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const asphalt=new T.TextureLoader().load('/cloudline/valley/apron.webp');
  asphalt.colorSpace=T.SRGBColorSpace;asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping;asphalt.anisotropy=4;
  const deck=new T.Mesh(g,new T.MeshStandardMaterial({map:asphalt,roughness:.91,side:T.DoubleSide}));
  deck.receiveShadow=true;root.add(deck);
  for(const {metres,lane} of obstacles){
    const p=at(metres,lane,0);
    piece(dark,{...p,y:p.y-2.7},14,1,7);
    piece(orange,{...p,y:p.y-.35},13,4.1,4.7);
    for(let k=-2;k<=2;k++)piece(white,at(metres-2.42,lane+k*2.45,-.2),.92,2.7,.13);
    piece(light,{...p,y:p.y+1.82},12,.19,1.3);
  }
  for(const edge of [-38,38])piece(steel,at(0,edge,6),1.45,18,2.7);
  piece(steel,at(0,0,15.1),79,2.5,2.5);
  for(let i=0;i<20;i++){
    for(let row=0;row<2;row++)piece((i+row)%2===0?white:dark,at(row*2.9,(i-9.5)*3.6,-3.06),3.6,.14,2.9);
  }
  for(let i=0;i<6;i++){
    const s=35+i*19;
    piece(concrete,at(s,57,-4.4),32,2.4,19.7);
    piece(glazing,at(s,65,.6),13,8.8,16.8);
    piece(white,at(s,62,5.5),22,1.1,18);
    for(const t of [-6,-2,2,6])piece(steel,at(s+t,58.35,.45),.32,8.4,.29);
    piece(light,at(s,57.9,4.45),.14,.16,12.4);
    for(const t of [-6,6])piece(steel,at(s+t,51.8,.4),.42,9.1,.42);
  }
  for(const {shape,material,matrices} of batches.values()){
    const mesh=new T.InstancedMesh(shape,material,matrices.length);
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.computeBoundingSphere();mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
  }
  return root;
}
