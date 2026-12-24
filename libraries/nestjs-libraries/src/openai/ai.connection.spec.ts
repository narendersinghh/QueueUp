import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { z } from 'zod';
import {
  aiLanguageModel,
  aiProviderOptions,
  aiStructuredModel,
  setAiConnections,
} from '@gitroom/nestjs-libraries/openai/ai.connection';
import { getAiProvider } from '@gitroom/nestjs-libraries/openai/ai.providers';
import { OpenaiService } from '@gitroom/nestjs-libraries/openai/openai.service';

// a service that only has the shared chat API
describe('an AI service that is not OpenAI', () => {
  let server: Server;
  let baseUrl = '';
  let requests: { url?: string; key?: string; body: any }[] = [];
  let answers: { status?: number; body: any }[] = [];
  const service = new OpenaiService();
  const says = (content: string) => ({
    body: {
      id: '1',
      object: 'chat.completion',
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content },
          finish_reason: 'stop',
        },
      ],
    },
  });
  const connection = () => ({
    provider: 'custom',
    baseUrl,
    key: 'my-key',
    model: 'vendor/some-model',
  });

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req
        .on('data', (chunk) => (body += chunk))
        .on('end', () => {
          requests.push({
            url: req.url,
            key: req.headers.authorization,
            body: body && JSON.parse(body),
          });
          const answer = answers.shift() || { status: 500, body: {} };
          res.writeHead(answer.status || 200, {
            'content-type': 'application/json',
          });
          res.end(JSON.stringify(answer.body));
        });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve)
    );
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  });
  afterAll(() => {
    server.close();
    setAiConnections({});
  });
  beforeEach(() => {
    requests = [];
    answers = [];
    setAiConnections({ text: connection() });
  });

  it('is asked for JSON in words, and the answer is checked', async () => {
    answers = [says('```json\n{"prompt":"a cat"}\n```')];
    expect(await service.generatePromptForPicture('cat')).toBe('a cat');
    expect(requests[0]).toMatchObject({
      url: '/v1/chat/completions',
      key: 'Bearer my-key',
      body: { model: 'vendor/some-model' },
    });
    expect(requests[0].body.response_format).toBeUndefined();
    expect(requests[0].body.messages[0].content).toContain('"prompt"');
  });

  it('is asked again when the answer does not fit', async () => {
    answers = [says('I can not do that'), says('{"hook":"Hello"}')];
    const result = await ChatPromptTemplate.fromTemplate('about {text}')
      .pipe(aiStructuredModel(z.object({ hook: z.string() })))
      .invoke({ text: 'tea' });
    expect(result).toEqual({ hook: 'Hello' });
    expect(requests).toHaveLength(2);
  });

  it('gets the thought signature of a tool call back', async () => {
    const signature = { google: { thought_signature: 'abc' } };
    setAiConnections({ text: { ...connection(), provider: 'google' } });
    const model: any = aiLanguageModel();
    answers = [
      {
        body: {
          id: '1',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: null,
                tool_calls: [
                  {
                    id: 'c1',
                    type: 'function',
                    function: { name: 'today', arguments: '{}' },
                    extra_content: signature,
                  },
                ],
              },
              finish_reason: 'tool_calls',
            },
          ],
        },
      },
      says('Wednesday'),
    ];
    const prompt = [
      { role: 'user', content: [{ type: 'text', text: 'day?' }] },
    ];
    const tools = [
      { type: 'function', name: 'today', inputSchema: { type: 'object' } },
    ];
    const parts = async (options: any) => {
      const { stream } = await model.doGenerate(options);
      const all: any[] = [];
      for await (const part of stream) all.push(part);
      return all;
    };
    const call = (await parts({ prompt, tools })).find(
      (p) => p.type === 'tool-call'
    );
    await parts({
      tools,
      prompt: [
        ...prompt,
        {
          role: 'assistant',
          content: [
            {
              type: 'tool-call',
              toolCallId: call.toolCallId,
              toolName: call.toolName,
              input: {},
              providerOptions: call.providerMetadata,
            },
          ],
        },
        {
          role: 'tool',
          content: [
            {
              type: 'tool-result',
              toolCallId: call.toolCallId,
              toolName: call.toolName,
              output: { type: 'text', value: 'Wednesday' },
            },
          ],
        },
      ],
    });
    expect(requests[1].body.model).toBe('vendor/some-model');
    expect(requests[1].body.messages[1].tool_calls[0].extra_content).toEqual(
      signature
    );
  });

  it('makes pictures with its own service', async () => {
    setAiConnections({
      text: connection(),
      image: { ...connection(), provider: 'openrouter', model: 'some/image' },
    });
    answers = [{ body: { data: [{ b64_json: 'aGk=' }] } }];
    expect(await service.generateImage('a cat', true)).toBe('aGk=');
    expect(requests[0]).toMatchObject({
      url: '/v1/images',
      body: { model: 'some/image', prompt: 'a cat', aspect_ratio: '2:3' },
    });
    setAiConnections({ text: { ...connection(), provider: 'anthropic' } });
    await expect(service.generateImage('a cat')).rejects.toThrow(
      'Images are not set up'
    );
  });

  it('takes the next image model when one was retired', async () => {
    const image = { ...connection(), provider: 'openai', model: 'old-image' };
    setAiConnections({ text: connection(), image });
    const gone = {
      status: 404,
      body: { error: { message: 'The model does not exist' } },
    };
    answers = [gone, { body: { data: [{ b64_json: 'aGk=' }] } }];
    expect(await service.generateImage('a cat')).toBe('aGk=');
    expect(requests.map((p) => p.body.model)).toEqual([
      'old-image',
      getAiProvider('openai')!.image!.models[0],
    ]);
  });

  it('says what to do when no image can be made', async () => {
    const image = { ...connection(), provider: 'openai', model: 'some-image' };
    setAiConnections({ text: connection(), image });
    const fails = async (status: number, message: string) => {
      requests = [];
      // the client tries some of them again
      answers = [...new Array(3)].map(() => ({
        status,
        body: { error: { message } },
      }));
      return service.generateImage('a cat').then(
        () => '',
        (err) => `${err.getStatus()} ${err.message}`
      );
    };
    expect(
      await fails(403, 'Your organization must be verified to use the model')
    ).toMatch(/^400 .*verified/);
    // one try: another model would not help
    expect(requests).toHaveLength(1);
    expect(await fails(429, 'Quota exceeded')).toMatch(/^400 .*billing/);
    expect(await fails(400, 'Rejected by the safety system')).toMatch(/^422/);
    answers = [{ body: { data: [] } }];
    await expect(service.generateImage('a cat')).rejects.toThrow(
      'without an image'
    );
  });

  it('says in plain words what is wrong with a key', async () => {
    const check = (status: number, message: string) => {
      answers = [{ status, body: { error: { message } } }];
      return service.checkConnection(connection());
    };
    expect(await check(400, 'Please pass a valid API key')).toContain(
      'does not know this key'
    );
    expect(await check(402, 'Insufficient Balance')).toContain('no credit');
    expect(
      await check(404, 'No endpoints found that support tool use')
    ).toContain("can't use tools");
    expect(await check(404, 'model not found')).toContain('may not use');
    expect(await check(429, 'slow down')).toBeUndefined();
    expect(await check(503, 'down')).toContain('could not be reached');
  });

  it('lists the models that can write', async () => {
    answers = [
      {
        body: {
          data: [
            { id: 'models/writer-2' },
            { id: 'text-embedding-3' },
            { id: 'talker', supported_parameters: ['temperature'] },
            { id: 'agent', supported_parameters: ['tools'] },
          ],
        },
      },
    ];
    expect(await service.listModels(connection(), false)).toEqual({
      models: ['agent', 'writer-2'],
    });
  });

  it('talks to Claude in its own API, which remembers the start of a chat', async () => {
    answers = [
      {
        body: {
          id: '1',
          type: 'message',
          role: 'assistant',
          content: [{ type: 'text', text: 'Hello' }],
          stop_reason: 'end_turn',
          usage: { input_tokens: 1, output_tokens: 1 },
        },
      },
    ];
    setAiConnections({
      text: { ...connection(), provider: 'anthropic', model: 'claude-x' },
    });
    await (aiLanguageModel() as any).doGenerate({
      prompt: [
        { role: 'system', content: 'Rules' },
        { role: 'user', content: [{ type: 'text', text: 'Hi' }] },
        {
          role: 'assistant',
          content: [
            {
              type: 'reasoning',
              text: 'hm',
              providerOptions: { anthropic: { signature: 's' } },
            },
            { type: 'text', text: 'Hello' },
          ],
        },
        { role: 'user', content: [{ type: 'text', text: 'Again' }] },
      ],
      providerOptions: aiProviderOptions(),
    });
    expect(requests[0].url).toBe('/v1/messages');
    expect(requests[0].body).toMatchObject({
      model: 'claude-x',
      cache_control: { type: 'ephemeral' },
    });
    expect(JSON.stringify(requests[0].body)).not.toContain('thinking');
  });
});
