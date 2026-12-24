import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { DIRECT_VIDEO_BYTES } from './private-reel-staging-upload.js';

const TYPES = Object.freeze({
  'video/mp4': { extension: 'mp4', demuxer: 'mov' },
  'video/quicktime': { extension: 'mov', demuxer: 'mov' },
  'video/webm': { extension: 'webm', demuxer: 'matroska' },
});
const sourceName = /^raw-([a-f0-9]{32})\.(mp4|mov|webm)$/;
const readyName = /^rendition-([a-f0-9]{32})-[a-f0-9]{32}\.mp4$/;
const versioned = (v) => typeof v === 'string' && v.length > 0 && v.length <= 200 && !/[\x00-\x1f\x7f]/.test(v);
const fail = () => new Error('The source video could not be safely processed.');
const MP4 = Buffer.from('ftyp');
const EBML = Buffer.from([0x1a,0x45,0xdf,0xa3]);

function run(program, args, { cwd, signal }) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(fail());
    // The native media tools receive no credential environment or shell.
    const child = spawn(program, args, {
      cwd, shell: false, stdio: ['ignore','pipe','pipe'],
      env: { PATH: '/usr/bin:/bin', HOME: cwd, TMPDIR: cwd, LC_ALL: 'C' },
    });
    let output = [];
    let bytes = 0;
    let over = false;
    const kill = () => child.kill('SIGKILL');
    signal.addEventListener('abort', kill, { once: true });
    const drain = (chunk, keep) => {
      bytes += chunk.length;
      if (bytes > 128 * 1024) { over = true; kill(); }
      else if (keep) output.push(chunk);
    };
    child.stdout.on('data', chunk => drain(chunk,true));
    child.stderr.on('data', chunk => drain(chunk,false));
    child.once('error', () => {
      signal.removeEventListener('abort', kill);
      reject(fail());
    });
    child.once('close', (code) => {
      signal.removeEventListener('abort', kill);
      if (code !== 0 || over || signal.aborted) reject(fail());
      else resolve(Buffer.concat(output).toString('utf8'));
    });
  });
}

function bounded(work, signal) {
  if (signal.aborted) return Promise.reject(fail());
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(fail());
    signal.addEventListener('abort',abort,{once:true});
    Promise.resolve().then(work).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
  });
}

function inputArgs(kind, file) {
  return [
    '-protocol_whitelist','file', '-max_alloc','67108864', '-analyzeduration','2000000', '-probesize','1000000',
    '-f',kind.demuxer,
    ...(kind.demuxer==='mov' ? ['-enable_drefs','0','-use_absolute_path','0'] : []),
    '-i',file,
  ];
}

async function inspect(ffprobe, kind, file, options) {
  const output = await run(ffprobe, [
    '-hide_banner','-v','error','-threads','1', ...inputArgs(kind,file), '-show_entries','stream=codec_name,codec_type,width,height,avg_frame_rate:format=duration',
    '-of','json',
  ],options);
  const data=JSON.parse(output);
  const video=data.streams?.filter(s=>s.codec_type==='video')||[];
  const audio=data.streams?.filter(s=>s.codec_type==='audio')||[];
  const duration=Number(data.format?.duration);
  const stream=video[0]||{};
  const [num,den]=String(stream.avg_frame_rate||'').split('/').map(Number);
  if(video.length!==1 || audio.length>1 || !Number.isInteger(stream.width) || !Number.isInteger(stream.height) ||
    stream.width<16 || stream.height<16 || stream.width>3840 || stream.height>3840 || stream.width*stream.height>8294400 ||
    (Number.isFinite(num/den) && num/den>120) || !Number.isFinite(duration) || duration<0.4 || duration>180) throw fail();
  return { duration, width:stream.width,height:stream.height, codec:stream.codec_name };
}

async function saveConditional(remote, expected, file, signal) {
  if (remote?.version !== expected.ifMatch || remote?.bytes !== expected.bytes || !remote.body) {
    if (typeof remote?.body?.cancel === 'function') await remote.body.cancel().catch(()=>{});
    else remote?.body?.destroy?.();
    throw fail();
  }
  let seen=0;
  let header=Buffer.alloc(0);
  await pipeline(remote.body, async function* (stream) {
    for await (const chunk of stream) {
      const data=Buffer.from(chunk);
      seen+=data.length;
      if (seen>expected.bytes) throw fail();
      if (header.length<12) header=Buffer.concat([header,data.subarray(0,12-header.length)]);
      yield data;
    }
  }, createWriteStream(file,{flags:'wx',mode:0o600}), {signal});
  const kind=TYPES[expected.type];
  if(seen!==expected.bytes || header.length<12 ||
    !(kind.demuxer==='mov' ? header.subarray(4,8).equals(MP4) : header.subarray(0,4).equals(EBML))) throw fail();
}

// A production store must enforce If-Match at read time and create-only writes
// at storage, not just echo these options back in its result. This adapter is not
// mounted in an API or started by the worker by default.
export function createPrivateVideoFfmpeg({
  storage,
  ffmpeg,
  ffprobe,
  workspaceRoot=tmpdir(),
  durationLimitMs=120000,
}={}) {
  if (!storage || !path.isAbsolute(ffmpeg||'') || !path.isAbsolute(ffprobe||'')) return null;
  if (!Number.isSafeInteger(durationLimitMs) || durationLimitMs<1000 || durationLimitMs>120000) throw fail();
  return {
    async render({ source, destination, renew }) {
      const sourceMatch=sourceName.exec(source?.key||'');
      const outputMatch=readyName.exec(destination?.key||'');
      const format=Object.hasOwn(TYPES,source?.type) ? TYPES[source.type] : null;
      if(!sourceMatch||!outputMatch||sourceMatch[1]!==outputMatch[1]||!format||sourceMatch[2]!==format.extension||
        !versioned(source.ifMatch)||!Number.isSafeInteger(source.bytes)||source.bytes<16||source.bytes>DIRECT_VIDEO_BYTES||
        destination.contentType!=='video/mp4'||destination.upsert!==false||typeof renew!=='function') throw fail();
      const work=await mkdtemp(path.join(workspaceRoot,'chloe-private-'));
      const signal=AbortSignal.timeout(durationLimitMs);
      const opts={cwd:work,signal};
      const input=path.join(work,'source.'+format.extension), output=path.join(work,'rendition.mp4');
      try {
        const checkLease=async()=>{if(!await bounded(renew,signal))throw fail();};
        await checkLease();
        const remote=await bounded(()=>storage.readSource(source.key,{ ifMatch:source.ifMatch,maxBytes:source.bytes,signal }),signal);
        await saveConditional(remote,source,input,signal);
        const before=await inspect(ffprobe,format,input,opts);
        await checkLease();
        await run(ffmpeg,[
          '-nostdin','-y','-v','error','-timelimit','45','-filter_threads','1',
          '-threads','1',...inputArgs(format,input),'-map','0:v:0','-map','0:a:0?',
          '-map_metadata','-1','-map_chapters','-1','-sn','-dn','-t','180','-r','30',
          '-vf','scale=w=720:h=720:force_original_aspect_ratio=decrease:force_divisible_by=2',
          '-pix_fmt','yuv420p','-c:v','libx264','-threads:v','1','-preset','veryfast','-crf','25',
          '-c:a','aac','-ac','2','-b:a','96k','-movflags','+faststart','-fs',String(DIRECT_VIDEO_BYTES+1),'-f','mp4',output,
        ],opts);
        const info=await stat(output);
        if(!info.isFile()||info.size<16||info.size>DIRECT_VIDEO_BYTES)throw fail();
        const after=await inspect(ffprobe,TYPES['video/mp4'],output,opts);
        if(after.codec!=='h264'||after.width>720||after.height>720||
           Math.abs(before.duration-after.duration)>Math.max(0.30,before.duration*0.03)) throw fail();
        await checkLease();
        const content=await readFile(output,{signal});
        if(content.length!==info.size)throw fail();
        const put=await bounded(()=>storage.putRendition(destination.key,{
          content, contentType:'video/mp4', ifNoneMatch:'*', signal,
        }),signal);
        if(!versioned(put?.version)) throw fail();
        return { key:destination.key, sourceVersion:source.ifMatch, sourceValidated:true,
          duration:after.duration, type:'video/mp4', bytes:content.length, version:put.version };
      } finally {
        await rm(work,{recursive:true,force:true}).catch(()=>{});
      }
    },
  };
}
