
import { BadRequestException } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import { photoMetadata, videoMetadata, decodeMedia } from './media-validation';

function box(type:string, payload:Buffer) {
  const size=Buffer.alloc(4);size.writeUInt32BE(payload.length+8);
  return Buffer.concat([size,Buffer.from(type),payload]);
}
function mp4WithDuration(sec:number) {
  const hdr=Buffer.alloc(20);hdr.writeUInt32BE(1000,12);hdr.writeUInt32BE(sec*1000,16);
  const handler=Buffer.alloc(12);handler.write('vide',8,'ascii');
  return Buffer.concat([box('ftyp',Buffer.from('isom0000')),box('moov',Buffer.concat([
    box('mvhd',hdr),box('trak',box('mdia',Buffer.concat([box('mdhd',hdr),box('hdlr',handler)]))),
  ])),box('mdat',Buffer.from('test-data'))]);
}
describe('Media validation', () => {
  it('rejects truncated images and signature-only video uploads', () => {
    expect(()=>photoMetadata(Buffer.from([0xff,0xd8,0xff]))).toThrow(BadRequestException);
    expect(()=>videoMetadata(Buffer.concat([Buffer.alloc(4),Buffer.from('ftyp'),Buffer.alloc(14)]))).toThrow(BadRequestException);
  });
  it('recognises the actual bundled Atelier JPEG', () => {
    expect(photoMetadata(readFileSync(join(__dirname,'../../../frontend/public/atelier-assets/atelier.jpg')))).toBe('image/jpeg');
  });
  it('decodes an actual image and rejects a fabricated video passing metadata', async () => {
    const jpg=readFileSync(join(__dirname,'../../../frontend/public/atelier-assets/atelier.jpg'));
    await expect(decodeMedia(jpg,photoMetadata(jpg))).resolves.toBeUndefined();
    await expect(decodeMedia(mp4WithDuration(15),'video/mp4')).rejects.toThrow(BadRequestException);
  },25000);
  it('checks video container duration instead of trusting browser input', () => {
    expect(videoMetadata(mp4WithDuration(15))).toEqual({mimeType:'video/mp4',duration:15});
    expect(()=>videoMetadata(mp4WithDuration(61))).toThrow(BadRequestException);
    expect(()=>videoMetadata(mp4WithDuration(0))).toThrow(BadRequestException);
  });
});
