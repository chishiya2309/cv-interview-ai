import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_ROOT = path.resolve(__dirname, '..', '..', 'uploads');

function isInsideUploadsRoot(targetPath) {
  const resolved = path.resolve(targetPath);
  return resolved === UPLOADS_ROOT || resolved.startsWith(`${UPLOADS_ROOT}${path.sep}`);
}

/**
 * Safely deletes any disk artifacts associated with a user inside server/uploads/<userId>
 * (idempotent & path-traversal protected; CV PDFs are processed RAM-only by design,
 * so this acts as a defense-in-depth erasure guarantee).
 */
export async function purgeUserStorageArtifacts(userId) {
  const safeId = String(userId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return { filesDeleted: 0 };

  const userDir = path.resolve(UPLOADS_ROOT, safeId);
  if (!isInsideUploadsRoot(userDir) || userDir === UPLOADS_ROOT) {
    return { filesDeleted: 0 };
  }

  try {
    const entries = await fs.readdir(userDir);
    await fs.rm(userDir, { recursive: true, force: true });
    return { filesDeleted: entries.length };
  } catch (err) {
    if (err?.code === 'ENOENT') {
      return { filesDeleted: 0 };
    }
    throw err;
  }
}

export async function countUserStorageArtifacts(userId) {
  const safeId = String(userId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return 0;

  const userDir = path.resolve(UPLOADS_ROOT, safeId);
  if (!isInsideUploadsRoot(userDir) || userDir === UPLOADS_ROOT) {
    return 0;
  }

  try {
    const entries = await fs.readdir(userDir);
    return entries.length;
  } catch {
    return 0;
  }
}
