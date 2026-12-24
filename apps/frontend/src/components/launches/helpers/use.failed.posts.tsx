'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import dayjs from 'dayjs';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { expandPostsList } from '@gitroom/helpers/utils/posts.list.minify';

// an older failed post was seen already, it stays in the calendar list
const FAILED_DAYS = 14;

interface FailedPost {
  id: string;
  publishDate: string;
  integration?: { id: string };
}

export const useFailedPosts = () => {
  const fetch = useFetch();
  const load = useCallback(async (path: string) => {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error('Could not load the posts');
    }
    const { posts } = expandPostsList(await response.json());
    return (posts as FailedPost[]).filter((p) =>
      dayjs.utc(p.publishDate).isAfter(dayjs().subtract(FAILED_DAYS, 'day'))
    );
  }, []);
  return useSWR('/posts/list?page=0&limit=20&state=failed', load);
};
