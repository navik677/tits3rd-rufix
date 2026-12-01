// Extract dialog entries from a decompressed PC ._SN script (opcodes 0x54 AnonymousTalk, 0x5B ChrTalk, 0x5C NpcTalk).
// Returns [{op,chr,name,at,c}] in script order; c = text bytes including the final 02.
function scanText(b,i){ // returns end index of the terminating 00, or -1
  const s=i;
  while(i<b.length){const c=b[i];
    if(c===0)return i>s&&b[i-1]===2?i:-1;
    if(c===7){i+=2;continue}
    if(c===0x1f){i+=3;continue}
    if(c===0x10||c===0xa2||c===0xa3)return -1; // never in real text: false opcode match
    if(c<0x20){i++;continue}
    if((c>=0x80&&c<=0x90)||(c>=0xd5)){i++;continue}
    i++;}
  return -1;
}
const printable=(b,s,e)=>{let p=0;for(let i=s;i<e;i++)if((b[i]>=0x20&&b[i]<0x7f)||(b[i]>=0x91&&b[i]<=0xd4))p++;return p/(e-s)};
module.exports=function pcDialogs(buf){
  const res=[];let i=0;
  while(i<buf.length-5){
    const op=buf[i];let t=-1,chr=0xff,name=null;
    if(op===0x54)t=i+1;
    else if(op===0x5b){chr=buf.readUInt16LE(i+1);t=i+3}
    else if(op===0x5c){chr=buf.readUInt16LE(i+1);let j=i+3;while(j<buf.length&&buf[j]>=0x20&&j-i<60)j++;if(buf[j]===0&&j>i+3){name=buf.subarray(i+3,j);t=j+1}}
    if(t<0||chr>0x1ff){i++;continue}
    const e=scanText(buf,t);
    if(e<0||e-t<2||printable(buf,t,e)<0.6){i++;continue}
    // text must not start with a stray control sequence produced by a false opcode match
    const f=buf[t];if(f<0x20&&f!==7&&f!==6&&f!==0x18&&f!==0x1f&&f!==9&&f!==5&&f!==2){i++;continue}
    res.push({op,chr,name,at:i,c:buf.subarray(t,e)});i=e+1;
  }
  return res;
};
