import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

export const MAX_POST_PHOTOS = 25;
export const MAX_POST_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_POST_TOTAL_BYTES = 50 * 1024 * 1024;
/** Enforce the persisted + incoming quota. Legacy demo URL references count
 * toward number of images; only uploaded bytes consume the database byte quota. */
export function assertPostPhotoQuota(existingCount:number,existingBytes:bigint,urls:readonly string[],sizes:readonly number[]){
  if(existingCount+urls.length+sizes.length>MAX_POST_PHOTOS)throw new BadRequestException('25 photos maximum.');
  if(sizes.some(size=>!Number.isSafeInteger(size)||size<=0||size>MAX_POST_PHOTO_BYTES))
    throw new PayloadTooLargeException('5 Mio maximum par photo.');
  const next=existingBytes+sizes.reduce((total,size)=>total+BigInt(size),BigInt(0));
  if(next>BigInt(MAX_POST_TOTAL_BYTES))throw new PayloadTooLargeException('50 Mio maximum cumulés par publication.');
}