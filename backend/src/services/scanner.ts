import fs from 'fs/promises';
import path from 'path';
import {
  DEFAULT_IGNORE_PATTERNS,
  detectLanguage,
  detectFileType,
  detectLayer,
  isLikelyBinary,
  isSupportedFile,
  type Language,
  type Layer,
  type FileType,
} from '../utils/fileType';
import { env } from '../config/env';
import { logger } from '../config/logger';

export interface ScannedFile {
  absolutePath: string;
  relativePath: string;
  language: Language;
  fileType: FileType;
  layer: Layer;
  sizeBytes: number;
  content: string;
  lineCount: number;
}

export interface ScanOptions {
  rootDir: string;
  maxFiles?: number;
  maxFileSizeBytes?: number;
  extraIgnore?: string[];
}

/**
 * Recursively walk a directory and return all supported, readable source files.
 */
export async function scanDirectory(opts: ScanOptions): Promise<ScannedFile[]> {
  const maxFiles = opts.maxFiles ?? env.MAX_FILES_PER_PROJECT;
  const maxFileSize = opts.maxFileSizeBytes ?? 1024 * 1024; // 1 MB per file hard cap
  const ignore = new Set([...DEFAULT_IGNORE_PATTERNS, ...(opts.extraIgnore ?? [])]);

  const out: ScannedFile[] = [];
  const queue: string[] = [opts.rootDir];

  while (queue.length > 0) {
    if (out.length >= maxFiles) {
      logger.warn({ maxFiles }, 'Scanner hit max file limit, stopping');
      break;
    }

    const dir = queue.shift()!;
    let entries: Array<{ name: string; isDir: boolean }>;
    try {
      const dirents = await fs.readdir(dir, { withFileTypes: true });
      entries = dirents.map((d) => ({ name: d.name, isDir: d.isDirectory() }));
    } catch (err) {
      logger.warn({ dir, err }, 'Failed to read directory');
      continue;
    }

    for (const entry of entries) {
      if (ignore.has(entry.name)) continue;
      if (entry.name.startsWith('.') && entry.name !== '.env.example') continue;

      const fullPath = path.join(dir, entry.name);

      if (entry.isDir) {
        queue.push(fullPath);
        continue;
      }

      if (!isSupportedFile(fullPath)) continue;

      try {
        const stat = await fs.stat(fullPath);
        if (stat.size > maxFileSize) continue;
        if (stat.size === 0) continue;

        const buffer = await fs.readFile(fullPath);
        if (isLikelyBinary(buffer)) continue;

        const content = buffer.toString('utf-8');
        const relativePath = path.relative(opts.rootDir, fullPath);

        out.push({
          absolutePath: fullPath,
          relativePath,
          language: detectLanguage(relativePath),
          fileType: detectFileType(relativePath),
          layer: detectLayer(relativePath),
          sizeBytes: stat.size,
          content,
          lineCount: content.split('\n').length,
        });
      } catch (err) {
        logger.debug({ file: fullPath, err }, 'Skipping unreadable file');
      }
    }
  }

  logger.info({ rootDir: opts.rootDir, count: out.length }, 'Scan complete');
  return out;
}
