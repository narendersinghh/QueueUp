import { describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { get: vi.fn(), set: vi.fn(), del: vi.fn() },
}));
vi.mock('@gitroom/nestjs-libraries/chat/mastra.store', () => ({
  pStore: undefined,
}));

import dayjs from 'dayjs';
import { RequestContext } from '@mastra/core/di';
import { setAiConnections } from '@gitroom/nestjs-libraries/openai/ai.connection';
import { ClientBrandTool } from '@gitroom/nestjs-libraries/chat/tools/client.brand.tool';
import { LoadToolsService } from '@gitroom/nestjs-libraries/chat/load.tools.service';

const services = {
  getLinkableSocialsIntegrations: () => ['bluesky'],
  getAllVideos: () => [],
};
const service = new LoadToolsService({
  get: (tool: any) => new tool(services, services),
} as any);
const creativeTools = [
  'creativeClientsTool',
  'creativeListTool',
  'creativeSubmitTool',
];

describe('the tools of the assistant', () => {
  it('has nothing to post with for a designer or content creator', async () => {
    const requestContext = new RequestContext<any>();
    requestContext.set('creativeViewer', { creativeOnly: true });
    const agent = await service.agent();
    const tools = await agent.listTools({ requestContext });
    // a new tool is only theirs when it is added here on purpose
    expect(Object.keys(tools).sort()).toEqual([
      ...creativeTools,
      'designImageTool',
      'designStatusTool',
      'generateImageTool',
      'openJobs',
    ]);
    expect(await agent.getInstructions({ requestContext })).toContain(
      'can not publish'
    );
  });

  it('has the tools of Canva only for someone who connected it', async () => {
    const agent = await service.agent();
    const canva = ['canvaSearchTool', 'canvaCreateTool', 'canvaMediaTool'];
    for (const viewer of [undefined, { creativeOnly: true }]) {
      const requestContext = new RequestContext<any>();
      requestContext.set('creativeViewer', viewer);
      requestContext.set('connections', ['canva']);
      expect(Object.keys(await agent.listTools({ requestContext }))).toEqual(
        expect.arrayContaining(canva)
      );
    }
    for (const names of [
      Object.keys(await agent.listTools()),
      service.coreToolNames(),
    ]) {
      expect(names.filter((p) => canva.includes(p))).toEqual([]);
    }
  });

  it('keeps the tools of everyone else, also over MCP', async () => {
    const tools = Object.keys(await (await service.agent()).listTools());
    expect(tools).toContain('integrationSchedulePostTool');
    expect(tools).toContain('generateImageTool');
    for (const all of [
      tools,
      service.coreToolNames(),
      Object.keys(await service.loadTools(true)),
    ]) {
      expect(all).not.toEqual(expect.arrayContaining([creativeTools[0]]));
      expect(all.filter((p) => creativeTools.includes(p))).toEqual([]);
    }
  });

  it('saves the brand of a client only for an admin, and only what was sent', async () => {
    const saved = {
      logo: { id: 'logo', path: 'logo.png' },
      colors: ['#000000'],
      headingFont: 'Lora',
      textFont: null as string | null,
      fonts: [] as { family: string }[],
      defaultFonts: ['Lora', 'Archivo'],
    };
    const designs = {
      getBrand: vi.fn(async () => saved),
      updateBrand: vi.fn(async () => saved),
    };
    const creatives = {
      agentViewer: vi.fn(async () => 'viewer'),
      updateClient: vi.fn(async () => ({ name: 'Acme' })),
    };
    const tool: any = new ClientBrandTool(
      creatives as any,
      designs as any
    ).run();
    const save = (memberRole: string | undefined, input: object) => {
      const requestContext = new RequestContext<any>();
      requestContext.set(
        'organization',
        JSON.stringify({ id: 'org', memberRole })
      );
      return tool.execute({ group: 'client', ...input }, { requestContext });
    };
    for (const role of ['USER', undefined]) {
      expect((await save(role, { about: 'x' })).output.errors).toContain(
        'Only an admin'
      );
    }
    expect(creatives.updateClient).not.toHaveBeenCalled();

    expect((await save('ADMIN', { about: 'Solar' })).output.name).toBe('Acme');
    expect(designs.updateBrand).not.toHaveBeenCalled();
    await save('ADMIN', { textFont: 'Archivo' });
    expect(designs.updateBrand).toHaveBeenCalledWith('viewer', 'client', {
      logoId: 'logo',
      colors: ['#000000'],
      headingFont: 'Lora',
      textFont: 'Archivo',
    });
    await save('ADMIN', { logoDark: 'white' });
    expect(designs.updateBrand).toHaveBeenLastCalledWith(
      'viewer',
      'client',
      expect.objectContaining({ logoId: 'logo', logoDarkId: 'white' })
    );
    // not in the chat of the app, where members without the role are too
    expect(service.coreToolNames()).not.toContain('clientBrandTool');
    expect(Object.keys(await service.loadTools(true))).toContain(
      'clientBrandTool'
    );
  });

  it('starts every request the same, or the AI service charges it in full', async () => {
    const agent = await service.agent();
    const now = vi.spyOn(Date, 'now');
    for (const viewer of [undefined, { creativeOnly: true }]) {
      const requestContext = new RequestContext<any>();
      requestContext.set('creativeViewer', viewer);
      const at = async (time: string) => {
        now.mockReturnValue(dayjs(time).valueOf());
        return agent.getInstructions({ requestContext });
      };
      expect(await at('2026-12-24T10:00:01Z')).toBe(
        await at('2026-12-24T10:07:42Z')
      );
    }
    now.mockRestore();
    // nothing is added to it for a memory that nobody uses
    expect(Object.keys(await agent.listTools())).not.toContain(
      'updateWorkingMemory'
    );
  });

  it('only has the tools for content until it opens a job', async () => {
    const agent: any = await service.agent();
    const tools = await agent.listTools();
    const [{ processInputStep }] = await agent.listConfiguredInputProcessors();
    const active = (...calls: [string, object?][]) =>
      processInputStep({
        tools: { ...tools, manualPosting: {} },
        messages: [
          {
            content: {
              parts: calls.map(([toolName, args]) => ({
                type: 'tool-invocation',
                toolInvocation: { toolName, args },
              })),
            },
          },
        ],
      }).activeTools.sort();
    const content = [
      'designImageTool',
      'designStatusTool',
      'generateImageTool',
      'integrationList',
      'manualPosting',
      'mediaListTool',
      'openJobs',
    ];
    // a new tool costs tokens with every message, it needs a job
    expect(active()).toEqual(content);
    expect(active(['openJobs', { jobs: ['schedule'] }])).toEqual(
      expect.arrayContaining([
        ...content,
        'integrationSchedulePostTool',
        'integrationSchema',
      ])
    );
    // still there after a tool of the job was used
    expect(active(['postsListTool'])).toContain('deletePostTool');
    expect(active(['postsListTool'])).not.toContain('postAnalyticsTool');
  });

  it('knows the client and the channels', async () => {
    const agent = await service.agent();
    const requestContext = new RequestContext<any>();
    requestContext.set('brief', 'Client: Acme');
    expect(await agent.getInstructions({ requestContext })).toContain(
      'Client: Acme'
    );
    expect(await agent.getInstructions()).toContain('No channels are chosen');
  });

  it('gives the assistant less than the page', async () => {
    const tools: any = await (await service.agent()).listTools();
    const post = {
      id: 'post',
      publishDate: '2026-12-24T10:00:00',
      state: 'QUEUE',
      error: null,
      note: null,
      content: `<p>${'long '.repeat(100)}</p>`,
      settings: { a: 1 },
      integrationId: 'channel',
      integrationName: 'Acme',
      platform: 'x',
      integrationPicture: 'https://picture',
    };
    const list = (length: number) =>
      tools.postsListTool.toModelOutput({
        output: { posts: Array.from({ length }, () => post), total: length },
      }).value.posts[0];
    expect(list(1)).toMatchObject({ id: 'post', settings: { a: 1 } });
    expect(list(20)).not.toHaveProperty('settings');
    expect(list(20).text.length).toBeLessThan(170);
    expect(JSON.stringify(list(1))).not.toContain('https://picture');

    const data = Array.from({ length: 30 }, (_, i) => ({
      total: String(i === 9 ? 500 : i),
      date: `day ${i}`,
    }));
    const [metric] = tools.integrationAnalyticsTool.toModelOutput({
      output: { analytics: [{ label: 'Views', total: '900', data }] },
    }).value.analytics;
    expect(metric).toMatchObject({
      label: 'Views',
      total: '900',
      days: 30,
      highest: { total: '500', date: 'day 9' },
    });
    expect(metric).not.toHaveProperty('data');
  });

  it('asks Claude to remember the start of a chat', async () => {
    const agent = await service.agent();
    const options = async (provider: string, model: string) => {
      setAiConnections({
        text: { provider, model, key: 'k', baseUrl: 'http://ai' },
      });
      return (await agent.getDefaultOptions()).providerOptions;
    };
    expect(await options('anthropic', 'claude')).toMatchObject({
      anthropic: { cacheControl: { type: 'ephemeral' } },
    });
    expect(await options('openrouter', 'anthropic/claude')).toMatchObject({
      openrouter: { cache_control: { type: 'ephemeral' } },
    });
    expect(await options('openrouter', 'openai/gpt')).toEqual({});
    expect(await options('openai', 'gpt')).toEqual({});
    setAiConnections({});
  });
});
