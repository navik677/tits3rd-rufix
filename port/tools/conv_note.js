// monsnote.dt2: records u32 id, u32 size, monster file body
const M=require('./ms_lib.js');
module.exports=(b,tr,save,per)=>{const out=[];let p=0,n=0;
  while(p+8<=b.length){const sz=b.readUInt32LE(p+4),id=b.readUInt32LE(p);if(p+8+sz>b.length){break}
    const body=b.subarray(p+8,p+8+sz),ss=M.strings(body,false);const f='dt'+id.toString(16).padStart(6,'0')+'._dt';const l=per.get(f);
    const r=tr(body,l&&l.length===ss.length?l:null,ss);const h=Buffer.alloc(8);h.writeUInt32LE(id,0);h.writeUInt32LE(r.length,4);out.push(h,r);p+=8+sz;n++}
  out.push(b.subarray(p));const r=Buffer.concat(out);save('monsnote/monsnote.dt2',r);console.log('monsnote records',n,'rest',b.length-p,'size',b.length,'->',r.length)};
