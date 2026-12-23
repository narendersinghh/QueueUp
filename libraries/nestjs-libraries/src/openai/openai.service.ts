import { HttpException, Injectable } from '@nestjs/common';
import { shuffle, uniq } from 'lodash';
import { zodResponseFormat } from 'openai/helpers/zod';
import { z } from 'zod';
import {
  aiClient,
  AiConnection,
  getAiConnection,
  getImageConnection,
  isNativeOpenAi,
  jsonInstruction,
  parseJsonAnswer,
} from '@gitroom/nestjs-libraries/openai/ai.connection';
import { generationError } from '@gitroom/nestjs-libraries/openai/generation.error';
import { getAiProvider } from '@gitroom/nestjs-libraries/openai/ai.providers';

type Messages = { role: 'system' | 'user'; content: string }[];

const NOT_FOR_TEXT =
  /embed|whisper|tts|audio|image|dall-e|moderation|realtime|transcri|speech|sora|veo|imagen|lyria|rerank|guard/i;
const FOR_IMAGES = /image|dall-e|flux|banana|diffusion/i;

const PicturePrompt = z.object({
  prompt: z.string(),
});

const VoicePrompt = z.object({
  voice: z.string(),
});

const ClipsPrompt = z.object({
  clips: z.array(
    z.object({
      from: z.number().describe('Number of the first line of the clip'),
      to: z.number().describe('Number of the last line of the clip'),
      title: z.string().describe('Short title of the clip'),
      content: z
        .string()
        .describe('Social media post to publish the clip with, no hashtags'),
    })
  ),
});

@Injectable()
export class OpenaiService {
  // An answer that fits the schema
  private async structured<T extends z.ZodTypeAny>(
    messages: Messages,
    schema: T,
    name: string,
    effort?: 'low',
    options?: { timeout: number; maxRetries: number }
  ): Promise<z.infer<T> | null> {
    const openai = aiClient();
    const { model } = getAiConnection()!;
    if (isNativeOpenAi()) {
      const ask = async (reasoning?: 'low') =>
        (
          await openai.chat.completions.parse(
            {
              model,
              messages,
              ...(reasoning ? { reasoning_effort: reasoning } : {}),
              response_format: zodResponseFormat(schema, name),
            },
            options
          )
        ).choices[0].message.parsed;
      try {
        return await ask(effort);
      } catch (err: any) {
        // models that don't reason refuse it
        if (effort && err?.status === 400 && /reasoning/i.test(err.message)) {
          return ask();
        }
        throw err;
      }
    }

    const [system, ...rest] = messages;
    const { choices } = await openai.chat.completions.create(
      {
        model,
        messages: [
          {
            role: 'system',
            content: `${system.content}\n\n${jsonInstruction(schema)}`,
          },
          ...rest,
        ],
      },
      options
    );
    return parseJsonAnswer(schema, choices[0].message.content || '');
  }

  private problem(connection: AiConnection, err: any) {
    const { id, label } = getAiProvider(connection.provider)!;
    const name = id === 'custom' ? connection.baseUrl : label;
    const status = err?.status;
    const said = String(err?.error?.message || err?.message || '').slice(
      0,
      200
    );
    if (
      status === 402 ||
      ['insufficient_quota', 'billing_not_active'].includes(err?.code) ||
      (status !== 429 && /credit|billing|\bbalance\b/i.test(said))
    ) {
      return `The key is right, but the ${name} account has no credit. Add credit there, then save again`;
    }
    if (status === 401 || (status < 500 && /api.?key/i.test(said))) {
      return `${name} does not know this key. Copy the whole key again`;
    }
    if (status === 429) {
      return undefined;
    }
    if (status < 500 && /tool|function/i.test(said)) {
      return `The model ${connection.model} can't use tools, which the Agent needs. Choose another model`;
    }
    if (status === 403 || status === 404) {
      return `This key may not use the model ${connection.model}, or it does not exist. Choose another model, or check what the key may use`;
    }
    if (status < 500) {
      return `${name} answered: ${said}`;
    }
    return `${name} could not be reached, try again in a minute`;
  }

  // A real (very small) question: the only way to see that the key is right,
  // may use the model and has credit. Returns what is wrong with it.
  async checkConnection(connection: AiConnection): Promise<string | undefined> {
    const native = connection.provider === 'openai';
    try {
      await aiClient(connection).chat.completions.create(
        {
          model: connection.model,
          messages: [{ role: 'user', content: 'Answer with: ok' }],
          ...(native
            ? {
                max_completion_tokens: 16,
                // the text buttons ask for answers in this form
                response_format: zodResponseFormat(
                  z.object({ answer: z.string() }),
                  'answer'
                ),
              }
            : {
                max_tokens: 64,
                // the Agent page does everything with tools
                tools: [
                  {
                    type: 'function',
                    function: {
                      name: 'today',
                      description: 'Returns the date of today',
                      parameters: { type: 'object', properties: {} },
                    },
                  },
                ],
              }),
        },
        { timeout: 30000, maxRetries: 0 }
      );
    } catch (err: any) {
      // the answer was cut at the limit: it works
      if (native && err?.status === 400 && /limit/i.test(err.message)) {
        return undefined;
      }
      return this.problem(connection, err);
    }
    return undefined;
  }

  // A picture costs money, so only the key is tried
  async checkImageConnection(
    connection: AiConnection
  ): Promise<string | undefined> {
    const provider = getAiProvider(connection.provider)!;
    if (!provider.image) {
      return `${provider.label} does not make pictures here. Choose another service`;
    }
    try {
      await this.models(connection, provider.keyPath || '/models');
    } catch (err) {
      return this.problem(connection, err);
    }
    return undefined;
  }

  private models(connection: AiConnection, path: string) {
    const { modelsHeaders } = getAiProvider(connection.provider)!;
    return aiClient(connection).get<any>(path, {
      timeout: 20000,
      maxRetries: 0,
      headers: modelsHeaders?.(connection.key),
    });
  }

  async listModels(connection: AiConnection, images: boolean) {
    const provider = getAiProvider(connection.provider)!;
    const imagesPath = images && provider.image?.modelsPath;
    try {
      if (provider.keyPath) {
        await this.models(connection, provider.keyPath);
      }
      const { data } = await this.models(connection, imagesPath || '/models');
      const all: { id: string; supported_parameters?: string[] }[] = (
        data || []
      ).map((p: any) => ({ ...p, id: String(p.id).replace(/^models\//, '') }));
      const fitting = all.filter((p) =>
        imagesPath
          ? true
          : images
          ? FOR_IMAGES.test(p.id)
          : !NOT_FOR_TEXT.test(p.id) &&
            (!p.supported_parameters ||
              p.supported_parameters.includes('tools'))
      );
      return {
        models: (fitting.length ? fitting : all).map((p) => p.id).sort(),
      };
    } catch (err: any) {
      return {
        models: [] as string[],
        problem:
          // a service without a list: the model is typed
          err?.status === 404 ? undefined : this.problem(connection, err),
      };
    }
  }

  // The model answers with line numbers and not times, so a clip can only
  // start and end where the transcript really has a boundary
  async pickClips(
    title: string,
    language: string,
    segments: { start: number; end: number; text: string }[],
    maxClips: number
  ) {
    const { clips } = (await this.structured(
      [
        {
          role: 'system',
          content: `You are an assistant that takes the transcript of a video and picks the parts that will work best as short vertical clips for social media.
Every line of the transcript is "number [start seconds - end seconds] text".
Pick up to ${maxClips} clips, best first. A clip is a range of consecutive lines that starts with a hook, makes one complete point and is understandable without the rest of the video.
The length of a clip is the end of its last line minus the start of its first line: it must be between 20 and 90 seconds, never longer, so check the numbers before answering.
Clips must not overlap. Write the title and the post in this language, whatever the language of these instructions: ${language}.`,
        },
        {
          role: 'user',
          content: `title: ${title}\n\n${segments
            .map(
              (p, index) =>
                `${index} [${p.start.toFixed(1)} - ${p.end.toFixed(1)}] ${
                  p.text
                }`
            )
            .join('\n')}`,
        },
      ],
      ClipsPrompt,
      'clipsPrompt',
      undefined,
      // shorter than the activity: an attempt that was given up on must not
      // still be running, and storing clips, when its retry gets there
      { timeout: 8 * 60 * 1000, maxRetries: 0 }
    )) || { clips: [] };

    return clips;
  }

  async generateImage(prompt: string, isVertical = false) {
    const connection = getImageConnection();
    const image = connection && getAiProvider(connection.provider)?.image;
    if (!connection || !image) {
      throw new HttpException(
        'Images are not set up yet: the AI service in use only writes. The admin can add one for images in Settings → AI assistant',
        400
      );
    }

    const models = uniq([connection.model, ...image.models]);
    for (const model of models) {
      try {
        const { data } = await aiClient(connection).post<any>(image.path, {
          body: { model, ...image.body(prompt, isVertical) },
        });
        if (data?.[0]?.b64_json) {
          return data[0].b64_json as string;
        }
        throw new HttpException(
          `The model ${model} answered without an image. The admin can choose another image model in Settings → AI assistant`,
          400
        );
      } catch (err: any) {
        if (model !== models[models.length - 1] && this.isRetired(err)) {
          continue;
        }
        throw this.imageError(connection, err);
      }
    }
    throw new Error('Image generation returned no image data');
  }

  private isRetired(err: any) {
    return (
      err?.status === 404 ||
      (err?.status === 400 &&
        /model/i.test(err.message) &&
        /not (found|exist|supported|valid)|does not exist|deprecated|retired|shut ?down|invalid model|unknown model/i.test(
          err.message
        ))
    );
  }

  // Says what to do about it: the person who asked for the picture reads it
  private imageError(connection: AiConnection, err: any) {
    const rejected = generationError(err);
    // the prompt was refused, or it is explained already
    if (err instanceof HttpException || rejected.getStatus() === 422) {
      return rejected;
    }
    const { id, label } = getAiProvider(connection.provider)!;
    const name = id === 'custom' ? 'The image service' : label;
    const said = String(err?.error?.message || err?.message || '');
    console.error('AI image failed:', said);
    return new HttpException(
      /verif/i.test(said)
        ? `${name} wants the account verified before it makes images. The admin does that once in the ${name} account, it can take 15 minutes to work`
        : err?.status === 429
        ? `${name} makes no more images for now. Wait a minute; if it stays, the ${name} account needs billing or a higher limit`
        : err?.status === 402 || /credit|billing|\bbalance\b/i.test(said)
        ? `The ${name} account has no credit left. The admin can add some there`
        : err?.status === 401 || err?.status === 403
        ? `${name} refused the key. The admin can enter it again in Settings → AI assistant`
        : this.isRetired(err)
        ? `${name} does not have the chosen image model. The admin can choose another one in Settings → AI assistant`
        : err?.status < 500
        ? `${name} could not make this image. Try other words, or ask the admin to try a test image in Settings → AI assistant`
        : `${name} could not be reached, try again in a minute`,
      400
    );
  }

  async generatePromptForPicture(prompt: string) {
    return (
      (
        await this.structured(
          [
            {
              role: 'system',
              content: `You are an assistant that take a description and style and generate a prompt that will be used later to generate images, make it a very long and descriptive explanation, and write a lot of things for the renderer like, if it${"'"}s realistic describe the camera`,
            },
            {
              role: 'user',
              content: `prompt: ${prompt}`,
            },
          ],
          PicturePrompt,
          'picturePrompt'
        )
      )?.prompt || ''
    );
  }

  async generateVoiceFromText(prompt: string) {
    return (
      (
        await this.structured(
          [
            {
              role: 'system',
              content: `You are an assistant that takes a social media post and convert it to a normal human voice, to be later added to a character, when a person talk they don\'t use "-", and sometimes they add pause with "..." to make it sounds more natural, make sure you use a lot of pauses and make it sound like a real person`,
            },
            {
              role: 'user',
              content: `prompt: ${prompt}`,
            },
          ],
          VoicePrompt,
          'voice'
        )
      )?.voice || ''
    );
  }

  async generatePosts(content: string) {
    const openai = aiClient();
    const { model } = getAiConnection()!;
    // gpt-6 models do not accept the `n` parameter, so each of the 5
    // variations of a prompt is its own request
    const posts = (
      await Promise.all(
        [
          'Generate a Twitter post from the content without emojis in the following JSON format: { "post": string } put it in an array with one element',
          'Generate a thread for social media in the following JSON format: Array<{ "post": string }> without emojis',
        ].flatMap((prompt) =>
          [...new Array(5)].map(() =>
            openai.chat.completions.create({
              messages: [
                {
                  role: 'system',
                  content: prompt,
                },
                {
                  role: 'user',
                  content: content!,
                },
              ],
              model,
            })
          )
        )
      )
    ).flatMap((p) => p.choices);

    return shuffle(
      posts.map((choice) => {
        const { content } = choice.message;
        const start = content?.indexOf('[')!;
        const end = content?.lastIndexOf(']')!;
        try {
          return JSON.parse(
            '[' +
              content
                ?.slice(start + 1, end)
                .replace(/\n/g, ' ')
                .replace(/ {2,}/g, ' ') +
              ']'
          );
        } catch (e) {
          return [];
        }
      })
    );
  }

  async extractWebsiteText(content: string) {
    const websiteContent = await aiClient().chat.completions.create({
      messages: [
        {
          role: 'system',
          content:
            'You take a full website text, and extract only the article content',
        },
        {
          role: 'user',
          content,
        },
      ],
      model: getAiConnection()!.model,
    });

    const { content: articleContent } = websiteContent.choices[0].message;

    return this.generatePosts(articleContent!);
  }

  async separatePosts(content: string, len: number) {
    const SeparatePostsPrompt = z.object({
      posts: z.array(z.string()),
    });

    const SeparatePostPrompt = z.object({
      post: z.string().max(len),
    });

    const posts =
      (
        await this.structured(
          [
            {
              role: 'system',
              content: `You are an assistant that take a social media post and break it to a thread, each post must be minimum ${
                len - 10
              } and maximum ${len} characters, keeping the exact wording and break lines, however make sure you split posts based on context`,
            },
            {
              role: 'user',
              content: content,
            },
          ],
          SeparatePostsPrompt,
          'separatePosts',
          // at the default effort the model spends around 40 seconds checking
          // the lengths, low keeps them right in about a third of the time
          'low'
        )
      )?.posts || [];

    return {
      posts: await Promise.all(
        posts.map(async (post: any) => {
          if (post.length <= len) {
            return post;
          }

          let retries = 4;
          while (retries) {
            try {
              return (
                (
                  await this.structured(
                    [
                      {
                        role: 'system',
                        content: `You are an assistant that take a social media post and shrink it to be maximum ${len} characters, keeping the exact wording and break lines`,
                      },
                      {
                        role: 'user',
                        content: post,
                      },
                    ],
                    SeparatePostPrompt,
                    'separatePost',
                    'low'
                  )
                )?.post || ''
              );
            } catch (e) {
              retries--;
            }
          }

          return post;
        })
      ),
    };
  }

  async generateSlidesFromText(text: string) {
    for (let i = 0; i < 3; i++) {
      try {
        const message = `You are an assistant that takes a text and break it into slides, each slide should have an image prompt and voice text to be later used to generate a video and voice, image prompt should capture the essence of the slide and also have a back dark gradient on top, image prompt should not contain text in the picture, generate between 3-5 slides maximum`;
        const parse =
          (
            await this.structured(
              [
                {
                  role: 'system',
                  content: message,
                },
                {
                  role: 'user',
                  content: text,
                },
              ],
              z.object({
                slides: z
                  .array(
                    z.object({
                      imagePrompt: z.string(),
                      voiceText: z.string(),
                    })
                  )
                  .min(3)
                  .max(5)
                  .describe('an array of slides'),
              }),
              'slides'
            )
          )?.slides || [];

        return parse;
      } catch (err) {
        console.log(err);
      }
    }

    return [];
  }
}
