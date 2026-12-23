import { describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { get: vi.fn(), set: vi.fn(), del: vi.fn() },
}));
vi.mock('@gitroom/nestjs-libraries/chat/mastra.store', () => ({
  pStore: undefined,
}));

import { ForbiddenException } from '@nestjs/common';
import { Observable, lastValueFrom, toArray } from 'rxjs';
import {
  assertMethod,
  runnerOf,
} from '@gitroom/backend/api/routes/copilot.controller';

const read = (events: any) =>
  lastValueFrom((events as Observable<any>).pipe(toArray()));

describe('the chats in the memory of the server', () => {
  it('are only there for their owner, also with the id of the chat', async () => {
    const agent: any = {
      runAgent: async (input: any, { onEvent }: any) => {
        for (const event of [
          { type: 'RUN_STARTED', threadId: 'chat', runId: 'run', input },
          { type: 'CUSTOM', name: 'secret', value: 'secret' },
          { type: 'RUN_FINISHED', threadId: 'chat', runId: 'run' },
        ]) {
          await onEvent({ event });
        }
      },
      abortRun: vi.fn(),
    };
    const input: any = { threadId: 'chat', runId: 'run', messages: [] };
    await read(runnerOf('org').run({ threadId: 'chat', agent, input }));

    const connect = async (owner: string) =>
      JSON.stringify(await read(runnerOf(owner).connect({ threadId: 'chat' })));
    expect(await connect('org')).toContain('secret');
    expect(await connect('org:user')).not.toContain('secret');
    expect(await connect('other')).not.toContain('secret');
  });

  it('can not be listed or cleared', () => {
    const ask = (method?: string) => () =>
      assertMethod({ body: { method } } as any);
    expect(ask('agent/run')).not.toThrow();
    expect(ask('info')).not.toThrow();
    for (const method of [
      'resource/request',
      'inspector/metadata',
      undefined,
    ]) {
      expect(ask(method)).toThrow(ForbiddenException);
    }
  });
});
