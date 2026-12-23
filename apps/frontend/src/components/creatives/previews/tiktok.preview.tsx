'use client';

import React, { FC } from 'react';
import clsx from 'clsx';
import { ChannelAvatar } from '@gitroom/frontend/components/review-links/review.page';
import { isVideo } from '@gitroom/frontend/components/creatives/creatives.ui';
import {
  ActionIcon,
  PreviewBox,
  PreviewProps,
  PreviewSlides,
  PreviewText,
} from '@gitroom/frontend/components/creatives/previews/preview.ui';

// a full screen of a phone, made narrow so it doesn't get tall
export const TiktokCreativePreview: FC<PreviewProps> = (props) => {
  const { creative, channel } = props;
  return (
    <PreviewBox>
      <div className="flex justify-center items-end gap-[10px] px-[12px]">
        <div className="relative w-[230px] shrink-0">
          <PreviewSlides
            {...props}
            shape={[9 / 16, 9 / 16]}
            contain={true}
            className="rounded-[10px] !bg-black"
          />
          {!!channel && !!creative.media.length && (
            <div
              className={clsx(
                'absolute inset-x-[10px] text-[13px] font-[600] text-white truncate pointer-events-none [text-shadow:0_1px_3px_rgba(0,0,0,0.8)]',
                // above the controls of the video, or the dots
                isVideo(creative.media[0]) ? 'bottom-[64px]' : 'bottom-[24px]'
              )}
            >
              @{channel.name}
            </div>
          )}
        </div>
        <div
          aria-hidden="true"
          className="flex flex-col items-center gap-[14px] pb-[12px] text-textItemBlur"
        >
          {!!channel && (
            <ChannelAvatar channel={{ ...channel, profile: null }} size={32} />
          )}
          <ActionIcon name="heart" size={22} />
          <ActionIcon name="comment" size={22} />
          <ActionIcon name="save" size={22} />
          <ActionIcon name="share" size={22} />
        </div>
      </div>
      <PreviewText text={creative.content} />
    </PreviewBox>
  );
};
