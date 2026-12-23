'use client';

import React, { FC } from 'react';
import {
  PreviewBox,
  PreviewHead,
  PreviewProps,
  PreviewSlides,
  PreviewText,
} from '@gitroom/frontend/components/creatives/previews/preview.ui';

// Google shows every image of a business profile in the same shape
export const GmbCreativePreview: FC<PreviewProps> = (props) => (
  <PreviewBox>
    <PreviewHead {...props} />
    <PreviewSlides {...props} shape={[4 / 3, 4 / 3]} />
    <PreviewText text={props.creative.content} />
  </PreviewBox>
);
