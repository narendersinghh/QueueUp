'use client';

import React, { FC } from 'react';
import { ChannelAvatar } from '@gitroom/frontend/components/review-links/review.page';
import {
  PreviewBox,
  PreviewProps,
  PreviewSlides,
  PreviewText,
} from '@gitroom/frontend/components/creatives/previews/preview.ui';

// an upright pin, narrower than a post in a feed
export const PinterestCreativePreview: FC<PreviewProps> = (props) => {
  const { creative, channel } = props;
  return (
    <PreviewBox>
      <div className="w-full max-w-[260px] mx-auto empty:hidden">
        <PreviewSlides
          {...props}
          shape={[2 / 3, 1.5]}
          className="rounded-[16px]"
        />
      </div>
      <PreviewText text={creative.content} />
      {!!channel && (
        <div className="px-[12px] flex items-center gap-[10px] text-[13px] font-[600] min-w-0">
          <ChannelAvatar channel={{ ...channel, profile: null }} size={28} />
          <span className="truncate">{channel.name}</span>
        </div>
      )}
    </PreviewBox>
  );
};
