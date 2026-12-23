import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  LINKEDIN_VERSION,
  LinkedinProvider,
} from '@gitroom/nestjs-libraries/integrations/social/linkedin.provider';
import { LinkedinPageProvider } from '@gitroom/nestjs-libraries/integrations/social/linkedin.page.provider';

const DAY_LIMIT = JSON.stringify({
  message:
    'Resource level throttle APPLICATION_AND_MEMBER DAY limit for calls to this resource is reached.',
  status: 429,
  code: 'TOO_MANY_REQUESTS',
});

// answers every LinkedIn call and keeps what was sent
const stubFetch = (
  answer: (url: string) => Response = () =>
    new Response('{}', {
      status: 201,
      headers: { 'x-restli-id': 'urn:li:share:1' },
    })
) => {
  const calls: { url: string; options: any }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options: any) => {
      calls.push({ url, options });
      return answer(url);
    })
  );
  return calls;
};

const publish = async (provider: any, type: string, settings: any) => {
  const [{ pendingData }] = await provider.postPending(
    '123',
    'token',
    [{ id: 'post', message: 'Hello', media: [], settings }],
    { inBetweenSteps: false } as any,
    type
  );
  await provider.finalizePost(
    'token',
    { ...pendingData, attempting: true, confirmed: true },
    {} as any
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('LinkedIn posts', () => {
  it('sends a poll with the shared API version', async () => {
    const calls = stubFetch();
    await publish(new LinkedinProvider(), 'personal', {
      attachment: 'poll',
      poll_question: 'Tea or coffee?',
      poll_options: ['Tea', 'Coffee'],
      poll_duration: 'ONE_DAY',
      // a person can't target a post
      target_seniorities: ['3'],
    });
    const { url, options } = calls[calls.length - 1];
    const body = JSON.parse(options.body);
    expect(url).toBe('https://api.linkedin.com/rest/posts');
    expect(options.headers['LinkedIn-Version']).toBe(LINKEDIN_VERSION);
    expect(body.author).toBe('urn:li:person:123');
    expect(body.content).toEqual({
      poll: {
        question: 'Tea or coffee?',
        options: [{ text: 'Tea' }, { text: 'Coffee' }],
        settings: { duration: 'ONE_DAY' },
      },
    });
    expect(body.distribution.targetEntities).toEqual([]);
  });

  it("reads the card of a link from the page and targets a Page's post", async () => {
    const calls = stubFetch((url) =>
      url.startsWith('https://example.com')
        ? new Response(
            '<title>Tab</title><meta property="og:title" content="A page"><meta name="description" content="About it">'
          )
        : new Response('{}', {
            status: 201,
            headers: { 'x-restli-id': 'urn:li:share:1' },
          })
    );
    await publish(new LinkedinPageProvider(), 'company', {
      attachment: 'link',
      link_url: 'https://example.com/post',
      target_locations: '102713980, 103644278',
      target_functions: ['15'],
    });
    const body = JSON.parse(calls[calls.length - 1].options.body);
    expect(body.content).toEqual({
      article: {
        source: 'https://example.com/post',
        title: 'A page',
        description: 'About it',
      },
    });
    expect(body.distribution.targetEntities).toEqual([
      {
        geoLocations: ['urn:li:geo:102713980', 'urn:li:geo:103644278'],
        jobFunctions: ['urn:li:function:15'],
      },
    ]);
  });

  it("names the card after the site when the page can't be read", async () => {
    const calls = stubFetch((url) =>
      url.startsWith('https://example.com')
        ? new Response('<title>404 Not Found</title>', { status: 404 })
        : new Response('{}', {
            status: 201,
            headers: { 'x-restli-id': 'urn:li:share:1' },
          })
    );
    await publish(new LinkedinProvider(), 'personal', {
      attachment: 'link',
      link_url: 'https://example.com/gone',
    });
    const body = JSON.parse(calls[calls.length - 1].options.body);
    expect(body.content.article.title).toBe('example.com');
  });

  it('adds the alt text to one image and to several', () => {
    const provider = new LinkedinProvider() as any;
    expect(
      provider.buildPostContent({ mediaIds: ['a'], alts: ['A cat'] })
    ).toEqual({ content: { media: { id: 'a', altText: 'A cat' } } });
    expect(
      provider.buildPostContent({ mediaIds: ['a', 'b'], alts: ['', 'A dog'] })
    ).toEqual({
      content: {
        multiImage: { images: [{ id: 'a' }, { id: 'b', altText: 'A dog' }] },
      },
    });
    // a post that was already waiting before the update
    expect(provider.buildPostContent({ mediaIds: ['a'] })).toEqual({
      content: { media: { id: 'a' } },
    });
  });

  it('refuses media next to a poll', async () => {
    const provider = new LinkedinProvider();
    expect(
      await provider.checkValidity([[{ path: 'a.png' }]], {
        attachment: 'poll',
      })
    ).toContain('poll');
  });
});

describe('LinkedIn PDFs', () => {
  const pdf = { path: 'https://files.example.com/deck.pdf' };
  const image = { path: 'https://files.example.com/a.png' };

  it('takes one PDF and nothing next to it', async () => {
    const provider = new LinkedinProvider();
    const carousel = { post_as_images_carousel: true };
    expect(await provider.checkValidity([[pdf]], {})).toBe(true);
    expect(await provider.checkValidity([[pdf]], carousel)).toBe(true);
    expect(await provider.checkValidity([[pdf, image]], {})).toContain(
      'one PDF'
    );
    expect(
      await provider.checkValidity([[pdf]], { attachment: 'poll' })
    ).toContain('cannot have a poll');
    expect(await provider.checkValidity([[pdf], [image]], {})).toBe(
      'Comments can only contain text.'
    );
  });

  it('uploads the file untouched and posts it with its title', async () => {
    const calls = stubFetch((url) =>
      url.includes('action=initializeUpload')
        ? Response.json({
            value: {
              uploadUrl: 'https://upload.example.com/1',
              document: 'urn:li:document:1',
            },
          })
        : new Response('{}', {
            status: 201,
            headers: { 'x-restli-id': 'urn:li:share:1', etag: '1' },
          })
    );
    const provider = new LinkedinProvider() as any;
    provider.readOrFetch = async () => Buffer.from('%PDF-1.7 pages');
    const [{ pendingData }] = await provider.postPending(
      '123',
      'token',
      [
        {
          id: 'post',
          message: 'Hello',
          media: [pdf],
          settings: { carousel_name: 'Price list' },
        },
      ],
      { inBetweenSteps: false } as any,
      'personal'
    );
    expect(
      calls.some((p) => p.url.includes('/rest/documents?action=initialize'))
    ).toBe(true);
    const upload = calls.find((p) => p.url.includes('upload.example.com'))!;
    expect(Buffer.from(upload.options.body).toString()).toBe('%PDF-1.7 pages');
    expect(JSON.stringify(pendingData)).toContain('urn:li:document:1');
    expect(JSON.stringify(pendingData)).toContain('Price list');
  });
});

describe('LinkedIn daily limits', () => {
  it('stops at the daily limit without a retry', async () => {
    const calls = stubFetch(() => new Response(DAY_LIMIT, { status: 429 }));
    await expect(
      new LinkedinPageProvider().checkConnection({
        internalId: '1',
        token: 'limit',
      } as any)
    ).rejects.toThrow('daily limit');
    expect(calls).toHaveLength(1);
  });

  it('counts the calls of the app and of the busiest login', async () => {
    vi.stubEnv('LINKEDIN_PAGE_CLIENT_ID', 'counted-app');
    stubFetch(() => new Response('{}', { status: 200 }));
    const provider = new LinkedinPageProvider();
    for (const token of ['one', 'one', 'two']) {
      await provider.checkConnection({ internalId: '1', token } as any);
    }
    const usage = await provider.appUsage();
    expect(usage.map((p) => p.value)).toEqual(['3 of 500', '2 of 100']);
  });

  it('keeps a renewed login when the profile cannot be read', async () => {
    stubFetch((url) =>
      url.includes('oauth')
        ? new Response(
            JSON.stringify({
              access_token: 'new',
              expires_in: 5184000,
              refresh_token_expires_in: 1000,
            })
          )
        : new Response(DAY_LIMIT, { status: 429 })
    );
    expect(await new LinkedinPageProvider().refreshToken('old')).toMatchObject({
      accessToken: 'new',
      refreshToken: 'old',
      refreshExpiresIn: 1000,
    });
  });
});
