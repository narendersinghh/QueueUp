// The AI services that can be chosen in Settings → AI assistant. All of them
// answer at an address compatible with OpenAI, so one client serves them all:
// what differs is described here, and nowhere else.
export interface AiProvider {
  id: string;
  label: string;
  // what people call it, for buttons
  name?: string;
  // empty: the admin enters it
  baseUrl: string;
  // where a key is made, and where credit is added
  keyUrl?: string;
  billingUrl?: string;
  // what else has to be known before a key of it works
  note?: string;
  // suggested, the list is read from the provider
  model?: string;
  // sent when the models are listed, next to the usual Authorization
  modelsHeaders?: (key: string) => Record<string, string>;
  // an address that answers only to a right key, when the models are public
  keyPath?: string;
  // what asks the service to remember the start of a chat, so that it is not
  // paid in full with every message. The others do it by themselves
  cacheOptions?: (model: string) => Record<string, any>;
  image?: {
    // the best first: the next one is tried when a model was retired
    models: string[];
    modelsPath?: string;
    path: string;
    body: (prompt: string, vertical: boolean) => Record<string, unknown>;
  };
}

const withFormat = (prompt: string, vertical: boolean) =>
  vertical ? `${prompt}\n\nThe picture is vertical, 2:3.` : prompt;

export const AI_PROVIDERS: AiProvider[] = [
  {
    id: 'openai',
    label: 'OpenAI (ChatGPT)',
    name: 'ChatGPT',
    // a proxy of the server's own
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    billingUrl: 'https://platform.openai.com/settings/organization/billing',
    note: 'For images, OpenAI may ask you to verify your organization once, under Settings → Organization → General in your OpenAI account.',
    model: 'gpt-6.2-sol',
    image: {
      models: ['gpt-image-2.6-flare', 'gpt-image-2.5-flare'],
      path: '/images/generations',
      // gpt-image models always return base64 (b64_json) and do not accept the
      // `response_format` parameter
      body: (prompt, vertical) => ({
        prompt,
        size: vertical ? '1024x1536' : '1024x1024',
      }),
    },
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/settings/keys',
    billingUrl: 'https://openrouter.ai/settings/credits',
    model: 'openai/gpt-6.2-sol',
    keyPath: '/key',
    cacheOptions: (model) =>
      model.startsWith('anthropic/')
        ? { openrouter: { cache_control: { type: 'ephemeral' } } }
        : {},
    image: {
      models: ['google/gemini-nano-banana-3', 'openai/gpt-image-2.6-flare'],
      modelsPath: '/images/models',
      path: '/images',
      body: (prompt, vertical) => ({
        prompt,
        aspect_ratio: vertical ? '2:3' : '1:1',
      }),
    },
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    name: 'Claude',
    baseUrl: 'https://api.anthropic.com/v1',
    keyUrl: 'https://platform.claude.com/settings/keys',
    billingUrl: 'https://platform.claude.com/settings/billing',
    model: 'claude-sonnet-5-6',
    modelsHeaders: (key) => ({
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    }),
    cacheOptions: () => ({
      anthropic: {
        cacheControl: { type: 'ephemeral' },
        // its thoughts are only accepted back in exactly the same chat, and
        // only the last messages of a chat are sent
        sendReasoning: false,
      },
    }),
  },
  {
    id: 'google',
    label: 'Google (Gemini)',
    name: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyUrl: 'https://aistudio.google.com/apikey',
    note: 'Texts work with a free key. Images need billing, turn it on for the key in Google AI Studio.',
    model: 'gemini-3.8-flash',
    image: {
      models: ['gemini-3.1-flash-image', 'gemini-2.5-flash-image'],
      path: '/images/generations',
      body: (prompt, vertical) => ({
        prompt: withFormat(prompt, vertical),
        response_format: 'b64_json',
      }),
    },
  },
  {
    id: 'xai',
    label: 'xAI (Grok)',
    name: 'Grok',
    baseUrl: 'https://api.x.ai/v1',
    keyUrl: 'https://console.x.ai',
    model: 'grok-4.7',
    image: {
      models: ['grok-imagine-image-2.0', 'grok-imagine-image'],
      path: '/images/generations',
      body: (prompt, vertical) => ({
        prompt,
        aspect_ratio: vertical ? '2:3' : '1:1',
        response_format: 'b64_json',
      }),
    },
  },
  {
    id: 'mistral',
    label: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    keyUrl: 'https://console.mistral.ai/api-keys',
    model: 'mistral-large-latest',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    billingUrl: 'https://platform.deepseek.com/top_up',
    model: 'deepseek-flash',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    model: 'openai/gpt-oss-120b',
  },
  {
    id: 'custom',
    label: 'Another service',
    baseUrl: '',
    image: {
      models: [],
      path: '/images/generations',
      body: (prompt, vertical) => ({
        prompt: withFormat(prompt, vertical),
        response_format: 'b64_json',
      }),
    },
  },
];

export const getAiProvider = (id: string) =>
  AI_PROVIDERS.find((p) => p.id === id);
