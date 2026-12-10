export const halfExtent = 4700;
export const departure = { x: -264, y: 70, z: 661, yaw: 0.44 };
export const homePoint = { ...departure, id: 'launch', kind: 'Home', title: 'Starting point', location: 'Departure berth' };
export const raceCenter = { x: -3300, z: 2280 };
export const racePoint = { id: 'track', kind: 'Race', title: 'Race track', location: 'Starting grid', x: raceCenter.x, z: raceCenter.z + 475 };
export const scenicSites = [
  { id:'pass', title:'Mountain pass', x:-2380, z:-2150, view:[64,-78,44], detail:'Follow the switchbacks up to the lookout.' },
  { id:'gondola', title:'Cable railway', x:1750, z:500, view:[-43,-56,30], detail:'Follow the cabins between the hillside terminals.' },
  { id:'quarry', title:'Stone quarry', x:-3050, z:200, view:[-70,-82,47], detail:'Descend along the terraced workings and service yard.' },
  { id:'glacier', title:'Glacier shelter', x:1700, z:2820, view:[-32,-38,23], detail:'Cross the high ridge to the remote weather station.' },
].map(site=>({...site,name:site.title,kind:'Scenery',location:site.title}));

const size=289;
const axis=Array.from({length:size},(_,i)=>{const t=i/(size-1)*2-1;return t*1600+t*t*t*4100;});
let heights, request, racingHeights;
function gridCoord(value) {
  let left=0,right=size-1;
  while (right-left>1) {
    const mid=(left+right)>>1;
    if(value<axis[mid])right=mid;else left=mid;
  }
  return left+Math.max(0,Math.min(.99999,(value-axis[left])/(axis[right]-axis[left])));
}
export function groundAt(x,z) {
  if(!heights) {
    const outside=Math.min(1,Math.max(0,Math.max(Math.abs(x)/1150,Math.abs(z)/980)-1));
    return -15+outside*(450+180*Math.sin(x*.0017+z*.002));
  }
  const u=gridCoord(x),v=gridCoord(z),i=Math.floor(u),j=Math.floor(v);
  const offset=j*size+i, dx=u-i,dz=v-j;
  // PlaneGeometry's diagonal joins the south-west and north-east corners.
  const elevation=dx+dz<=1
    ? heights[offset]*(1-dx-dz)+heights[offset+1]*dx+heights[offset+size]*dz
    : heights[offset+size+1]*(dx+dz-1)+heights[offset+size]*(1-dx)+heights[offset+1]*(1-dz);
  return elevation/16-100;
}
export function hillsideAngle(x,z) {
  return Math.atan2(groundAt(x+20,z)-groundAt(x-20,z),groundAt(x,z+20)-groundAt(x,z-20));
}
export function scenicApproach(site) {
  const [across,uphill,elevation]=site.view, angle=hillsideAngle(site.x,site.z);
  const x=site.x+Math.cos(angle)*across+Math.sin(angle)*uphill;
  const z=site.z-Math.sin(angle)*across+Math.cos(angle)*uphill;
  return {x,z,y:Math.max(groundAt(x,z)+32,groundAt(site.x,site.z)+elevation)};
}
export function loadHeights() {
  if(!request)request=fetch('/cloudline/valley/relief.bin').then(async response=>{
    if(!response.ok) throw new Error('Terrain unavailable');
    const data=new Uint16Array(await response.arrayBuffer());
    if(data.length!==size*size) throw new Error('Incomplete terrain');
    heights=data;
    racingHeights=null;
  }).catch(()=>{ request=null; });
  return request;
}

// Survey both verges and the centreline. A long rising approach keeps the
// viaduct above rock outcrops without asking pilots to crest a sharp step.
export function raceElevation(angle) {
  const count=96;
  if(!racingHeights){
    const survey=Array.from({length:count},(_,i)=>{
      let peak=0;
      for(const offset of [-.5,0,.5])for(const lane of [-42,-20,0,20,42]){
        const a=(i+offset)*2*Math.PI/count;
        peak=Math.max(peak,groundAt(raceCenter.x+(580+lane)*Math.sin(a),raceCenter.z+(475+lane)*Math.cos(a)));
      }
      return peak+27;
    });
    const grade=survey.map((_,i)=>Math.max(...survey.map((h,j)=>h-Math.min(Math.abs(i-j),count-Math.abs(i-j))*5.5)));
    racingHeights=grade.map((h,i)=>(grade[(i+count-1)%count]+2*h+grade[(i+1)%count])/4+3);
  }
  const u=((angle/(Math.PI*2)%1)+1)%1*count,i=Math.floor(u),f=u-i;
  return racingHeights[i]*(1-f)+racingHeights[(i+1)%count]*f;
}
