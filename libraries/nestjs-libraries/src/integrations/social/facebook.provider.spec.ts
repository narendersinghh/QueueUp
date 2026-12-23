import { describe, expect, it } from 'vitest';
import { FacebookProvider } from '@gitroom/nestjs-libraries/integrations/social/facebook.provider';

describe('Facebook media', () => {
  const image = { path: 'https://files.example.com/a.png' };
  const video = { path: 'https://files.example.com/a.mp4' };
  const check = (media: { path: string }[], settings = {}) =>
    new FacebookProvider().checkValidity([media], settings);

  it('takes images or one video, never both', async () => {
    expect(await check([image, image])).toBe(true);
    expect(await check([video])).toBe(true);
    expect(await check([])).toBe(true);
    expect(await check([video, image])).toContain('not both');
    expect(await check([image, video])).toContain('not both');
    expect(await check([video, image], { post_type: 'story' })).toBe(true);
  });
});
