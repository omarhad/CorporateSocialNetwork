import { BadRequestException, ServiceUnavailableException, PayloadTooLargeException } from '@nestjs/common';
import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';

const exec = promisify(execFile);
const MAX_PIXELS = 32_000_000;
const fail = (): never => { throw new BadRequestException('Fichier média invalide ou non pris en charge.'); };
function dimensions(w: number, h: number) {
  if (!w || !h || w * h > MAX_PIXELS) fail();
}
type Box = { name: string; start: number; end: number };
function boxes(b: Buffer, start = 0, end = b.length): Box[] {
  const result: Box[] = [];
  while (start < end) {
    if (start + 8 > end || result.length > 10000) fail();
    let size = b.readUInt32BE(start), header = 8;
    const name = b.toString('ascii', start + 4, start + 8);
    if (size === 1) {
      if (start + 16 > end) fail();
      const longSize = b.readBigUInt64BE(start + 8);
      size = Number(longSize); header = 16;
    } else if (size === 0) size = end - start;
    if (!Number.isSafeInteger(size) || size < header || start + size > end) fail();
    result.push({ name, start: start + header, end: start + size });
    start += size;
  }
  return result;
}
function mp4Duration(b: Buffer): number {
  const root = boxes(b);
  const moov = root.find(box => box.name === 'moov');
  if (!moov || !root.some(box => box.name === 'mdat' && box.end > box.start)) return fail();
  const children = boxes(b, moov.start, moov.end);
  const movie = children.find(box => box.name === 'mvhd');
  if (!movie) return fail();
  const durationFromHeader = (box: Box) => {
    const version = b[box.start];
    if (version !== 0 && version !== 1) return fail();
    const scaleOffset = box.start + (version === 1 ? 20 : 12);
    const durationOffset = scaleOffset + 4;
    if (durationOffset + (version === 1 ? 8 : 4) > box.end) return fail();
    const scale = b.readUInt32BE(scaleOffset);
    const duration = version === 1 ? Number(b.readBigUInt64BE(durationOffset)) : b.readUInt32BE(durationOffset);
    if (!scale || !duration || !Number.isSafeInteger(duration)) return fail();
    return duration / scale;
  };
  let duration = durationFromHeader(movie), video = false;
  for (const track of children.filter(box => box.name === 'trak')) {
    const mdia = boxes(b, track.start, track.end).find(box => box.name === 'mdia');
    if (!mdia) continue;
    const media = boxes(b, mdia.start, mdia.end);
    const handler = media.find(box => box.name === 'hdlr');
    const header = media.find(box => box.name === 'mdhd');
    if (!handler || handler.start + 12 > handler.end || !header) continue;
    if (b.toString('ascii', handler.start + 8, handler.start + 12) === 'vide') {
      video = true;
      duration = Math.max(duration, durationFromHeader(header));
    }
  }
  if (!video) return fail();
  return duration;
}
type Ebml = { id: number; start: number; end: number };
function vint(b: Buffer, pos: number, end: number, id: boolean) {
  let mask = 128, len = 1;
  while (len <= 8 && !(b[pos] & mask)) { mask >>>= 1; len++; }
  if (len > 8 || pos + len > end || (id && len > 4)) return fail();
  let num = id ? b[pos] : b[pos] & (mask - 1), unknown = !id && num === mask - 1;
  for (let i = 1; i < len; i++) {
    num = num * 256 + b[pos+i];
    unknown = unknown && b[pos+i] === 255;
  }
  if (!unknown && !Number.isSafeInteger(num)) return fail();
  return { num, len, unknown };
}
function ebml(b: Buffer, start: number, end: number): Ebml[] {
  const result: Ebml[] = [];
  while (start < end) {
    if (result.length > 20000) fail();
    const id = vint(b, start, end, true);
    const size = vint(b, start+id.len, end, false);
    const pos = start+id.len+size.len, stop = size.unknown ? end : pos+size.num;
    if (stop > end || stop < pos) fail();
    result.push({ id:id.num, start:pos, end:stop });
    start=stop;
  }
  return result;
}
function unsigned(b: Buffer, box: Ebml) {
  if (box.end-box.start > 6 || box.end===box.start) return fail();
  return b.readUIntBE(box.start, box.end-box.start);
}
function webmDuration(b: Buffer) {
  const root = ebml(b, 0, b.length);
  const header = root.find(box => box.id === 0x1a45dfa3), segment = root.find(box => box.id === 0x18538067);
  if (!header || !segment) return fail();
  const kind = ebml(b, header.start, header.end).find(box => box.id === 0x4282);
  if (!kind || b.toString('ascii', kind.start, kind.end) !== 'webm') return fail();
  const sections=ebml(b,segment.start,segment.end);
  const info=sections.find(box=>box.id===0x1549a966), tracks=sections.find(box=>box.id===0x1654ae6b);
  if (!info || !tracks || !sections.some(box=>box.id===0x1f43b675&&box.end>box.start)) return fail();
  const values=ebml(b,info.start,info.end);
  const scale=values.find(box=>box.id===0x2ad7b1);
  const duration=values.find(box=>box.id===0x4489);
  if (!duration) return fail();
  const len=duration.end-duration.start;
  const seconds=(len===4?b.readFloatBE(duration.start):len===8?b.readDoubleBE(duration.start):fail())*(scale?unsigned(b,scale):1_000_000)/1_000_000_000;
  const video=ebml(b,tracks.start,tracks.end).filter(box=>box.id===0xae).map(box=>ebml(b,box.start,box.end)).find(fields=>{
    const type=fields.find(box=>box.id===0x83);
    return type && unsigned(b,type)===1;
  });
  if (!video) return fail();
  return seconds;
}
export function videoMetadata(b: Buffer): { mimeType: string; duration: number } {
  const mp4=b.length>=16 && b.toString('ascii',4,8)==='ftyp';
  const webm=b.length>=16 && b.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
  if (!mp4&&!webm) return fail();
  const duration=mp4?mp4Duration(b):webmDuration(b);
  if (!Number.isFinite(duration)||duration<1||duration>60) throw new BadRequestException('La vidéo doit durer entre 1 et 60 secondes.');
  return {mimeType:mp4?'video/mp4':'video/webm',duration};
}
export function photoMetadata(b: Buffer): string {
  if (b.length<16) return fail();
  if (b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
    let pos=8, data=false, header=false, done=false;
    while(pos+12<=b.length){
      const size=b.readUInt32BE(pos), type=b.toString('ascii',pos+4,pos+8), end=pos+12+size;
      if(end>b.length) return fail();
      if(type==='IHDR'){if(size!==13 || pos!==8) return fail(); dimensions(b.readUInt32BE(pos+8),b.readUInt32BE(pos+12));header=true;}
      if(type==='IDAT'&&size>0)data=true;
      if(type==='IEND'&&size===0){done=end===b.length;break;}
      pos=end;
    }
    if(!header||!data||!done)return fail();return 'image/png';
  }
  if (b[0]===255&&b[1]===216&&b[2]===255) {
    if(b[b.length-2]!==255||b[b.length-1]!==217)return fail();
    let pos=2, header=false, scan=false;
    while(pos+4<=b.length){
      if(b[pos++]!==255)return fail();
      while(b[pos]===255)pos++;
      const marker=b[pos++];if(marker===217)break;if(marker===1||marker>=208&&marker<=215)continue;
      if(pos+2>b.length)return fail();
      const size=b.readUInt16BE(pos);
      if(size<2||pos+size>b.length)return fail();
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){
        if(size<8)return fail();dimensions(b.readUInt16BE(pos+5),b.readUInt16BE(pos+3));header=true;
      }
      if(marker===218){scan=pos+size<b.length-2;break;}
      pos+=size;
    }
    if(!header||!scan)return fail();return 'image/jpeg';
  }
  if (/^GIF8[79]a$/.test(b.toString('ascii',0,6))) {
    dimensions(b.readUInt16LE(6),b.readUInt16LE(8));
    let pos=13, frame=false;
    if(b[10]&128)pos+=3*(2**((b[10]&7)+1));
    const blocks=()=>{while(pos<b.length){const size=b[pos++];if(size===0)return;if(pos+size>b.length)fail();pos+=size;}fail();};
    while(pos<b.length){
      const marker=b[pos++];
      if(marker===0x3b&&frame&&pos===b.length)return 'image/gif';
      if(marker===0x21){if(pos>=b.length)return fail();pos++;blocks();continue;}
      if(marker!==0x2c||pos+9>b.length)return fail();
      dimensions(b.readUInt16LE(pos+4),b.readUInt16LE(pos+6));
      const flags=b[pos+8];pos+=9;if(flags&128)pos+=3*(2**((flags&7)+1));
      if(pos>=b.length||b[pos]<2||b[pos]>8)return fail();pos++;blocks();frame=true;
    }
    return fail();
  }
  if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'){
    if(b.readUInt32LE(4)+8!==b.length)return fail();
    let pos=12, picture=false;
    while(pos+8<=b.length){
      const type=b.toString('ascii',pos,pos+4), size=b.readUInt32LE(pos+4), data=pos+8,end=data+size;
      if(end>b.length)return fail();
      if(type==='VP8 '&&size>=10&&b[data+3]===0x9d&&b[data+4]===1&&b[data+5]===0x2a){dimensions(b.readUInt16LE(data+6)&0x3fff,b.readUInt16LE(data+8)&0x3fff);picture=true;}
      else if(type==='VP8L'&&size>=5&&b[data]===0x2f){const bits=b.readUInt32LE(data+1);dimensions((bits&0x3fff)+1,((bits>>>14)&0x3fff)+1);picture=true;}
      else if(type==='VP8X'&&size===10){dimensions(b.readUIntLE(data+4,3)+1,b.readUIntLE(data+7,3)+1);}
      else if(type==='ANMF'&&size>16){dimensions(b.readUIntLE(data+6,3)+1,b.readUIntLE(data+9,3)+1);picture=true;}
      pos=end+(size&1);
    }
    if(!picture||pos!==b.length)return fail();return 'image/webp';
  }
  return fail();
}
let active=0;
const formats:Record<string,string>={'video/mp4':'mov','video/webm':'matroska','image/png':'png_pipe','image/jpeg':'jpeg_pipe','image/gif':'gif','image/webp':'webp_pipe'};
/** Decode in a restricted subprocess. Missing decoder, truncated stream,
 * unexpected format or excessive decoded dimensions/time never reach storage. */
export async function decodeMedia(b:Buffer,mimeType:string){
  const demux=formats[mimeType];
  if(!demux)throw new BadRequestException('Format média invalide.');
  if(active>=2)throw new ServiceUnavailableException('Validation média occupée, réessayez.');
  if(process.env.NODE_ENV==='production'&&!process.env.FFMPEG_PATH)throw new ServiceUnavailableException('Décodeur système requis en production.');
  active++;
  let dir:string|undefined;
  try {
    let binary=process.env.FFMPEG_PATH;
    if(!binary){
      try{binary=require('ffmpeg-static') as string|null || undefined;}
      catch{throw new ServiceUnavailableException('Décodeur média indisponible.');}
    }
    if(!binary)throw new ServiceUnavailableException('Décodeur média indisponible.');
    dir=await fs.mkdtemp(join(tmpdir(),'atelier-media-'));
    const file=join(dir,'media');
    await fs.writeFile(file,b,{flag:'wx'});
    const movOptions=demux==='mov'?['-enable_drefs','0','-use_absolute_path','0']:[];
    const {stdout}=await exec(binary,['-nostdin','-v','error','-xerror','-threads','1','-filter_threads','1','-max_alloc','134217728','-max_pixels',String(MAX_PIXELS),'-protocol_whitelist','file,pipe','-f',demux,...movOptions,'-i',file,'-map','0:v:0','-an','-progress','pipe:1','-nostats','-f','null','-'],{timeout:20_000,maxBuffer:256*1024,windowsHide:true});
    const frames=(stdout.match(/^frame=\d+/gm)??[]).map(line=>Number(line.split('=')[1]));
    if(!frames.some(value=>value>0))throw new BadRequestException('Le média ne contient aucune image décodable.');
    if(mimeType.startsWith('video/')){
      const times=(stdout.match(/^out_time_us=\d+/gm)??[]).map(line=>Number(line.split('=')[1])/1_000_000);
      const duration=Math.max(0,...times);
      if(duration<0.9||duration>60.05)throw new BadRequestException('Durée vidéo décodée invalide.');
    }
  } catch(error){
    if(error instanceof ServiceUnavailableException||error instanceof BadRequestException)throw error;
    if((error as NodeJS.ErrnoException).code==='ENOENT')throw new ServiceUnavailableException('Décodeur média indisponible.');
    throw new BadRequestException('Le média ne peut pas être décodé.');
  } finally{
    try{if(dir)await fs.rm(dir,{recursive:true,force:true});}
    finally{active--;}
  }
}
export async function validatePhotoUpload(buffer:Buffer,maxBytes=5*1024*1024){
  if(!Buffer.isBuffer(buffer)||buffer.length===0)throw new BadRequestException('Photo requise.');
  if(buffer.length>maxBytes)throw new PayloadTooLargeException('Photo trop volumineuse.');
  const mimeType=photoMetadata(buffer);
  await decodeMedia(buffer,mimeType);
  return mimeType;
}
export async function validateVideoUpload(buffer:Buffer,maxBytes=15*1024*1024){
  if(!Buffer.isBuffer(buffer)||buffer.length===0)throw new BadRequestException('Vidéo requise.');
  if(buffer.length>maxBytes)throw new PayloadTooLargeException('Vidéo trop volumineuse.');
  const metadata=videoMetadata(buffer);
  await decodeMedia(buffer,metadata.mimeType);
  return metadata;
}