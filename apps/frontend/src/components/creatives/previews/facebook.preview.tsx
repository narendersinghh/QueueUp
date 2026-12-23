'use client';

import React, { FC } from 'react';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  PreviewActions,
  PreviewBox,
  PreviewGrid,
  PreviewHead,
  PreviewProps,
  PreviewText,
} from '@gitroom/frontend/components/creatives/previews/preview.ui';

export const FacebookCreativePreview: FC<PreviewProps> = (props) => {
  const t = useT();
  return (
    <PreviewBox className="bg-bgFacebook">
      <PreviewHead {...props} />
      <PreviewText text={props.creative.content} />
      <PreviewGrid {...props} shape={[4 / 5, 2]} />
      <PreviewActions
        className="justify-between !px-[24px]"
        actions={[
          { icon: 'like', label: t('preview_like', 'Like') },
          { icon: 'comment', label: t('preview_comment', 'Comment') },
          { icon: 'share', label: t('preview_share', 'Share') },
        ]}
      />
    </PreviewBox>
  );
};
