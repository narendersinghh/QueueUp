'use client';

import React, { FC } from 'react';
import {
  PreviewActions,
  PreviewBox,
  PreviewGrid,
  PreviewHead,
  PreviewProps,
  PreviewText,
} from '@gitroom/frontend/components/creatives/previews/preview.ui';

// X and the networks that look like it
export const XCreativePreview: FC<PreviewProps> = (props) => (
  <PreviewBox>
    <PreviewHead {...props} />
    <PreviewText text={props.creative.content} />
    <div className="px-[12px] empty:hidden">
      <PreviewGrid
        {...props}
        shape={[3 / 4, 2]}
        className="rounded-[14px] border border-newBorder"
      />
    </div>
    <PreviewActions
      className="justify-between !px-[24px]"
      actions={[
        { icon: 'comment' },
        { icon: 'repost' },
        { icon: 'heart' },
        { icon: 'save' },
      ]}
    />
  </PreviewBox>
);
