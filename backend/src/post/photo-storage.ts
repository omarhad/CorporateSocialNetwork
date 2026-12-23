import { PayloadTooLargeException } from '@nestjs/common';
import { Request } from 'express';
import { StorageEngine } from 'multer';
import { MAX_POST_TOTAL_BYTES } from './post-limits';

// Bound aggregate buffered bytes across the multipart request before decoding.
// Multer also enforces a separate per-file and file-count limit.
export function boundedPhotoStorage(maxBytes = MAX_POST_TOTAL_BYTES): StorageEngine {
  const totals = new WeakMap<Request, number>();
  return {
    _handleFile(req, file, done) {
      let chunks: Buffer[] = [];
      let size = 0;
      let completed = false;
      const finish = (error?: Error, info?: Partial<Express.Multer.File>) => {
        if (completed) return;
        completed = true;
        file.stream.removeListener('data', onData);
        file.stream.removeListener('end', onEnd);
        file.stream.removeListener('error', onError);
        file.stream.removeListener('close', onClose);
        chunks = [];
        done(error, info);
      };
      const onData = (chunk: Buffer) => {
        const total = (totals.get(req) ?? 0) + chunk.length;
        totals.set(req, total);
        if (total > maxBytes) {
          finish(new PayloadTooLargeException('50 Mo maximum par publication.'));
          file.stream.resume();
          return;
        }
        chunks.push(chunk);
        size += chunk.length;
      };
      const onEnd = () => finish(undefined, { buffer: Buffer.concat(chunks, size), size });
      const onError = (error: Error) => finish(error);
      const onClose = () => finish(new Error('Upload stream closed prematurely'));
      file.stream.on('data', onData);
      file.stream.once('end', onEnd);
      file.stream.once('error', onError);
      file.stream.once('close', onClose);
    },
    _removeFile(_req, file, done) {
      delete (file as Partial<Express.Multer.File>).buffer;
      done(null);
    },
  };
}