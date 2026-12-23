import { Readable } from 'stream';
import { Request } from 'express';
import { PayloadTooLargeException } from '@nestjs/common';
import { boundedPhotoStorage } from './photo-storage';
import { assertPostPhotoQuota, MAX_POST_TOTAL_BYTES, MAX_POST_PHOTO_BYTES } from './post-limits';

describe('aggregate publication photo limit', () => {
  it('rejects a second file when total bytes exceed the request budget', async () => {
    const storage = boundedPhotoStorage(5);
    const req = {} as Request;
    const upload = (length: number) => new Promise<Partial<Express.Multer.File>>((resolve, reject) => {
      const file = { stream: Readable.from([Buffer.alloc(length)]) } as Express.Multer.File;
      storage._handleFile(req, file, (error, info) => error ? reject(error) : resolve(info ?? {}));
    });
    expect((await upload(3)).size).toBe(3);
    await expect(upload(3)).rejects.toBeInstanceOf(PayloadTooLargeException);
  });
});
describe('persisted publication quota',()=>{
 it('permits 25 entries and exactly 50 MiB, rejects 26 and cumulative byte excess',()=>{
  expect(()=>assertPostPhotoQuota(24,BigInt(0),[],[MAX_POST_PHOTO_BYTES])).not.toThrow();
  expect(()=>assertPostPhotoQuota(25,BigInt(0),[],[1])).toThrow('25 photos');
  expect(()=>assertPostPhotoQuota(0,BigInt(0),[],Array(10).fill(MAX_POST_PHOTO_BYTES))).not.toThrow();
  expect(()=>assertPostPhotoQuota(0,BigInt(0),[],Array(11).fill(MAX_POST_PHOTO_BYTES))).toThrow('50 Mio');
  expect(()=>assertPostPhotoQuota(9,BigInt(MAX_POST_TOTAL_BYTES-MAX_POST_PHOTO_BYTES),[],[MAX_POST_PHOTO_BYTES])).not.toThrow();
  expect(()=>assertPostPhotoQuota(10,BigInt(MAX_POST_TOTAL_BYTES),[],[1])).toThrow('50 Mio');
  expect(()=>assertPostPhotoQuota(0,BigInt(0),[],[MAX_POST_PHOTO_BYTES+1])).toThrow('5 Mio');
 });
});