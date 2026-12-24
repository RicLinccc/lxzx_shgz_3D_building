import * as T from 'three';

const V=T.Vector3;
const structural=p=>!p.tag&&p.kind!=='base'&&p.kind!=='leaf';
const footprint=p=>p.size.x*p.size.z;

// Keep each floor divided into bays. Neighbouring bays can bridge a lost column,
// but support may not propagate indefinitely along the same floor.
function sections(p) {
  const {size:s}=p;
  const span=p.role==='skin'&&s.y<.2 ? 4 :
    p.role!=='slab'&&s.y<1.5&&Math.min(s.x,s.z)>12 ? 6 : 12.5;
  const nx=Math.ceil(s.x/span),ny=Math.ceil(s.y/8.4),nz=Math.ceil(s.z/span);
  if(nx*ny*nz===1)return [p];
  const size=new V(s.x/nx,s.y/ny,s.z/nz),parts=[];
  for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++) {
    const center=new V(x+.5-nx/2,y+.5-ny/2,z+.5-nz/2)
      .multiply(size).applyQuaternion(p.q).add(p.center);
    parts.push({...p,center,size,plan:null});
  }
  return parts;
}

export function roleOf(p) {
  if(!structural(p))return null;
  if(p.role)return p.role;
  if(p.kind==='glass'||p.kind==='lamp'||p.kind==='panel')return 'skin';
  if(p.kind==='steel')return p.bounds.max.y-p.bounds.min.y>Math.max(p.size.z,2)?'column':'beam';
  if(p.kind==='pole')return p.size.y>Math.max(p.size.x,p.size.z)?'column':'beam';
  const {x,y,z}=p.size,short=Math.min(x,z),long=Math.max(x,z);
  if(y>=1.5&&short>=.47&&y>long*.45)return 'column';
  if(long>3&&((short<1.3&&y<.5)||(short<.68&&y<2)))return 'skin';
  if(short>2&&y<.4)return 'skin';
  if(y>=.26&&long>2&&short>=.28)return 'beam';
  if(y>=.5&&short>=.48)return 'column';
  return 'skin';
}

const axisX=new V(1,0,0),axisZ=new V(0,0,1);
function oriented(p) {
  const x=axisX.clone().applyQuaternion(p.q),z=axisZ.clone().applyQuaternion(p.q);
  // Project tilted steel struts onto the horizontal plane.
  const w=Math.hypot(x.x,x.z);
  const half=(w*p.size.x+Math.abs(x.y)*p.size.y)/2;
  if(w>.0001)x.set(x.x/w,0,x.z/w);else x.set(z.z,0,-z.x);
  return {x,z,half,depth:p.size.z/2};
}
function overlaps(a,b,margin) {
  const u=a.plan??=oriented(a),v=b.plan??=oriented(b);
  const dx=a.center.x-b.center.x,dz=a.center.z-b.center.z;
  for(const axis of [u.x,u.z,v.x,v.z]) {
    if(Math.abs(axis.x*dx+axis.z*dz)>margin+
      Math.abs(axis.dot(u.x))*u.half+Math.abs(axis.dot(u.z))*u.depth+
      Math.abs(axis.dot(v.x))*v.half+Math.abs(axis.dot(v.z))*v.depth)return false;
  }
  return true;
}

// Propagate changes upwards from lost contacts, including outside the explosion radius.
// Only visit a neighbour when one of its supports actually changed.
export function settleStructure(removed,query,detach,retain,terrain,falling) {
  const pending=new Map(),region=new T.Box3();
  function enqueue(other,source) {
    if(!pending.has(other))pending.set(other,[]);
    pending.get(other).push(source);
  }
  function neighbours(p,gap) {
    return query(region.copy(p.bounds).expandByScalar(gap));
  }
  function disturb(p) {
    if(!structural(p))return;
    for(const other of neighbours(p,1.6)) {
      if(!structural(other)||other.bounds.max.y<p.bounds.min.y-.4)continue;
      if(p.role==='skin'&&other.role!=='skin')continue;
      if(overlaps(p,other,1.35))enqueue(other,p);
    }
  }
  for(const p of removed) {
    if(!p.role)continue;
    const m=new T.Matrix4().compose(p.center,p.q,p.size);
    p.bounds=new T.Box3(new V(-.5,-.5,-.5),new V(.5,.5,.5)).applyMatrix4(m);
    p.plan=null;
    disturb(p);
  }
  const foundation=p=>p.bounds.min.y<=1.68&&
    (terrain?.cutHeight(p.center.x,p.center.z)??1.6)>=p.bounds.min.y-.68;
  function bearing(p) {
    if(foundation(p))return true;
    const bottom=p.bounds.min.y;
    const supports=[];
    for(const q of neighbours(p,.23)) {
      if(q===p||!q.role||q.role==='skin'||q.bounds.min.y>=bottom-.08||
         q.bounds.max.y<bottom-.23||!overlaps(p,q,.13))continue;
      if(p.role==='slab'&&q.role!=='post')continue;
      if(p.role==='post'&&q.role!=='slab'&&q.role!=='post')continue;
      if(q.originalArea&&footprint(q)<q.originalArea*.22)continue;
      supports.push(q);
    }
    if(p.role==='column'||p.role==='post')return supports.length>0;
    // Direct bearings must carry a meaningful portion of a bay. For edge
    // supports check their distribution on both horizontal axes.
    if(!supports.length)return false;
    const plan=p.plan??=oriented(p);
    for(const axis of [plan.x,plan.z]){
      const length=axis===plan.x?plan.half:plan.depth;
      if(length<2)continue;
      let lo=Infinity,hi=-Infinity;
      for(const q of supports){
        const uv=q.plan??=oriented(q);
        const d=(q.center.x-p.center.x)*axis.x+(q.center.z-p.center.z)*axis.z;
        const h=uv.half*Math.abs(axis.dot(uv.x))+uv.depth*Math.abs(axis.dot(uv.z));
        lo=Math.min(lo,d-h);hi=Math.max(hi,d+h);
      }
      const tolerance=p.role==='slab' ? .72 : .43;
      if(lo>length*tolerance||hi< -length*tolerance)return false;
    }
    return true;
  }
  function stable(p) {
    if(foundation(p))return true;
    if(p.role==='column'||p.role==='post')return bearing(p);
    if(p.role!=='skin'&&bearing(p))return true;
    // Thin cladding and signs may hang from a frame but never carry another part.
    const skin=p.role==='skin',edges=[];
    for(const q of neighbours(p,skin?1.35:.25)) {
      if(q===p||!q.role||q.role==='skin')continue;
      if(!overlaps(p,q,skin?1.35:.18))continue;
      if(skin){
        if(p.size.y<.4&&Math.min(p.size.x,p.size.z)>2) {
          if(q.bounds.min.y<p.bounds.min.y-.05&&overlaps(p,q,-Math.min(p.size.x,p.size.z)*.32))return true;
          continue;
        }
        // Edge contact alone cannot suspend an entire glazing or roof panel.
        const reach=Math.max(p.size.x,p.size.z);
        if(reach<3||overlaps(p,q,-Math.min(1,reach*.12)))return true;
        const axis=p.size.x>=p.size.z?p.plan.x:p.plan.z;
        const dx=q.center.x-p.center.x,dz=q.center.z-p.center.z;
        const half=Math.abs(axis.dot(q.plan.x))*q.plan.half+Math.abs(axis.dot(q.plan.z))*q.plan.depth;
        if(Math.abs(axis.x*dx+axis.z*dz)<half+reach*.33&&
          (Math.min(p.size.x,p.size.z)<2||overlaps(p,q,-.1)))return true;
        continue;
      }
      if(q.role==='column'||q.role==='post'||q.bounds.max.y>p.bounds.max.y+.45)continue;
      if(p.role==='slab'&&(q.role!=='slab'||Math.abs(q.center.y-p.center.y)>.1))continue;
      if(p.role==='beam'&&Math.min(p.size.x,p.size.z)>3.5)continue;
      if(!bearing(q))continue;
      const v=q.center.clone().sub(p.center);v.y=0;
      if(v.length()<1)return true;
      v.normalize();
      if(edges.some(e=>e.dot(v)<-.97))return true;
      edges.push(v);
    }
    return false;
  }
  while(pending.size){
    const batch=[...pending].sort(([a],[b])=>a.bounds.min.y-b.bounds.min.y);
    pending.clear();
    for(const [p,lost] of batch){
      if(pending.has(p))lost.push(...pending.get(p));
      pending.delete(p);
      if(p.bounds.min.y<=1.68&&foundation(p))continue;
      const pieces=sections(p);
      if(pieces.length>1){
        detach(p);
        for(const s of pieces){
          const child=retain(s);
          if(child.role==='beam'&&p.size.y<1.5&&Math.min(p.size.x,p.size.z)<6&&
             lost.some(q=>q.role==='column'||q.role==='post'))enqueue(child,p);
          else for(const source of lost)if(region.copy(source.bounds).expandByScalar(1.6).intersectsBox(child.bounds)
            &&overlaps(child,source,1.35))enqueue(child,source);
        }
        continue;
      }
      if(stable(p))continue;
      detach(p);
      falling.push(p);
      disturb(p);
    }
  }
}
