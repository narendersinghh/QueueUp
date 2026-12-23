import { describe, expect, it, vi } from 'vitest';
import { CloudflareStorage } from '@gitroom/nestjs-libraries/upload/cloudflare.storage';
import { LocalStorage } from '@gitroom/nestjs-libraries/upload/local.storage';

describe('Files of our own storage', () => {
  it('local: only what is in the upload folder', () => {
    vi.stubEnv('FRONTEND_URL', 'https://app.example.com');
    const storage = new LocalStorage('/var/uploads');
    const own = 'https://app.example.com/uploads';
    expect(storage.isStored(`${own}/2026/01/01/a.png`)).toBe(true);
    for (const path of [
      `${own}/../../etc/passwd`,
      `${own}-old/a.png`,
      'https://else.com/uploads/2026/01/01/a.png',
      '/etc/passwd',
      '',
    ]) {
      expect([path, storage.isStored(path)]).toEqual([path, false]);
    }
    vi.unstubAllEnvs();
  });

  it('cloudflare: only a file of the bucket, by its full address', () => {
    const storage = new CloudflareStorage(
      'account',
      'key',
      'secret',
      'auto',
      'bucket',
      'https://cdn.example.com'
    );
    expect(storage.isStored('https://cdn.example.com/AbCdEfGhIj.png')).toBe(
      true
    );
    for (const path of [
      'https://else.com/AbCdEfGhIj.png',
      'https://cdn.example.com/folder/AbCdEfGhIj.png',
      'https://cdn.example.com/',
      'AbCdEfGhIj.png',
    ]) {
      expect([path, storage.isStored(path)]).toEqual([path, false]);
    }
  });
});
