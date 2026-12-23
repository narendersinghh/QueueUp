'use client';

import React, { FC } from 'react';
import { ChannelAvatar } from '@gitroom/frontend/components/review-links/review.page';
import {
  ActionIcon,
  PreviewBox,
  PreviewProps,
  PreviewSlides,
  PreviewText,
} from '@gitroom/frontend/components/creatives/previews/preview.ui';

export const YoutubeCreativePreview: FC<PreviewProps> = (props) => {
  const { creative, channel } = props;
  return (
    <PreviewBox className="bg-bgYoutube !pt-0">
      <PreviewSlides
        {...props}
        shape={[16 / 9, 16 / 9]}
        contain={true}
        className="!bg-black"
      />
      <div className="px-[12px] text-[15px] leading-[20px] font-[600] line-clamp-2 [overflow-wrap:anywhere] first:pt-[12px]">
        {creative.title}
      </div>
      {!!channel && (
        <div className="px-[12px] flex items-center gap-[10px]">
          <ChannelAvatar channel={{ ...channel, profile: null }} size={32} />
          <span className="flex-1 min-w-0 truncate text-[13px] font-[600]">
            {channel.name}
          </span>
          <span
            aria-hidden="true"
            className="flex gap-[14px] text-textItemBlur"
          >
            <ActionIcon name="like" />
            <ActionIcon name="share" />
          </span>
        </div>
      )}
      <PreviewText text={creative.content} className="!text-[13px]" />
    </PreviewBox>
  );
};
