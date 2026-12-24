import OpenAI from 'openai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAI } from '@ai-sdk/openai';
import { MastraModelConfig, ModelRouterLanguageModel } from '@mastra/core/llm';
import { ChatOpenAI } from '@langchain/openai';
import { BaseMessage, SystemMessage } from '@langchain/core/messages';
import { ChatPromptValueInterface } from '@langchain/core/prompt_values';
import { Runnable, RunnableLambda } from '@langchain/core/runnables';
import { zodResponseFormat } from 'openai/helpers/zod';
import { z } from 'zod';
import { getAiProvider } from '@gitroom/nestjs-libraries/openai/ai.providers';

export interface AiConnection {
  provider: string;
  baseUrl: string;
  key: string;
  model: string;
}

export interface AiConnections {
  text?: AiConnection;
  // writes the pages of the designs, the service of the texts without it
  design?: AiConnection;
  image?: AiConnection;
}

// what is saved in Settings, InstanceSettingsService keeps it up to date
let saved: AiConnections = {};

export const setAiConnections = (connections: AiConnections) => {
  saved = connections;
};

const serverConnection = (): AiConnection | undefined => {
  const openai = getAiProvider('openai')!;
  return process.env.OPENAI_API_KEY
    ? {
        provider: openai.id,
        baseUrl: openai.baseUrl,
        key: process.env.OPENAI_API_KEY,
        model: openai.model!,
      }
    : undefined;
};

// Read for every request, it can be changed in Settings. Without a saved one,
// the key of the compose file (OPENAI_API_KEY) is used.
export const getAiConnection = () => saved.text || serverConnection();

export const isAiConfigured = () => !!getAiConnection();

export const getDesignConnection = () => saved.design || getAiConnection();

// The service of the texts also makes the pictures, unless another one is
// chosen. When it can't, the key of the compose file does.
export const getImageConnection = (): AiConnection | undefined => {
  if (saved.image) {
    return saved.image;
  }
  for (const text of [getAiConnection(), serverConnection()]) {
    const model = text && getAiProvider(text.provider)?.image?.models[0];
    if (text && model) {
      return { ...text, model };
    }
  }
  return undefined;
};

const required = () => {
  const connection = getAiConnection();
  if (!connection) {
    throw new Error('AI is not configured');
  }
  return connection;
};

// OpenAI's own service has more than the shared chat API: schemas, reasoning
// effort and the Responses API
export const isNativeOpenAi = () => required().provider === 'openai';

export const aiClient = ({ key, baseUrl } = required()) =>
  // a server of your own can have no key, the client wants one
  new OpenAI({ apiKey: key || 'none', baseURL: baseUrl });

// for the Agent page and the copilot
export const aiLanguageModel = (): MastraModelConfig => {
  const { provider, key, baseUrl, model } = required();
  if (provider === 'anthropic') {
    // its shared chat API can't remember the start of a chat, its own can
    return createAnthropic({ apiKey: key, baseURL: baseUrl })(model);
  }
  return isNativeOpenAi()
    ? createOpenAI({ apiKey: key, baseURL: baseUrl })(model)
    : // keeps what some models want back after a tool call (the thought
      // signatures of Gemini, the reasoning of DeepSeek)
      new ModelRouterLanguageModel({
        id: `${provider}/${model}`,
        url: baseUrl,
        apiKey: key || 'none',
      });
};

export const aiProviderOptions = (): Record<string, any> => {
  const { provider, model } = required();
  return getAiProvider(provider)?.cacheOptions?.(model) || {};
};

// gpt-6 models only call tools through the Responses API
export const aiChatModel = (callsTools = false) => {
  const { key, baseUrl, model } = required();
  return new ChatOpenAI({
    apiKey: key || 'none',
    model,
    configuration: { baseURL: baseUrl },
    ...(callsTools && isNativeOpenAi() ? { useResponsesApi: true } : {}),
  });
};

// Not every service can be given a schema, and those that can differ in what
// they accept. All of them can be asked for it.
export const jsonInstruction = (schema: z.ZodTypeAny) =>
  `Answer only with JSON that fits this JSON schema, without any other text:\n${JSON.stringify(
    zodResponseFormat(schema, 'answer').json_schema.schema
  )}`;

export const parseJsonAnswer = <T extends z.ZodTypeAny>(
  schema: T,
  answer: string
): z.infer<T> =>
  schema.parse(
    JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1))
  );

export const aiStructuredModel = <T extends z.AnyZodObject>(
  schema: T,
  callsTools = false
): Runnable<ChatPromptValueInterface, z.infer<T>> => {
  const model = aiChatModel(callsTools);
  if (isNativeOpenAi()) {
    return model.withStructuredOutput(schema) as any;
  }
  return RunnableLambda.from(async (prompt: ChatPromptValueInterface) => {
    const messages: BaseMessage[] = [
      new SystemMessage(jsonInstruction(schema)),
      ...prompt.toChatMessages(),
    ];
    return parseJsonAnswer(schema, (await model.invoke(messages)).text);
  }).withRetry({ stopAfterAttempt: 2 }) as any;
};
