// Instagram rejects posts with more than 30 hashtags, the strictest cap of all
// the providers, so it is also the size limit of a hashtag group
export const MAX_HASHTAGS = 30;

// A hashtag is '#' followed by letters, numbers, marks or underscores
// (unicode aware, so #café and #日本 are valid), and at least one letter
const hashtagBody = /^[\p{L}\p{N}\p{M}_]*\p{L}[\p{L}\p{N}\p{M}_]*$/u;
const hashtagInText = /(?<![\p{L}\p{N}\p{M}_&#/])#[\p{L}\p{N}\p{M}_]+/gu;

// Turns user input (a list, or text separated by spaces, commas or new lines)
// into unique valid hashtags: trimmed, with a single leading '#'.
// Duplicates are matched without case, the first spelling wins.
export function normalizeHashtags(input?: string | string[] | null): string[] {
  const words = (Array.isArray(input) ? input : [input || ''])
    .flatMap((value) => String(value ?? '').split(/[\s,]+/))
    .map((word) => word.trim().replace(/^#+/, ''))
    .filter((word) => hashtagBody.test(word));

  const seen = new Set<string>();
  return words.reduce((all, word) => {
    const key = word.toLowerCase();
    if (seen.has(key)) {
      return all;
    }
    seen.add(key);
    return [...all, `#${word}`];
  }, [] as string[]);
}

// The hashtags written in a post (without the html)
export function extractHashtags(text?: string | null): string[] {
  return (text || '').match(hashtagInText) || [];
}

// The hashtags of a group that the post does not have yet
export function missingHashtags(
  text: string | null | undefined,
  hashtags: string[]
): string[] {
  const existing = new Set(
    extractHashtags(text).map((tag) => tag.toLowerCase())
  );
  return hashtags.filter((tag) => !existing.has(tag.toLowerCase()));
}
