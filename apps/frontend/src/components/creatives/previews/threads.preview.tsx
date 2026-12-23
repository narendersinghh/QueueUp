'use client';

import React, { FC } from 'react';
import {
  PreviewActions,
  PreviewBox,
  PreviewHead,
  PreviewProps,
  PreviewSlides,
  PreviewText,
} from '@gitroom/frontend/components/creatives/previews/preview.ui';

export const ThreadsCreativePreview: FC<PreviewProps> = (props) => (
  <PreviewBox>
    <PreviewHead {...props} />
    <PreviewText text={props.creative.content} />
    <div className="px-[12px] empty:hidden">
      <PreviewSlides
        {...props}
        shape={[3 / 4, 1.91]}
        className="rounded-[10px]"
      />
    </div>
    <PreviewActions
      className="gap-[18px]"
      actions={[
        { icon: 'heart' },
        { icon: 'comment' },
        { icon: 'repost' },
        { icon: 'send' },
      ]}
    />
  </PreviewBox>
);
