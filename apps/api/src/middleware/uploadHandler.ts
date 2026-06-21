import multer, { FileFilterCallback } from 'multer';
import { mkdirSync } from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { Request } from 'express';
import { env } from '../config/env';
import { ALLOWED_MIME_TYPES } from '../config/constants';
import { ApiError } from './errorHandler';

// Created synchronously at module load — multer's destination callback is
// synchronous so the directory must already exist before the first upload.
const TMP_DIR = path.join(env.STORAGE_PATH, 'uploads', 'tmp');
mkdirSync(TMP_DIR, { recursive: true });

// Files are stored as <uuid>.<ext> — original name is preserved in DB only
const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, TMP_DIR);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

function fileFilter(_req: Request, file: Express.Multer.File, cb: FileFilterCallback): void {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(new ApiError(415, `File type not allowed: ${file.mimetype}`, 'UNSUPPORTED_MEDIA_TYPE'));
    return;
  }
  cb(null, true);
}

export const uploadHandler = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.MAX_FILE_SIZE_BYTES,
    files: env.MAX_FILES_PER_JOB,
  },
}).array('files', env.MAX_FILES_PER_JOB);
