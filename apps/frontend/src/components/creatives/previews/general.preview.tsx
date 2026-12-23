'use client';

import React, { FC } from 'react';
import {
  PreviewBox,
  PreviewGrid,
  PreviewHead,
  PreviewProps,
  PreviewText,
} from '@gitroom/frontend/components/creatives/previews/preview.ui';

// a network without a look of its own, or no channel yet
export const GeneralCreativePreview: FC<PreviewProps> = (props) => (
  <PreviewBox className={props.channel ? undefined : '!pt-0'}>
    <PreviewHead {...props} />
    <PreviewGrid {...props} shape={[4 / 5, 2]} />
    <PreviewText text={props.creative.content} className="first:pt-[12px]" />
  </PreviewBox>
);
