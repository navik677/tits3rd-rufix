// Monster files (battle/dt30xxxx._dt on Vita, MSxxxxx._DT on PC) are binary headers with inline NUL-terminated strings
// (skill name, skill description)* ... monster name, monster description.  No pointers, so strings can change length.
const letterV=c=>(c>=0x41&&c<=0x5a)||(c>=0x61&&c<=0x7a),letterP=c=>letterV(c)||(c>=0x91&&c<=0xd4);
function strings(b,pc){ // [{s,e}] text runs framed by NULs
  const L=pc?letterP:letterV,out=[];let i=0x80;
  while(i<b.length){if(b[i-1]!==0||b[i]<0x20){i++;continue}
    let j=i,n=0,bad=false;while(j<b.length&&b[j]!==0){const c=b[j];if(!pc&&c>=0x81&&c<=0x9f){j+=2;continue}if(c<0x20&&c!==1&&c!==0x0a){bad=true;break}if(!pc&&c>=0x80&&!(c>=0xe0)&&c!==0xa5){bad=true;break}if(L(c))n++;j++}
    if(!bad&&j<b.length&&n>=3&&j-i>=3&&n>=(j-i)*0.3)out.push({s:i,e:j,t:b.subarray(i,j)});
    i=bad?j+1:j+1}
  return out}
function tail(b){ // monster name + description are the last two strings
  const z2=b.lastIndexOf(0);let e=b.length;while(e&&b[e-1]===0)e--;const z1=b.lastIndexOf(0,e-1);if(z1<0)return null;const z0=b.lastIndexOf(0,z1-1);return {name:{s:z0+1,e:z1},desc:{s:z1+1,e}}}
module.exports={strings,tail};
