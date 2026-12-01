// ED6 text tables (t_*._dt): u16 pointer table, then records; a record = binary header with a run of u16 absolute
// string pointers, then NUL-terminated strings.
function ptrTable(b){const n=b.readUInt16LE(0)>>1;const p=[];for(let i=0;i<n;i++)p.push(b.readUInt16LE(i*2));return p}
function parseRec(b,s,e){
  for(let k=s;k+2<=e&&k<s+120;k+=2){
    const H=b.readUInt16LE(k);if(H<=k||H>=e)continue;
    let m=1,last=H;while(k+2*m+2<=H&&m<40){const v=b.readUInt16LE(k+2*m);if(v<=last||v>=e||b[v-1]!==0)break;last=v;m++}
    const runEnd=k+2*m;if(H-runEnd>4||H<runEnd)continue;
    if(b[e-1]!==0)continue;
    const ps=[];for(let j=0;j<m;j++)ps.push(b.readUInt16LE(k+2*j));
    const strs=ps.map(p=>b.subarray(p,b.indexOf(0,p)));
    // every string must end inside the record, and strings must tile it exactly
    let ok=true;ps.forEach((p,j)=>{const z=p+strs[j].length+1;if(z>e||(j+1<m&&z!==ps[j+1]))ok=false});
    const tail=b.subarray(ps[m-1]+strs[m-1].length+1,e);
    // a number that happens to look like a pointer: the "string" then starts with the real pointers
    if(strs[0].length>1&&strs[0][0]>=0x80&&strs[0][1]<0x20&&strs[0][1]!==1)ok=false;
    if(!ok)continue;
    return {pos:k-s,hdr:b.subarray(s,H),n:m,strs,tail,id:b.readUInt16LE(s)};
  }
  return null;
}
// "Name that voice!" quiz record: 6 string pointers at 4 and the pointer of the voice id string at 18
function parseVoice(b,s,e){
  if(e-s<40)return null;const p=[];for(let j=0;j<6;j++)p.push(b.readUInt16LE(s+4+2*j));p.push(b.readUInt16LE(s+18));
  if(p[0]!==s+20)return null;const strs=[];for(let j=0;j<6;j++){const z=b.indexOf(0,p[j]);if(z<0||z>=e||z+1!==p[j+1])return null;strs.push(b.subarray(p[j],z))}strs.push(b.subarray(p[6],e)); // voice id: not terminated
  return {pos:4,hdr:b.subarray(s,s+20),n:6,strs:strs.slice(0,6),voice:strs[6],tail:Buffer.alloc(0),id:b.readUInt16LE(s)}}
function parseTable(b){
  const p=ptrTable(b);const starts=[...new Set(p)].sort((x,y)=>x-y);
  const recs=starts.map((s,i)=>{const e=i+1<starts.length?starts[i+1]:b.length;return {s,e,raw:b.subarray(s,e),rec:parseRec(b,s,e)||parseVoice(b,s,e)}});
  return {p,starts,recs,pre:b.subarray(p.length*2,starts[0])};
}
function buildTable(t,newStrs){ // newStrs(i, rec) -> array of Buffers or null
  const out=[];let off=t.p.length*2+t.pre.length;const map=new Map();
  t.recs.forEach((r,i)=>{map.set(r.s,off);let raw;
    if(r.rec){const ss=newStrs(i,r.rec)||r.rec.strs;const h=Buffer.from(r.rec.hdr);let q=off+h.length;
      const body=[];ss.forEach((x,j)=>{h.writeUInt16LE(q,r.rec.pos+2*j);body.push(x,Buffer.from([0]));q+=x.length+1});
      if(r.rec.voice){h.writeUInt16LE(q,18);body.push(r.rec.voice)}
      raw=Buffer.concat([h,...body,r.rec.tail]);}
    else{raw=r.raw;if(/[A-Za-z]{3}/.test(raw.toString('latin1')))console.log('WARNING unparsed record',i,raw.length)}
    out.push(raw);off+=raw.length});
  if(off>0xffff)throw new Error('table too big '+off);
  const h=Buffer.alloc(t.p.length*2);t.p.forEach((x,i)=>h.writeUInt16LE(map.get(x),i*2));
  return Buffer.concat([h,t.pre,...out]);
}
module.exports={ptrTable,parseRec,parseTable,buildTable};
