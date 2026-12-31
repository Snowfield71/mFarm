// Recompress IDAT only. Keep palette, metadata, default filtering and decoded pixels intact.
const fs = require("fs"), path = require("path"), z = require("zlib"), assert=require("assert");
const crc = Array.from({length:256},(_,v)=>{
  for(let i=0;i<8;i++) v=(v>>>1)^((v&1)?0xedb88320:0);
  return v;
});
// For 8-bit noninterlaced RGBA atlases, choose the lowest-residual PNG filter per row.
function refilter(raw, width, height) {
  const stride=width*4+1;
  assert.equal(raw.length,stride*height);
  const result=Buffer.alloc(raw.length), row=Buffer.alloc(stride), prev=Buffer.alloc(stride);
  const options=Array.from({length:5},()=>Buffer.alloc(stride));
  for(let start=0;start<raw.length;start+=stride){
    const score=[0,0,0,0,0], filter=raw[start];
    assert(filter<=4);
    for(let i=1;i<stride;i++){
      const a=i>4?row[i-4]:0,b=prev[i],c=i>4?prev[i-4]:0;
      const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c);
      const predictors=[0,a,b,(a+b)>>1,pa<=pb && pa<=pc?a:pb<=pc?b:c];
      row[i]=raw[start+i]+predictors[filter];
      for(let k=0;k<5;k++){
        const diff=(row[i]-predictors[k])&255;
        options[k][i]=diff;
        score[k]+=Math.min(diff,256-diff);
      }
    }
    const choice=score.indexOf(Math.min(...score));
    options[choice].copy(result,start);
    result[start]=choice;
    row.copy(prev);
  }
  return result;
}
function optimize(file) {
  const png=fs.readFileSync(file), blocks=[];
  let start, end;
  for(let i=8;i<png.length;){
    const next=i+12+png.readUInt32BE(i);
    if(png.toString("ascii",i+4,i+8)==="IDAT"){
      if(start===undefined) start=i;
      else assert.equal(i,end);
      end=next;
      blocks.push(png.subarray(i+8,end-4));
    }
    i=next;
  }
  let raw=z.inflateSync(Buffer.concat(blocks));
  if(process.argv.includes("--atlas") && png[24]===8 && png[25]===6 && png[28]===0)
    raw=refilter(raw,png.readUInt32BE(16),png.readUInt32BE(20));
  let data=z.deflateSync(raw,{level:9});
  if(process.argv.includes("--atlas")){
    const filtered=z.deflateSync(raw,{level:9,strategy:z.constants.Z_FILTERED});
    if(filtered.length<data.length)data=filtered;
  }
  if(data.length+12>=end-start) return 0;
  assert(raw.equals(z.inflateSync(data)));
  const chunk=Buffer.alloc(data.length+12);
  chunk.writeUInt32BE(data.length);chunk.write("IDAT",4);data.copy(chunk,8);
  let hash=-1;
  for(const byte of chunk.subarray(4,-4)) hash=(hash>>>8)^crc[(hash^byte)&255];
  chunk.writeUInt32BE((~hash)>>>0,chunk.length-4);
  fs.writeFileSync(file,Buffer.concat([png.subarray(0,start),chunk,png.subarray(end)]));
  return end-start-chunk.length;
}
let count=0,bytes=0;
function visit(file){
  if(fs.statSync(file).isDirectory()) for(const child of fs.readdirSync(file)) visit(path.join(file,child));
  else if(file.endsWith(".png")){
    const saved=optimize(file);
    if(saved){count++;bytes+=saved}
  }
}
process.argv.slice(2).filter(s=>s!=="--atlas").forEach(visit);
console.log({count,bytes});
