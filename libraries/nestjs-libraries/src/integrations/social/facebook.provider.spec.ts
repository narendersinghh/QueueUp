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

describe('the day a daily value measures', () => {
  const day = (endTime: string) =>
    (new FacebookProvider() as any).measuredDay(endTime);

  it('is the day that ended at end_time', () => {
    // midnight in California, in winter and in summer
    expect(day('2026-12-24T08:00:00+0000')).toBe('2026-12-23');
    expect(day('2026-07-01T07:00:00+0000')).toBe('2026-06-30');
    // Threads: 08:00 in summer too
    expect(day('2026-07-12T08:00:00+0000')).toBe('2026-07-11');
    // other timezones and forms
    expect(day('2026-12-24T00:00:00+0000')).toBe('2026-12-23');
    expect(day('2026-12-24T00:00:00-0800')).toBe('2026-12-23');
    expect(day('2026-12-24T00:00:00+0530')).toBe('2026-12-23');
  });
});
