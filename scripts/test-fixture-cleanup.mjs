// Test-only fixture cleanup. The parent check runner owns an isolated temporary
// directory and deletes it after all child test processes exit. This matters
// on Windows, where SQLite native handles may remain locked during teardown.
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export async function cleanupFixture(directory) {
  const root = process.env.VG_CHECK_FIXTURE_ROOT;
  if (root && path.resolve(root) === path.resolve(tmpdir()) &&
      path.basename(root).startsWith('vertex-global-check-')) {
    const relative = path.relative(path.resolve(root), path.resolve(directory));
    // The runner may defer deletion only for its own descendants, never an
    // arbitrary external path or the root itself. It will fail if deletion fails.
    if (relative && relative !== '..' && !relative.startsWith('..' + path.sep) &&
        !path.isAbsolute(relative)) return;
  }
  // Standalone test runs still remove their own fixtures and report failures.
  await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
