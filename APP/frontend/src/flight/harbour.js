// The upper departure berth, lakeside apartments and shore tram belong to the
// same world-coordinate system as the pilot and the route chart.
import { departure } from './region';

export function buildHarbour(T, root, shapes, palette, put, beam, random) {
  const { precast, limestone, darkSteel, satin, glass, lamp, wood, accent, shadow } = palette;
  const dock = new T.Matrix4().makeRotationY(-departure.yaw);
  dock.setPosition(departure.x, 0, departure.z);
  const berth = (m,x,y,z,w,h,d) => put(shapes.box,m,x,y,z,w,h,d,0,dock);
  berth(darkSteel,0,63.3,5,18,3.1,43);
  berth(palette.asphalt,0,65.2,5,18.8,.85,44);
  for (const x of [-8.1,8.1]) {
    berth(limestone,x,65.76,5,.36,.18,43);
    for (let z=-15;z<28;z+=4) berth(lamp,x,65.86,z,.22,.06,1.55);
    for (const z of [-10,10,24]) {
      put(shapes.round,precast,x,30,z,2.2,63,2.2,0,dock);
      beam(x,28,z,-x,60,z,.65,darkSteel,dock);
    }
  }
  for(let x=-6;x<=6;x+=2) berth(accent,x,65.7,-13,.95,.055,1.75);
  for(let z=-9;z<25;z+=3.2) berth(shadow,0,65.67,z,15.2,.025,.06);
  // A service lift and enclosed gangway link the flight deck to its lower level.
  berth(glass,-14,33,17,7,65,10);
  for(const x of [-17.5,-10.5]) for(const z of [12,22]) berth(satin,x,33,z,.48,67,.48);
  for(let level=8;level<65;level+=7) berth(darkSteel,-14,level,17,7.6,.55,10.6);
  berth(limestone,-14,65.8,17,9,.8,12);
  berth(glass,-10,63.7,17,6.3,3.5,4.8);
  // A low glazed waiting room extends along the west side of the upper berth.
  berth(darkSteel,-17,58,-8,12,1.15,43);
  berth(glass,-17,62.4,-8,10.9,7.35,42);
  berth(limestone,-17,66.45,-8,13,.78,44.2);
  for(let z=-27;z<=12;z+=3.8) {
    berth(satin,-11.43,62.5,z,.31,7.5,.32);
    if(z<9) berth(lamp,-11.39,65.6,z+1.7,.1,.18,2.5);
  }
  for(const z of [-25,-8,10]) {
    berth(precast,-17,28,z,2.4,58,2.4);
    beam(-17,49,z,-11.3,58,z,.52,darkSteel,dock);
  }

  // Waterfront neighborhoods sit behind the project halls, clear of the flight envelope.
  const sites = [[-490,325,3],[490,230,4],[-355,-610,4],[220,-570,3],[-185,585,3]];
  for(const [cx,cz,count] of sites) {
    const frame = new T.Matrix4().makeRotationY(Math.atan2(-cx,-cz));
    frame.setPosition(cx,0,cz);
    const box=(m,x,y,z,w,h,d)=>put(shapes.box,m,x,y,z,w,h,d,0,frame);
    for(let i=0;i<count;i++) {
      const x=(i-(count-1)/2)*29, z=-103-Math.cos(i*1.4)*12;
      const floors=3+(i%3), width=20+random()*5;
      box(precast,x,3,z,width+6,9.5,23);
      box(darkSteel,x,18,z,width,23,17);
      for(let level=0;level<floors;level++) {
        const y=9+level*6.5;
        box(glass,x,y+2.5,z,width,5.1,17);
        box(limestone,x,y+.1,z,width+2.6,.65,19);
        for(let bay=-1;bay<=1;bay++) {
          box(wood,x+bay*width*.31,y+2.6,z+8.65,.42,4.6,.42);
          if ((i+level+bay+3)%3===0) box(lamp,x+bay*width*.28,y+4.5,z+8.7,1.6,.17,.14);
        }
      }
      const roof=8.6+floors*6.5;
      box(limestone,x,roof,z,width+2.2,.8,19);
      box(shadow,x+4,roof+1.1,z-3,5.1,1.5,4);
      box(glass,x,8,-83,3.5,3.5,24);
      box(precast,x,6,-83,4.6,.6,25);
    }
  }
  // Two powered tram sets pass one another along the existing curved viaduct.
  const trams=[];
  for(let side=0;side<2;side++) {
    const tram=new T.Group();
    for(let car=0;car<3;car++){
      const dz=(car-1)*14;
      for(const [mat,y,w,h,d] of [[darkSteel,0,2.8,1.05,13],[glass,1.7,2.95,2.7,13.3],[satin,3.3,3.1,.55,13.7]]) {
        const part=new T.Mesh(shapes.box,mat);part.position.set(0,y,dz);part.scale.set(w,h,d);tram.add(part);
      }
      for(const end of [-1,1]){
        const light=new T.Mesh(shapes.box,lamp);light.scale.set(2.1,.15,.18);light.position.set(0,.68,dz+end*6.73);tram.add(light);
      }
    }
    trams.push(tram);root.add(tram);
  }
  return time => {
    trams.forEach((tram,i)=>{
      const a=-.15+1.17*Math.sin(time*.022 + i*Math.PI);
      const offset=i===0 ? -1.9:1.9;
      tram.position.set((1040+offset)*Math.sin(a),27.25+5*Math.cos(a*2),-(820+offset)*Math.cos(a));
      tram.rotation.y=Math.atan2(1040*Math.cos(a),820*Math.sin(a));
    });
  };
}
