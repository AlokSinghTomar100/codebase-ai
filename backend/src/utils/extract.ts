import fs from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import unzipper from 'unzipper';
import simpleGit from 'simple-git';
import { v4 as uuid } from 'uuid';
import { env } from '../config/env';
import { logger } from '../config/logger';

/**
 * Unique temp directory for a project's source files.
 */
export async function createWorkDir(): Promise<string> {
  const dir = path.join(env.UPLOAD_DIR, uuid());
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export async function cleanupWorkDir(dir: string): Promise<void> {
  try {
    await fs.rm(dir, { recursive: true, force: true });
  } catch (err) {
    logger.warn({ dir, err }, 'Failed to cleanup work dir');
  }
}

/**
 * Extract a ZIP file into a directory. Safely blocks path-traversal entries.
 */
export async function extractZip(zipPath: string, destDir: string): Promise<void> {
  const resolvedDest = path.resolve(destDir);
  await fs.mkdir(resolvedDest, { recursive: true });

  await new Promise<void>((resolve, reject) => {
    createReadStream(zipPath)
      .pipe(unzipper.Parse())
      .on('entry', async (entry) => {
        const entryPath = entry.path as string;
        const fullPath = path.resolve(resolvedDest, entryPath);

        // Path-traversal protection
        if (!fullPath.startsWith(resolvedDest + path.sep) && fullPath !== resolvedDest) {
          logger.warn({ entryPath }, 'Skipping path-traversal entry');
          entry.autodrain();
          return;
        }

        if (entry.type === 'Directory') {
          try {
            await fs.mkdir(fullPath, { recursive: true });
          } catch {
            /* ignore */
          }
          entry.autodrain();
          return;
        }

        try {
          await fs.mkdir(path.dirname(fullPath), { recursive: true });
          entry.pipe(require('fs').createWriteStream(fullPath));
        } catch (err) {
          logger.warn({ entryPath, err }, 'Failed to write zip entry');
          entry.autodrain();
        }
      })
      .on('close', resolve)
      .on('error', reject);
  });

  // If the zip had a single top-level directory, hoist its contents up.
  // e.g. my-repo-main/src/... → src/...
  await hoistSingleTopLevel(resolvedDest);
}

async function hoistSingleTopLevel(dir: string): Promise<void> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('__'));
  const files = entries.filter((e) => e.isFile());

  if (dirs.length === 1 && files.length === 0) {
    const inner = path.join(dir, dirs[0].name);
    const innerEntries = await fs.readdir(inner);
    for (const name of innerEntries) {
      await fs.rename(path.join(inner, name), path.join(dir, name));
    }
    await fs.rmdir(inner);
  }
}

/**
 * Clone a GitHub repo into the destination directory (shallow clone).
 */
export async function cloneGithubRepo(url: string, destDir: string, branch?: string): Promise<void> {
  const git = simpleGit();
  const args = ['--depth', '1'];
  if (branch) args.push('--branch', branch);
  await git.clone(url, destDir, args);

  // Remove .git to save space and avoid scanning it
  try {
    await fs.rm(path.join(destDir, '.git'), { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

/**
 * Validate a GitHub URL (accepts https://github.com/{owner}/{repo} forms).
 */
export function parseGithubUrl(url: string): { owner: string; repo: string; cloneUrl: string } | null {
  try {
    const u = new URL(url);
    if (!['github.com', 'www.github.com'].includes(u.hostname)) return null;
    const parts = u.pathname.replace(/^\/+|\.git$|\/+$/g, '').split('/');
    if (parts.length < 2) return null;
    const [owner, repo] = parts;
    return { owner, repo, cloneUrl: `https://github.com/${owner}/${repo}.git` };
  } catch {
    return null;
  }
}
