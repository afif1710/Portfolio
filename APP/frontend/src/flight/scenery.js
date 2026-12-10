const palette = {
  steel: '#465355', galvanised: '#aeb6b3', concrete: '#a79d8d', dark: '#262e2e',
  rubber: '#252829', glass: '#58787b', snow: '#eeeae0', orange: '#ba4f30',
  timber: '#866951', brass: '#9c7950', light: '#ffdabe', yellow: '#dba242',
};
const TAU = 2 * Math.PI;
const UP = [0, 1, 0];

// A site-local X axis follows the contour and its Z axis runs uphill. Baking
// repeated pieces into material batches keeps each landmark inexpensive in flight.
function makeBatch(T, shapes, materials, parent) {
  const streams = new Map();
  const transform = new T.Object3D(), vertex = new T.Vector3(), normal = new T.Vector3();
  const normals = new T.Matrix3(), rgb = new T.Color(), direction = new T.Vector3(), up = new T.Vector3(...UP);
  function stream(key) {
    if (!streams.has(key)) streams.set(key, { pos: [], normal: [], uv: [], tint: [] });
    return streams.get(key);
  }
  function mesh(key, color, geometry, x, y, z, w, h, d, rotation = 0) {
    if (Math.min(w, h, d) <= 0) return;
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    if (typeof rotation === 'number') transform.rotation.set(0, rotation, 0);
    else transform.quaternion.copy(rotation);
    transform.updateMatrix();
    normals.getNormalMatrix(transform.matrix);
    const source = shapes[geometry].attributes;
    const data = stream(key);
    rgb.set(color);
    for (let i = 0; i < source.position.count; i++) {
      vertex.fromBufferAttribute(source.position, i).applyMatrix4(transform.matrix);
      normal.fromBufferAttribute(source.normal, i).applyMatrix3(normals).normalize();
      data.pos.push(vertex.x, vertex.y, vertex.z);
      data.normal.push(normal.x, normal.y, normal.z);
      data.tint.push(rgb.r, rgb.g, rgb.b);
      const u = Math.abs(normal.x) > .68 ? vertex.z : vertex.x;
      const v = Math.abs(normal.y) > .64 ? vertex.z : vertex.y;
      data.uv.push(u / 11, v / 11);
    }
  }
  function box(color,x,y,z,w,h,d,yaw=0,key='paint') { mesh(key,color,'box',x,y,z,w,h,d,yaw); }
  function cylinder(color,x,y,z,r,h,key='metal') { mesh(key,color,'cylinder',x,y,z,r,h,r); }
  function rod(color,a,b,r,key='metal',square=false) {
    direction.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length = direction.length();
    if (length < .01) return;
    const q = new T.Quaternion().setFromUnitVectors(up, direction.normalize());
    mesh(key,color,square?'box':'cylinder',(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,
      square?r*2:r,length,square?r*2:r,q);
  }
  function slab(color,a,b,c,d,key='stone') {
    const data = stream(key);
    const ab = new T.Vector3(), ac = new T.Vector3();
    rgb.set(color);
    for (const [v1,v2,v3] of [[a,b,d],[b,c,d]]) {
      ab.set(v2[0]-v1[0],v2[1]-v1[1],v2[2]-v1[2]);
      ac.set(v3[0]-v1[0],v3[1]-v1[1],v3[2]-v1[2]);
      normal.copy(ab).cross(ac).normalize();
      for (const p of [v1,v2,v3]) {
        data.pos.push(...p); data.normal.push(normal.x,normal.y,normal.z); data.tint.push(rgb.r,rgb.g,rgb.b);
        data.uv.push((Math.abs(normal.x)>.68?p[2]:p[0])/11,(Math.abs(normal.y)>.64?p[2]:p[1])/11);
      }
    }
  }
  function finish() {
    for (const [key, data] of streams) {
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(data.pos,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(data.normal,3));
      g.setAttribute('color',new T.Float32BufferAttribute(data.tint,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));
      g.computeBoundingSphere();
      const m = new T.Mesh(g,materials[key]);
      m.castShadow=key!=='lamp'; m.receiveShadow=true; parent.add(m);
    }
    streams.clear();
  }
  return { mesh,box,cylinder,rod,slab,finish };
}

function makePlatform(b, ground, x, z, w, d, clearance=1, color=palette.concrete) {
  const h = Math.max(...[-.5,0,.5].flatMap(i=>[-.5,0,.5].map(j=>ground(x+w*i,z+d*j))))+clearance;
  b.box(color,x,h-.4,z,w,.8,d,0,'paved');
  const corners=[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]];
  corners.forEach(([ax,az],i)=>{
    const [bx,bz]=corners[(i+1)%4];
    const n=Math.ceil(Math.hypot(bx-ax,bz-az)/8);
    for(let j=0;j<n;j++) {
      const x0=ax+(bx-ax)*j/n,z0=az+(bz-az)*j/n,x1=ax+(bx-ax)*(j+1)/n,z1=az+(bz-az)*(j+1)/n;
      b.slab(color,[x0,h-.56,z0],[x1,h-.56,z1],[x1,ground(x1,z1)-1.8,z1],[x0,ground(x0,z0)-1.8,z0],color===palette.concrete?'paved':'stone');
    }
  });
  return h;
}

function railing(b,a,c) {
  const length=Math.hypot(c[0]-a[0],c[2]-a[2]);
  const n=Math.max(1,Math.ceil(length/3.2));
  for(let i=0;i<=n;i++) {
    const x=a[0]+(c[0]-a[0])*i/n,y=a[1]+(c[1]-a[1])*i/n,z=a[2]+(c[2]-a[2])*i/n;
    b.box(palette.steel,x,y+.66,z,.09,1.32,.09,0,'metal');
  }
  for(const h of [.43,1.28]) b.rod(palette.galvanised,[a[0],a[1]+h,a[2]],[c[0],c[1]+h,c[2]],.055);
}

function buildPass(T, s, b, fine, ground) {
  const {steel,concrete,timber,snow,orange,galvanised,dark}=palette;
  const road=new T.CatmullRomCurve3([[-205,40],[-120,32],[-61,15],[5,12],[65,22],[104,18],[122,4],[119,-13],[91,-21],[11,-26],[-65,-32],[-132,-49],[-171,-66]].map(([x,z])=>new T.Vector3(x,0,z)));
  const edge=(p,t,n,y,half)=>[p.x+(t.z/n)*half,y,p.z-(t.x/n)*half];
  let last;
  for(let i=0;i<=138;i++) {
    const p=road.getPointAt(i/138),t=road.getTangentAt(i/138),n=Math.hypot(t.x,t.z);
    const hi=edge(p,t,n,0,3.9),lo=edge(p,t,n,0,-3.9);
    const y=Math.max(ground(hi[0],hi[2]),ground(lo[0],lo[2]),ground(p.x,p.z))+.55;
    const cur={hi:[hi[0],y,hi[2]],lo:[lo[0],y,lo[2]],y,p};
    if(last) {
      b.slab('#55585a',last.lo,last.hi,cur.hi,cur.lo,'paved');
      for(const side of ['hi','lo']) {
        const a=last[side],c=cur[side];
        b.slab('#8b8274',a,c,[c[0],ground(c[0],c[2])-1,c[2]],[a[0],ground(a[0],a[2])-1,a[2]]);
        if(i%2===0 && side==='lo') {
          fine.rod(galvanised,[a[0],a[1],a[2]],[a[0],a[1]+.86,a[2]],.09,'metal',true);
        }
        if(side==='lo') b.rod(galvanised,[a[0],a[1]+.7,a[2]],[c[0],c[1]+.7,c[2]],.12,'metal',true);
      }
      if(i%3===0) fine.rod(snow,[last.p.x,last.y+.06,last.p.z],[p.x,y+.06,p.z],.095,'paint',true);
    }
    last=cur;
  }
  // The lookout sits on two steel trestles; the down-slope facade is open.
  const h=makePlatform(b,ground,-12,5,35,6);
  const deck=h+.05;
  b.box(concrete,-12,deck-.36,-4,34,.78,15,0,'paved');
  for(const x of [-26,1]) {
    const foot=ground(x,-9);
    b.cylinder(concrete,x,foot+.1,-9,1.45,1.8,'stone');
    b.rod(steel,[x,foot-.2,-9],[x,deck-.6,-9],.55);
    b.rod(steel,[x,foot+.5,-9],[x,deck-.7,-2],.34);
    b.rod(steel,[x,deck-.7,-9],[x,ground(x,2),2],.34);
  }
  railing(fine,[-29,deck,-11.3],[5,deck,-11.3]);
  railing(fine,[-29,deck,-11.3],[-29,deck,1.6]);
  railing(fine,[5,deck,-11.3],[5,deck,1.6]);
  for(const x of [-23,-11,1]) {
    fine.box(timber,x,deck+.51,-5.6,4.8,.26,.66);
    for(const dx of [-1.65,1.65]) fine.box(steel,x+dx,deck+.21,-5.6,.18,.42,.52);
  }
  for(const x of [-26,-17,-8]) {
    b.box(timber,x,deck+2.6,1.1,.35,5.2,.48);
    b.box(timber,x,deck+2.35,-3.2,.35,4.7,.48);
    b.rod(steel,[x,deck+4.65,-3.9],[x,deck+5.35,2.7],.15,'metal',true);
  }
  b.slab('#756e65',[-27,deck+4.72,-4.5],[-6,deck+4.72,-4.5],[-6,deck+5.47,3.2],[-27,deck+5.47,3.2],'metal');
  for(let i=0;i<15;i++) fine.rod(timber,[-26+i*1.35,deck+4.67,-4.5],[-26+i*1.35,deck+5.4,3.2],.065,'paint',true);
  // A flight of stone steps connects the deck and the upper switchback.
  const stepsTop=Math.max(ground(1,13.5),ground(1,17.5))+.55;
  const steps=Math.max(2,Math.ceil(Math.abs(stepsTop-deck)/.25));
  for(let i=0;i<steps;i++){
    const u=(i+.5)/steps,z=1.8+7.4*u,sy=deck+(stepsTop-deck)*u;
    fine.box(concrete,1.05,sy-.22,z,2.5,.48,7.4/steps+.035,0,'paved');
  }
  railing(fine,[2.4,deck,1.8],[2.4,stepsTop,9.2]);
  // Rock sheds at each end let the road disappear under a stone canopy.
  for(const u of [.014,.985]){
    const center=road.getPointAt(u),t=road.getTangentAt(u),n=Math.hypot(t.x,t.z),yaw=Math.atan2(t.x,t.z);
    const side=Math.sign(t.x*n)||1;
    const sample=(du,dv)=>[center.x+(t.z*du+t.x*dv)/n,center.z+(-t.x*du+t.z*dv)/n];
    const base=Math.max(...[-3.9,3.9].map(offset=>ground(...sample(offset,0))))+.6;
    for(const dv of [-6,0,6]){
      for(const du of [-4.55,4.55]){
        const [x,z]=sample(du,dv);
        const bottom=ground(x,z)-1.5;
        b.box(concrete,x,(bottom+base+5.4)/2,z,.85,Math.max(.9,base+5.4-bottom),.88,yaw,'paved');
      }
    }
    b.box('#b0aca3',center.x,base+5.7,center.z,10.5,.82,14.3,yaw,'paved');
    const [wallX,wallZ]=sample(-4.55*side,0);
    b.box('#979a8d',wallX,base+2.4,wallZ,.67,6.42,13.7,yaw,'stone');
  }
  // A freestanding rock fin with a narrow painted survey mark identifies the col.
  const mx=17,mz=-2,mh=ground(mx,mz);
  b.box(concrete,mx,mh+7,mz,2.8,16,3,0,'stone');
  b.box(orange,mx,mh+12.4,mz-.04,2.9,2.1,3.08);
  fine.cylinder(dark,-4,deck+.7,-9.5,.14,1.4);
  fine.rod(galvanised,[-4,deck+1.23,-9.45],[-4,deck+1.58,-10.25],.16);
}

function buildGondola(T, ctx, b, fine, ground) {
  const {dark,steel,snow,orange,galvanised,glass}=palette;
  // Mast and terminal elevations account for terrain between supports as well
  // as the rope sag. A minimum cabin-to-ground gap holds over convex terrain.
  const stations=[0,95,192,287,386,492,596];
  const dx=.40,dz=Math.sqrt(1-dx*dx),acrossX=dz,acrossZ=-dx;
  const point=(t,offset=0)=>[t*dx+acrossX*offset,t*dz+acrossZ*offset];
  const nodes=stations.map((t,i)=>{const [x,z]=point(t);return {t,x,z,y:ground(x,z)+(i===0||i===stations.length-1?15:23)};});
  for(let i=0;i<nodes.length-1;i++) {
    const a=nodes[i],c=nodes[i+1];let extra=0;
    for(let j=1;j<20;j++){
      const v=j/20,[x,z]=point(a.t+(c.t-a.t)*v);
      const line=a.y+(c.y-a.y)*v-4.7*Math.sin(v*Math.PI);
      extra=Math.max(extra,ground(x,z)+9.8-line);
    }
    a.y+=extra;c.y+=extra;
  }
  function cable(t, lane) {
    let i=1;
    while(i<nodes.length-1 && t>nodes[i].t)i++;
    const a=nodes[i-1],c=nodes[i],u=Math.min(1,Math.max(0,(t-a.t)/(c.t-a.t)));
    const [x,z]=point(t,lane);
    return [x,a.y+(c.y-a.y)*u-4.7*Math.sin(u*Math.PI),z];
  }
  for(const lane of [-3.1,3.1]) {
    for(let i=1;i<nodes.length;i++){
      const a=nodes[i-1],c=nodes[i];
      for(let j=0;j<12;j++) b.rod(dark,cable(a.t+(c.t-a.t)*j/12,lane),cable(a.t+(c.t-a.t)*(j+1)/12,lane),.115);
    }
  }
  const yaw=Math.atan2(dx,dz);
  nodes.forEach(({x,y,z,t},i)=>{
    const base=ground(x,z),h=y-base;
    if(i===0||i===nodes.length-1) {
      // A glazed machine bay, loading deck and the long machinery hood.
      const floor=makePlatform(b,ground,x,z,16,14,.9);
      b.box(dark,x,y+.25,z,12.3,3.5,13.4,yaw,'metal');
      b.box(snow,x,y+2.2,z,13.2,.53,14.6,yaw);
      b.box(orange,x,y-.96,z,12.54,.45,13.72,yaw,'metal');
      b.box('#9aa5a5',x,y-5.32,z,13.7,.82,15.3,yaw,'paved');
      for(const offset of [-5.35,5.35]){
        for(const ds of [-5.8,5.8]) {
          const [xx,zz]=point(t+ds,offset);
          b.rod(steel,[xx,Math.min(floor,ground(xx,zz))-.4,zz],[xx,y-.8,zz],.37,'metal',true);
        }
      }
      const [xx,zz]=point(t+2.7,4.5);
      b.box(glass,xx,y-3.52,zz,2.2,2.95,6.8,yaw,'glass');
      for(const side of [-1,1]){
        const [wx,wz]=point(t,side*6.22);
        b.box('#758888',wx,y+.33,wz,.15,1.35,10.8,yaw,'glass');
        for(const step of [-4.5,-2.25,0,2.25,4.5]){
          const [fx,fz]=point(t+step,side*6.31);
          fine.box('#9ba29e',fx,y+.32,fz,.16,1.56,.12,yaw,'metal');
        }
        const a=point(t-6.7,side*6.5),c=point(t+6.7,side*6.5);
        railing(fine,[a[0],y-4.9,a[1]],[c[0],y-4.9,c[1]]);
      }
      const deck=y-4.91, stairs=Math.max(2,Math.ceil((deck-floor)/.26));
      for(let j=0;j<stairs;j++){
        const [sx,sz]=point(t-6.9-(stairs-j)*.30,-3);
        fine.box('#b8b6a9',sx,floor+(j+.5)*(deck-floor)/stairs,sz,2.1,.13,.37,yaw,'metal');
      }
      for(const side of [-4.05,-1.95]){
        const l=point(t-6.9-stairs*.30,side),u=point(t-6.9,side);
        fine.rod(steel,[l[0],floor-.15,l[1]],[u[0],deck-.15,u[1]],.12,'metal',true);
        railing(fine,[l[0],floor,l[1]],[u[0],deck,u[1]]);
        b.rod(steel,[l[0],ground(l[0],l[1])-.3,l[1]],[l[0],floor,l[1]],.19,'metal',true);
      }
      for(let j=-3;j<=3;j++) {
        const [px,pz]=point(t+j*1.57,-5.18);
        fine.box(galvanised,px,y-3.1,pz,.11,3.3,.11);
      }
    } else {
      b.cylinder('#948b80',x,base+.35,z,3.35,2.7,'stone');
      for(const offset of [-2.25,2.25]) {
        const [fx,fz]=point(t,offset),[tx,tz]=point(t,offset*.32);
        b.rod(galvanised,[fx,base+.5,fz],[tx,y-.75,tz],.38);
      }
      for(let k=0;k<4;k++){
        const s0=.08+.21*k,s1=s0+.2,l0=2.25*(1-.68*s0),l1=2.25*(1-.68*s1);
        const [x0,z0]=point(t,l0),[x1,z1]=point(t,-l1);
        b.rod(steel,[x0,base+h*s0,z0],[x1,base+h*s1,z1],.16);
      }
      b.box(steel,x,y-.62,z,9.65,.86,1.15,yaw,'metal');
      for(const lane of [-3.1,3.1]) {
        const [cx,cz]=point(t,lane);
        b.box(galvanised,cx,y-.27,cz,.75,.40,3,yaw,'metal');
        for(const ds of [-.98,.98]){
          const [ax,az]=point(t+ds,lane-.27),[bx,bz]=point(t+ds,lane+.27);
          fine.rod(dark,[ax,y-.18,az],[bx,y-.18,bz],.36);
        }
      }
      for(let k=1;k<h-1;k+=1.25) fine.box(steel,x,base+k,z+.43,1.15,.11,.18,yaw,'metal');
    }
  });
  // Mid-mountain rope inspectors work from a separate bay beside the line.
  // Its stepped roof, landing, ladder and gantry remain visible from above.
  const bay=nodes[3],side=13;
  const [bx,bz]=point(bay.t+5,side),floor=makePlatform(b,ground,bx,bz,16.2,10.6,.65);
  b.box('#8b877c',bx,floor+2.3,bz,9.9,4.55,6.5,yaw,'paved');
  b.box('#7b8381',bx,floor+4.68,bz,10.6,.43,7.2,yaw,'metal');
  const [doorX,doorZ]=point(bay.t+3.6,side-4.99);
  b.box(orange,doorX,floor+1.4,doorZ,.15,2.8,2.32,yaw,'metal');
  const [windowX,windowZ]=point(bay.t+6.8,side-4.99);
  b.box(glass,windowX,floor+2.2,windowZ,.16,1.64,3.28,yaw,'glass');
  for(const k of [-3.9,0,3.9]){
    const [xx,zz]=point(bay.t+5,side+k);
    fine.box(galvanised,xx,floor+5,zz,.22,.23,7.16,yaw,'metal');
  }
  const [lx,lz]=point(bay.t+1.9,side+3.7);
  b.cylinder('#acafa6',lx,floor+1.61,lz,1.02,3.2,'metal');
  b.mesh('metal',snow,'cone',lx,floor+3.42,lz,1.08,.49,1.08);
  // One instanced train of identical carriers uses a continuous oval including
  // semicircular terminal turnarounds, so cabins never snap between rope lanes.
  const body=ctx.mobile('Passenger gondolas',8,(c)=>{
    c.box(orange,0,-4.33,0,2.8,.82,3.6);
    c.box(glass,0,-3.28,0,2.66,1.3,3.44,0,'glass');
    c.box(snow,0,-2.5,0,2.92,.27,3.78);
    c.box(dark,0,-4.86,0,2.02,.23,2.75);
    for(const side of [-1,1]) for(const end of [-1,1])
      c.box(steel,side*1.30,-3.31,end*1.69,.11,1.42,.11,0,'metal');
    c.rod(steel,[0,-2.45,.26],[0,-.55,.64],.135);
    c.rod(steel,[0,-.55,.64],[0,-.08,-.45],.135);
  });
  const lo=stations[0],hi=stations[stations.length-1],length=hi-lo,arc=Math.PI*3.1,lap=2*(arc+length);
  return time=>{
    for(let i=0;i<8;i++) {
      const p=(time*4.9+i*lap/8)%lap;
      let t,lane,heading;
      if(p<length){t=lo+p;lane=-3.1;heading=yaw;}
      else if(p<length+arc){
        const a=(p-length)/3.1;t=hi+3.1*Math.sin(a);lane=-3.1*Math.cos(a);heading=yaw+a;
      }else if(p<2*length+arc){ t=hi-(p-length-arc);lane=3.1;heading=yaw+Math.PI; }
      else {
        const a=(p-2*length-arc)/3.1;t=lo-3.1*Math.sin(a);lane=3.1*Math.cos(a);heading=yaw+Math.PI+a;
      }
      const [x,y,z]=cable(t,lane);
      body(i,x,y,z,heading);
    }
  };
}

function buildQuarry(T, ctx, b, fine, ground) {
  const {concrete,steel,dark,yellow,galvanised,rubber}=palette;
  // The three benches follow the natural contour, each with an irregular
  // blasted outer face and a level working surface for heavy machinery.
  const benches=[];
  for(let k=0;k<3;k++){
    const z=-32+k*29,width=101-k*12,depth=21-k*1.3;
    const h=makePlatform(b,ground,0,z,width,depth,.48,['#b9ada0','#a99c8d','#c1bbaa'][k]);
    benches.push({z,h,width});
    for(let i=0;i<9;i++){
      const x=(-.44+i*.11)*width,zz=z-depth*.51;
      const base=ground(x,zz)-1.8;
      const centerY=(h+base)*.5;
      const tint=['#847f73','#a39d8d','#999082'][i%3];
      b.mesh('stone',tint,'boulder',x,centerY,zz,8.8+(i%3),Math.max(1.5,h-base)*.52,2.2+i%4*.36,i*.79);
    }
  }
  const [lower,middle,upper]=benches;
  // Haul roads tie the working benches together at opposite ends of the cut.
  // Stone fill slopes down into the original hillside along both verges.
  for(let k=1;k<benches.length;k++) {
    const a=benches[k-1],c=benches[k],side=k===1?1:-1;
    const points=[];
    for(let i=0;i<=21;i++){
      const v=i/21;
      const z=a.z+(c.z-a.z)*v,x=side*(a.width*.42+(c.width-a.width)*.42*v+13*Math.sin(Math.PI*v));
      const y=Math.max(a.h*(1-v)+c.h*v,ground(x,z)+.6)+.12;
      points.push([x,y,z]);
    }
    for(let j=1;j<points.length;j++){
      const a=points[j-1],c=points[j],dx=c[0]-a[0],dz=c[2]-a[2],len=Math.hypot(dx,dz);
      const nx=dz/len,nz=-dx/len;
      const p=(t,offset)=>[t[0]+nx*offset,t[1],t[2]+nz*offset];
      b.slab('#bab4a4',p(a,-2.9),p(c,-2.9),p(c,2.9),p(a,2.9),'paved');
      for(const edge of [-1,1]) {
        const e0=p(a,edge*2.9),e1=p(c,edge*2.9),f0=p(a,edge*5.2),f1=p(c,edge*5.2);
        f0[1]=ground(f0[0],f0[2])-1;f1[1]=ground(f1[0],f1[2])-1;
        b.slab('#9c9789',e0,e1,f1,f0);
      }
    }
  }
  // Hopper and diagonal conveyor feed a pair of dust collection silos.
  const ax=-32,az=middle.z-2,ay=middle.h+5,ex=20,ez=upper.z,ey=upper.h+11;
  b.box('#73736c',ax,ay-1,az,6.8,2.8,5,.2,'metal');
  for(const dx of [-2.9,2.9]) for(const dz of [-1.8,1.8])
    b.rod(steel,[ax+dx,middle.h,az+dz],[ax+dx,ay-.6,az+dz],.19,'metal',true);
  const vx=ex-ax,vz=ez-az,len=Math.hypot(vx,vz),nx=vz/len,nz=-vx/len;
  function railPoint(k,side,rise=0) { return [ax+vx*k+nx*side,ay+(ey-ay)*k+rise,az+vz*k+nz*side]; }
  for(const side of [-1.2,1.2]){
    b.rod(steel,railPoint(0,side),railPoint(1,side),.19,'metal',true);
    b.rod(galvanised,railPoint(0,side,1.1),railPoint(1,side,1.1),.13,'metal',true);
    for(let j=0;j<14;j++) fine.rod(galvanised,railPoint(j/14,side),railPoint((j+1)/14,side,1.1),.07);
  }
  b.slab(rubber,railPoint(0,-1,.22),railPoint(0,1,.22),railPoint(1,1,.22),railPoint(1,-1,.22),'paint');
  for(const k of [.26,.55,.8]) for(const side of [-1.2,1.2]){
    const a=railPoint(k,side);
    b.rod(steel,[a[0],ground(a[0],a[2])-.6,a[2]],a,.26,'metal',true);
  }
  for(const x of [18,26]){
    const h=upper.h;
    b.cylinder('#b7b6a9',x,h+6.7,upper.z,2.7,10.5,'metal');
    b.mesh('metal','#919589','cone',x,h+12.65,upper.z,2.93,1.44,2.93);
    for(const band of [2.1,4.6,7.1,9.6]) fine.cylinder(steel,x,h+band,upper.z,2.76,.12);
    for(const dx of [-1.8,1.8]) b.rod(steel,[x+dx,h,upper.z],[x+dx,h+1.65,upper.z],.25);
  }
  // A hydraulic face shovel is parked beside the cut, with visible pins,
  // cylinder rods, cab glazing, tracks and a toothed bucket.
  const sx=-8,sz=middle.z,sy=middle.h;
  for(const side of [-1.6,1.6]){
    b.box(dark,sx+side,sy+.8,sz,1,1.5,6.8,.05);
    for(let zz=-2.6;zz<=2.7;zz+=1.25)
      fine.rod(steel,[sx+side-.51,sy+.81,sz+zz],[sx+side+.51,sy+.81,sz+zz],.56);
  }
  b.cylinder(steel,sx,sy+1.52,sz,1.6,.67);
  b.box(yellow,sx,sy+2.38,sz,4.25,1.38,4.35);
  b.box(yellow,sx+1,sy+3.56,sz-.85,1.83,1.51,2.21);
  b.box('#36585e',sx+1,sy+3.78,sz-.91,1.88,.97,2.26,0,'glass');
  const shoulder=[sx-1,sy+3.1,sz-.64],elbow=[sx-2.15,sy+9.4,sz-4.1],wrist=[sx-4.55,sy+7.3,sz-9.8],bucket=[sx-4.7,sy+4.4,sz-11.1];
  b.rod(yellow,shoulder,elbow,.64,'paint',true);b.rod(yellow,elbow,wrist,.47,'paint',true);
  b.rod(yellow,wrist,bucket,.33,'paint',true);b.box('#514b3f',bucket[0],bucket[1]-.3,bucket[2],2.05,1.63,1.85);
  fine.rod(galvanised,[shoulder[0],sy+3.78,sz-2.3],[elbow[0],sy+8.23,sz-3.6],.17);
  for(let k=-2;k<=2;k++) fine.rod(steel,[bucket[0]+k*.37,bucket[1]-1,bucket[2]-.7],[bucket[0]+k*.37,bucket[1]-1.19,bucket[2]-1.47],.095,'metal',true);
  for(let i=0;i<5;i++){
    const x=9+i*4.7,s=.6+.38*(1+Math.sin(i*3));
    b.mesh('stone',['#a59a89','#8c8577','#b5ac9e'][i%3],'boulder',x,lower.h+.25,lower.z+2.7,4.8*s,3.2*s,4.5*s,i);
  }
  // A low scale house and two weathered stores at the upper working face.
  for(const [x,z,w,d,tint] of [[-21,0,10.4,4.1,'#81887d'],[-32,1.45,7.2,3.1,'#9b6b4e']]) {
    const yy=upper.h,zz=upper.z+z;
    b.box(tint,x,yy+1.56,zz,w,3.1,d,0,'metal');
    fine.box('#6c7673',x,yy+3.18,zz,w+.34,.24,d+.42,0,'metal');
    fine.box('#394f55',x+.6,yy+1.95,zz-d*.5-.04,2.5,1.1,.09,0,'glass');
    for(let i=-w/2+.35;i<w/2;i+=.65) fine.box(tint,x+i,yy+1.55,zz+d/2+.03,.081,3.04,.13,0,'metal');
  }
  // An articulated haul truck moves only on the flat lower service bench.
  const truck=ctx.mobile('Quarry haul truck',1,(c)=>{
    c.box(dark,0,1.54,0,3.3,.8,6.6);
    c.box(yellow,0,2.25,1.76,3.96,.82,2.67);
    c.box('#344c50',-.63,3.05,1.68,1.97,1.21,1.66,0,'glass');
    c.box(yellow,-.63,3.72,1.68,2.22,.19,1.9);
    c.box(yellow,0,2.6,-1,4.15,.74,4.3);
    for(const side of [-1,1]) {
      c.box(yellow,side*1.98,3.23,-1,.3,.91,4.25);
      for(const z of [-2.13,1.94]) {
        c.rod(rubber,[side*1.52,1,z],[side*2.1,1,z],1.04);
        c.rod('#a28451',[side*2.08,1,z],[side*2.16,1,z],.56);
      }
    }
  });
  return time=>{
    const a=time*.062;
    truck(0,-9+23*Math.sin(a),lower.h,lower.z-3.1+2.25*Math.cos(a),Math.atan2(23*Math.cos(a),-2.25*Math.sin(a)));
  };
}

function buildGlacier(T, ctx, b, fine, ground) {
  const {steel,orange,galvanised,snow,dark}=palette;
  // A corrugated polygonal rescue hut stands on tied steel legs so snow can
  // slide beneath the occupied floor.
  const h=Math.max(...[-6,0,6].flatMap(x=>[-3.8,0,3.8].map(z=>ground(x,z))))+2.5;
  b.box('#767b76',0,h-.28,0,15,.56,8.7,0,'metal');
  for(const x of [-6,0,6]) for(const z of [-3.4,3.4]){
    const base=ground(x,z)-.45;
    b.cylinder('#8e8b7c',x,base+.35,z,.85,1.2,'stone');
    b.rod(steel,[x,base,z],[x,h-.1,z],.21,'metal',true);
    b.rod(steel,[x,base+.5,z],[x,h-.36,-z],.12);
  }
  const shell=[[-3.7,.05],[-3.7,2.65],[-2.18,4.5],[1.7,4.7],[3.7,3.1],[3.7,.05]];
  for(let j=1;j<shell.length;j++){
    const [az,ay]=shell[j-1],[bz,by]=shell[j];
    b.slab(j===3?'#d2cebd':orange,[-6.2,h+ay,az],[6.2,h+ay,az],[6.2,h+by,bz],[-6.2,h+by,bz],'metal');
    for(let k=-6;k<6.1;k+=.76) fine.rod('#9c5b41',[k,h+ay+.015,az],[k,h+by+.015,bz],.037);
  }
  for(const x of [-6.19,6.19]){
    b.box(orange,x,h+1.45,0,.27,2.9,7.4);
    b.box(orange,x,h+3.31,-.09,.28,1.12,5.15);
    b.box(orange,x,h+4.09,-.04,.28,.62,3.89);
  }
  b.box('#394b4e',0,h+1.72,-3.75,10.3,1.27,.13,0,'glass');
  for(const x of [-4.8,-2.4,0,2.4,4.8]) fine.box('#ccd2cd',x,h+1.72,-3.84,.15,1.42,.11);
  b.box(dark,6.38,h+1.1,-.5,.12,2.22,1.26);
  b.box('#a7b7b3',6.46,h+1.53,-.49,.12,.72,.76,0,'glass');
  const exitZ=-.5,landingX=7.2;
  b.box(steel,landingX,h-.02,exitZ,1.65,.17,1.76,0,'metal');
  const stairFoot=ground(12,exitZ)+.27,n=Math.max(4,Math.ceil((h-stairFoot)/.25));
  for(let i=0;i<n;i++) fine.box(galvanised,8.05+i*.24,h-(i+.5)*(h-stairFoot)/n,exitZ,.31,.1,1.22,0,'metal');
  const endX=8.05+(n-1)*.24;
  for(const edge of [-.72,.72]){
    fine.rod(steel,[8.02,h-.25,exitZ+edge],[endX,stairFoot-.14,exitZ+edge],.11,'metal',true);
    railing(fine,[8.02,h,exitZ+edge],[endX,stairFoot,exitZ+edge]);
  }
  // Raised photovoltaic rack and panel divisions. The lower edge remains
  // clear of drifting snow and the panels share the correct support angle.
  const pvX=-14,pvZ=2.4,pvY=ground(pvX,pvZ)+4.0;
  for(let i=0;i<5;i++){
    const x=pvX+i*1.54-3.08,y=pvY;
    b.slab('#354b56',[x-.7,y,pvZ-1.74],[x+.7,y,pvZ-1.74],[x+.7,y+1.13,pvZ+1.74],[x-.7,y+1.13,pvZ+1.74],'glass');
    for(let j=0;j<=5;j++) {
      const f=j/5,z=pvZ-1.74+f*3.48;
      fine.rod('#9ca7a8',[x-.69,y+f*1.13+.015,z],[x+.69,y+f*1.13+.015,z],.018);
    }
    if(i%2===0) for(const dz of [-1.45,1.45]) b.rod(steel,[x,ground(x,pvZ+dz)-.3,pvZ+dz],[x,y+(dz+1.74)/3.48*1.13,pvZ+dz],.13);
  }
  // Triangular lattice weather tower, guyed into three separate footings.
  const mx=14,mz=9,my=ground(mx,mz),mastH=24.5;
  const tripod=(i,y)=>{
    const a=i*TAU/3+.28,r=1.28-.78*y/mastH;
    return [mx+Math.cos(a)*r,my+y,mz+Math.sin(a)*r];
  };
  for(let k=0;k<3;k++){
    b.rod(galvanised,tripod(k,0),tripod(k,mastH),.14);
    for(let j=0;j<8;j++) {
      const low=j*mastH/8,high=(j+1)*mastH/8;
      fine.rod(j===6?orange:steel,tripod(k,low),tripod(k+1,high),.078);
      fine.rod(steel,tripod(k,low),tripod(k+1,low),.08);
    }
    const angle=k*TAU/3+.63,xx=mx+Math.cos(angle)*16,zz=mz+Math.sin(angle)*16;
    b.rod(galvanised,tripod(k,18.6),[xx,ground(xx,zz)+.4,zz],.052);
    b.cylinder('#938d81',xx,ground(xx,zz)+.1,zz,.65,.9,'stone');
  }
  b.rod(galvanised,[mx,my+23.1,mz],[mx,my+26.7,mz],.13);
  b.cylinder(snow,mx,my+25.2,mz,.41,.28,'paint');
  const gauge=ctx.mobile('Anemometer',1,c=>{
    for(let j=0;j<3;j++){
      const a=j*TAU/3,x=Math.cos(a)*1.1,z=Math.sin(a)*1.1;
      c.rod(galvanised,[0,0,0],[x,0,z],.071);
      c.mesh('metal',snow,'boulder',x,.04,z,.32,.27,.32);
    }
  });
  for(let i=0;i<12;i++){
    const x=-19+i*3.8,z=-14+2*Math.sin(i*.7),y=ground(x,z);
    b.cylinder(orange,x,y+1.65,z,.083,3.5,'paint');
    fine.cylinder(snow,x,y+2.85,z,.089,.59,'paint');
  }
  return time=>gauge(0,mx,my+26.5,mz,time*3.4);
}

export function buildScenicSites(T, scene, sites, groundAt) {
  const root=new T.Group();root.name='High country landmarks';scene.add(root);
  const loader=typeof document==='undefined'?null:new T.TextureLoader();
  function texture(name) {
    if(!loader)return null;
    const t=loader.load('/cloudline/valley/'+name);
    t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;
    return t;
  }
  const rock=texture('strata.webp'),pavement=texture('apron.webp');
  const material=(roughness,metalness,extras={})=>new T.MeshStandardMaterial({
    roughness,metalness,vertexColors:true,side:T.DoubleSide,...extras,
  });
  const materials={
    paint:material(.74,.1),metal:material(.44,.55),
    glass:material(.19,.38,{envMapIntensity:1.25}),
    stone:material(.94,.02,{map:rock}),paved:material(.86,.02,{map:pavement}),
  };
  function flatten(g){ const result=g.toNonIndexed();g.dispose();return result;}
  const boulder=new T.IcosahedronGeometry(1,2);
  const vertices=boulder.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    const fracture=1+.082*Math.sin(4*x+3*y)*Math.cos(5*z-2*y)+.056*Math.sin(6*z+2*x);
    vertices.setXYZ(i,x*fracture+.10*y,Math.min(.81,y*fracture)+.06*z,z*fracture);
  }
  boulder.computeVertexNormals();
  const shapes={
    box:flatten(new T.BoxGeometry(1,1,1)),cylinder:flatten(new T.CylinderGeometry(1,1,1,9)),
    cone:flatten(new T.ConeGeometry(1,1,11)),boulder,
  };
  const sitesLive=[];
  const factory={pass:buildPass,gondola:buildGondola,quarry:buildQuarry,glacier:buildGlacier};
  for(const site of sites){
    if(!factory[site.id])continue;
    const {x,z}=site,y=groundAt(x,z);
    const yaw=Math.atan2(groundAt(x+20,z)-groundAt(x-20,z),groundAt(x,z+20)-groundAt(x,z-20));
    const co=Math.cos(yaw),si=Math.sin(yaw);
    const ground=(u,v)=>groundAt(x+co*u+si*v,z-si*u+co*v)-y;
    const group=new T.Group(),detail=new T.Group();
    group.name=site.name||site.id;detail.name='Close-up hardware';
    group.position.set(x,y,z);group.rotation.y=yaw;
    group.add(detail);root.add(group);
    const staticBatch=makeBatch(T,shapes,materials,group),fineBatch=makeBatch(T,shapes,materials,detail);
    const instanceTransform=new T.Object3D();
    function mobile(name,count,build){
      const template=new T.Group();
      const batch=makeBatch(T,shapes,materials,template);
      build(batch);batch.finish();
      const instances=template.children.map(mesh=>{
        const instances=new T.InstancedMesh(mesh.geometry,mesh.material,count);
        instances.name=name;instances.castShadow=true;instances.receiveShadow=true;
        instances.instanceMatrix.setUsage(T.DynamicDrawUsage);
        // Each instance can roam the whole lift line. Culling is site-based.
        instances.frustumCulled=false;group.add(instances);return instances;
      });
      return(index,px,py,pz,angle)=>{
        instanceTransform.position.set(px,py,pz);instanceTransform.rotation.set(0,angle,0);
        instanceTransform.updateMatrix();
        instances.forEach(mesh=>{mesh.setMatrixAt(index,instanceTransform.matrix);mesh.instanceMatrix.needsUpdate=true;});
      };
    }
    const animate=factory[site.id](T,{mobile},staticBatch,fineBatch,ground);
    // Scree aprons anchor the scale of the new structures. Keep the worked
    // centre of each site free and cluster outcrops around its approaches.
    let seed=site.id.charCodeAt(0)*393;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    for(let n=0;n<9;n++) {
      const a=random()*TAU,dist=site.id==='quarry'?75+random()*30:31+random()*35;
      const cx=Math.sin(a)*dist,cz=Math.cos(a)*dist;
      if(site.id==='pass' && cz>0 && cz<34)continue;
      for(let i=0;i<10;i++){
        const bx=cx+(random()-.5)*15,bz=cz+(random()-.5)*10;
        const r=i===0?2+random()*2.4:.18+random()**3*1.6;
        const y=ground(bx,bz);
        const icy=site.id==='glacier'||site.id==='gondola';
        const light=icy?['#aab0ad','#c1c4bf','#b2afa9']:['#b9b6a5','#b1ac98','#9d9987'];
        const size=[r*(1+random()*.5),r*(.5+random()*.35),r*(.7+random()*.35)];
        const spin=random()*TAU;
        fineBatch.mesh('stone',light[i%3],'boulder',bx,y-.25*r,bz,...size,spin);
        if(icy && i%3!==2)fineBatch.mesh('paint','#dae1df','boulder',bx-.035*r,y+.12*r,bz,size[0]*.94,size[1]*.60,size[2]*.96,spin);
      }
    }
    staticBatch.finish();fineBatch.finish();
    if(animate)animate(0);
    sitesLive.push({group,detail,x,y,z,animate});
  }
  return {
    update(time,position){
      for(const s of sitesLive){
        const d2=position?(s.x-position.x)**2+(s.y-position.y)**2+(s.z-position.z)**2:0;
        s.group.visible=d2<6200**2;
        s.detail.visible=d2<760**2;
        if(s.animate && d2<3000**2)s.animate(time);
      }
    },
    dispose(){
      root.traverse(obj=>{obj.geometry?.dispose();if(obj.isInstancedMesh)obj.dispose();});
      scene.remove(root);
      Object.values(shapes).forEach(g=>g.dispose());
      Object.values(materials).forEach(m=>m.dispose());
      rock?.dispose();pavement?.dispose();
    },
  };
}
