import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsNumber,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
  IsOptional,
  ArrayMaxSize,
} from 'class-validator';
import { JSONSchema } from 'class-validator-jsonschema';

export class Collaborators {
  @IsDefined()
  @IsString()
  label: string;
}

export class InstagramAudio {
  @IsDefined()
  @IsString()
  id: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  artist?: string;

  @IsOptional()
  @IsString()
  image?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  audio_volume?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  video_volume?: number;
}
// Instagram rejects a caption (or a comment) with more of these
export const INSTAGRAM_MAX_HASHTAGS = 30;
export const INSTAGRAM_MAX_MENTIONS = 20;
export const INSTAGRAM_MAX_USER_TAGS = 20;

// '#' or '@' not glued to a word, an e-mail or a url (unicode aware for hashtags)
const instagramHashtag = /(?<![\p{L}\p{N}\p{M}_&#/])#[\p{L}\p{N}\p{M}_]+/gu;
const instagramMention = /(?<![\p{L}\p{N}\p{M}_.@/])@[A-Za-z0-9._]{1,30}/gu;

export const instagramHashtags = (text?: string | null): string[] =>
  (text || '').match(instagramHashtag) || [];

export const instagramMentions = (text?: string | null): string[] =>
  (text || '').match(instagramMention) || [];

// The reason Instagram would reject the caption, or '' when it is accepted
export const instagramCaptionLimitError = (text?: string | null): string => {
  const hashtags = instagramHashtags(text).length;
  if (hashtags > INSTAGRAM_MAX_HASHTAGS) {
    return `Instagram allows up to ${INSTAGRAM_MAX_HASHTAGS} hashtags in a caption, this one has ${hashtags}`;
  }
  const mentions = instagramMentions(text).length;
  if (mentions > INSTAGRAM_MAX_MENTIONS) {
    return `Instagram allows up to ${INSTAGRAM_MAX_MENTIONS} @mentions in a caption, this one has ${mentions}`;
  }
  return '';
};

// Splits the hashtags that are not part of a sentence out of a caption: the
// lines made only of hashtags, or else the hashtags ending the caption.
// Hashtags written inside a sentence stay, removing them would break it.
export const splitInstagramHashtags = (
  text?: string | null
): { caption: string; hashtags: string[] } => {
  const lines = (text || '').split('\n');
  const hashtags: string[] = [];
  const onlyHashtags = (line: string) =>
    !!line.trim() && !line.replace(instagramHashtag, '').trim();

  const kept = lines.filter((line) => {
    if (!onlyHashtags(line)) {
      return true;
    }
    hashtags.push(...instagramHashtags(line));
    return false;
  });

  // the hashtags that end the caption, when it doesn't end with a line of
  // hashtags (the sentence before such a line keeps its hashtags)
  const endsWithHashtagLine = onlyHashtags(
    lines.filter((line) => line.trim()).at(-1) || ''
  );
  const lastIndex = kept.map((line) => !!line.trim()).lastIndexOf(true);
  if (lastIndex > -1 && !endsWithHashtagLine) {
    const trailing = kept[lastIndex].match(
      /(?:\s+#[\p{L}\p{N}\p{M}_]+)+\s*$/u
    )?.[0];
    if (trailing && instagramHashtags(trailing).length) {
      hashtags.push(...instagramHashtags(trailing));
      kept[lastIndex] = kept[lastIndex].slice(
        0,
        kept[lastIndex].length - trailing.length
      );
    }
  }

  return {
    caption: kept
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
    hashtags,
  };
};

export class InstagramLocation {
  // a Facebook Page id with a location
  @IsDefined()
  @IsString()
  @Matches(/^\d+$/, {
    message: 'The location must be a numeric Facebook Page ID',
  })
  id: string;

  @IsDefined()
  @IsString()
  name: string;
}

export class InstagramUserTag {
  @IsDefined()
  @IsString()
  @Matches(/^@?[A-Za-z0-9._]{1,30}$/, {
    message: 'Tagged people must be valid Instagram usernames',
  })
  username: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  x: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  y: number;
}

export class InstagramDto {
  @IsIn(['post', 'story'])
  @IsDefined()
  post_type: 'post' | 'story';

  @IsOptional()
  is_trial_reel?: boolean;

  @IsIn(['MANUAL', 'SS_PERFORMANCE'])
  @IsOptional()
  graduation_strategy?: 'MANUAL' | 'SS_PERFORMANCE';

  @Type(() => Collaborators)
  @ValidateNested({ each: true })
  @IsArray()
  @IsOptional()
  collaborators: Collaborators[];

  @Type(() => InstagramAudio)
  @ValidateNested()
  @IsOptional()
  audio?: InstagramAudio;

  @IsOptional()
  @IsBoolean()
  @JSONSchema({
    description:
      'Labels the post as AI generated (Instagram shows the "AI info" label). Works for posts, reels, carousels and stories.',
  })
  made_with_ai?: boolean;

  @Type(() => InstagramLocation)
  @ValidateNested()
  @IsOptional()
  @JSONSchema({
    description:
      'Location tag: a Facebook Page ID that has a location and its name. Posts, reels and carousels only, not stories.',
  })
  location?: InstagramLocation;

  @Type(() => InstagramUserTag)
  @ValidateNested({ each: true })
  @IsArray()
  @ArrayMaxSize(INSTAGRAM_MAX_USER_TAGS)
  @IsOptional()
  @JSONSchema({
    description:
      'People tagged in the photo: public Instagram usernames with x/y between 0 and 1 (0.5 is the center). Single photo posts and the first photo of a carousel only, not videos or stories.',
  })
  user_tags?: InstagramUserTag[];

  @IsOptional()
  @IsBoolean()
  @JSONSchema({
    description:
      'Moves the hashtags that are not part of a sentence (lines of hashtags and the hashtags ending the caption) from the caption to the first comment. Not for stories.',
  })
  hashtags_first_comment?: boolean;
}
