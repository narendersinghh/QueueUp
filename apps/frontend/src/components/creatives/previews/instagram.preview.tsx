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

export const InstagramCreativePreview: FC<PreviewProps> = (props) => (
  <PreviewBox className="bg-bgInstagram">
    <PreviewHead {...props} />
    <PreviewSlides {...props} shape={[4 / 5, 1.91]} />
    <PreviewActions
      className="gap-[14px]"
      actions={[{ icon: 'heart' }, { icon: 'comment' }, { icon: 'send' }]}
      end="save"
    />
    <PreviewText text={props.creative.content} name={props.channel?.name} />
  </PreviewBox>
);
