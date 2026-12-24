import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));

/** Multi-arch index digest (pgsty/silo, fixes CVE-2026-156782). Compose and the restore drill must match. */
const OBJECT_STORAGE_IMAGE =
  'pgsty/silo@sha256:e4c99e238f95c277084ff4ea3d1767cda5cd53739d1405d86f5bb6cfa5022d8f';

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('object storage image pin', () => {
  it('uses one digest in Compose and the restore drill', () => {
    const ci = read('.github/workflows/ci.yml');
    const compose = read('docker-compose.yml');
    const drill = read('scripts/verify-restore-drill.sh');

    expect(ci).not.toContain(':latest');
    expect(ci).not.toMatch(/minio\/m(?:inio|c):/);
    expect(compose).not.toMatch(/minio\/m(?:inio|c):/);
    expect(drill).not.toMatch(/minio\/m(?:inio|c):/);

    expect(compose.match(new RegExp(OBJECT_STORAGE_IMAGE, 'g'))).toHaveLength(3);
    expect(drill).toContain(OBJECT_STORAGE_IMAGE);
  });
});
