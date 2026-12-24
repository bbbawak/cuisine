'use strict';
// Synthetic media only. No provider credentials, real devices, downloads or cloud requests.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(process.env.CHLOE_CERT_ROOT || path.join(__dirname,'../..'));
const { chromium } = require(process.env.CHLOE_PLAYWRIGHT_MODULE || path.join(root,'e2e/node_modules/playwright-core'));
const fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(),'chloe-media-rehearsal-'));
const cleanup = () => fs.rmSync(fixtureDir,{recursive:true,force:true});
process.once('exit',cleanup);
const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const G=['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
const code='3017620422003'; // known EAN-13, no personal information
const digits=Array.from(code,Number);
assert.equal((10-digits.slice(0,12).reduce((s,d,i)=>s+d*(i%2?3:1),0)%10)%10,digits[12]);
const bits='101'+digits.slice(1,7).map((d,i)=>(parity[digits[0]][i]==='L'?L:G)[d]).join('')+'01010'+digits.slice(7).map(d=>L[d].replace(/[01]/g,v=>v==='1'?'0':'1')).join('')+'101';
const w=640,h=480,moduleWidth=5,x0=Math.floor((w-bits.length*moduleWidth)/2);
const Y=Buffer.alloc(w*h,255);
for(let y=100;y<380;y++)for(let i=0;i<bits.length;i++) if(bits[i]==='1')Y.fill(0,y*w+x0+i*moduleWidth,y*w+x0+(i+1)*moduleWidth);
const uv=Buffer.alloc(w*h/2,128),frame=Buffer.concat([Buffer.from('FRAME\n'),Y,uv]);
const videoPath=path.join(fixtureDir,'barcode.y4m');
const fd=fs.openSync(videoPath,'w');
try {fs.writeSync(fd,Buffer.from('YUV4MPEG2 W640 H480 F15:1 Ip A1:1 C420jpeg\n'));for(let i=0;i<30;i++)fs.writeSync(fd,frame)} finally {fs.closeSync(fd)}
const rate=48000, samples=rate*3, wav=Buffer.alloc(44+samples*2);
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);
for(let i=0;i<samples;i++) wav.writeInt16LE(Math.round(Math.sin(2*Math.PI*440*i/rate)*8000),44+i*2);
const audioPath=path.join(fixtureDir,'tone.wav');fs.writeFileSync(audioPath,wav);
const args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+videoPath,'--use-file-for-fake-audio-capture='+audioPath,'--autoplay-policy=no-user-gesture-required','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'];
const launch=()=>chromium.launch({...(process.env.CHLOE_CHROME?{executablePath:process.env.CHLOE_CHROME}:{}),args,headless:true});
const screenshot=async(page,name)=>{if(process.env.CHLOE_CERT_EVIDENCE)await page.screenshot({path:path.join(process.env.CHLOE_CERT_EVIDENCE,name)});};
module.exports={chromium,root,fixtureDir,cleanup,args,launch,screenshot};
