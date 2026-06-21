import fs from 'fs/promises';
import { createReadStream as fsCreateReadStream } from 'fs';
import path from 'path';
import { env } from '../config/env';

export type StorageBucket = 'uploads' | 'reports';

export function resolveStoragePath(bucket: StorageBucket, ...segments: string[]): string {
  return path.join(env.STORAGE_PATH, bucket, ...segments);
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function writeFile(bucket: StorageBucket, relativePath: string, data: Buffer): Promise<string> {
  const fullPath = resolveStoragePath(bucket, relativePath);
  await ensureDir(path.dirname(fullPath));
  await fs.writeFile(fullPath, data);
  return relativePath;
}

export async function readFile(bucket: StorageBucket, relativePath: string): Promise<Buffer> {
  const fullPath = resolveStoragePath(bucket, relativePath);
  return fs.readFile(fullPath);
}

export async function deleteFile(bucket: StorageBucket, relativePath: string): Promise<void> {
  const fullPath = resolveStoragePath(bucket, relativePath);
  await fs.unlink(fullPath);
}

export async function fileExists(bucket: StorageBucket, relativePath: string): Promise<boolean> {
  const fullPath = resolveStoragePath(bucket, relativePath);
  return fs.access(fullPath).then(() => true).catch(() => false);
}

// Returns a readable stream for efficient HTTP response streaming
export function createReadStream(bucket: StorageBucket, relativePath: string) {
  return fsCreateReadStream(resolveStoragePath(bucket, relativePath));
}
