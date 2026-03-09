import multer from 'multer';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { ValidationError } from '../utils/errors';
import { Request } from 'express';

dotenv.config();

const uploadDir = process.env.UPLOAD_DIR ?? './uploads';
const maxFileSizeMB = parseInt(process.env.MAX_FILE_SIZE_MB ?? '10', 10);

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${uniqueSuffix}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/heic', 'image/heif'];
const allowedExtensions = ['.jpg', '.jpeg', '.png', '.heic', '.heif'];

function fileFilter(
  _req: Request,
  file: Express.Multer.File,
  cb: multer.FileFilterCallback
): void {
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedMimeTypes.includes(file.mimetype) || allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new ValidationError(`Niedozwolony typ pliku: ${file.mimetype}. Dozwolone: jpg, png, heic`));
  }
}

export const uploadMiddleware = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: maxFileSizeMB * 1024 * 1024,
  },
});
