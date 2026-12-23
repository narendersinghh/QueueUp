'use client';

import React, { FC } from 'react';
import { PreviewProps } from '@gitroom/frontend/components/creatives/previews/preview.ui';
import { FacebookCreativePreview } from '@gitroom/frontend/components/creatives/previews/facebook.preview';
import { GeneralCreativePreview } from '@gitroom/frontend/components/creatives/previews/general.preview';
import { GmbCreativePreview } from '@gitroom/frontend/components/creatives/previews/gmb.preview';
import { InstagramCreativePreview } from '@gitroom/frontend/components/creatives/previews/instagram.preview';
import { LinkedinCreativePreview } from '@gitroom/frontend/components/creatives/previews/linkedin.preview';
import { PinterestCreativePreview } from '@gitroom/frontend/components/creatives/previews/pinterest.preview';
import { ThreadsCreativePreview } from '@gitroom/frontend/components/creatives/previews/threads.preview';
import { TiktokCreativePreview } from '@gitroom/frontend/components/creatives/previews/tiktok.preview';
import { XCreativePreview } from '@gitroom/frontend/components/creatives/previews/x.preview';
import { YoutubeCreativePreview } from '@gitroom/frontend/components/creatives/previews/youtube.preview';

// The previews of the post editor need its store and the settings of the
// channel, these only need what a client can see
const Previews: { identifier: string; component: FC<PreviewProps> }[] = [
  { identifier: 'instagram', component: InstagramCreativePreview },
  { identifier: 'instagram-standalone', component: InstagramCreativePreview },
  { identifier: 'facebook', component: FacebookCreativePreview },
  { identifier: 'linkedin', component: LinkedinCreativePreview },
  { identifier: 'linkedin-page', component: LinkedinCreativePreview },
  { identifier: 'x', component: XCreativePreview },
  { identifier: 'bluesky', component: XCreativePreview },
  { identifier: 'mastodon', component: XCreativePreview },
  { identifier: 'threads', component: ThreadsCreativePreview },
  { identifier: 'tiktok', component: TiktokCreativePreview },
  { identifier: 'tiktok-business', component: TiktokCreativePreview },
  { identifier: 'youtube', component: YoutubeCreativePreview },
  { identifier: 'pinterest', component: PinterestCreativePreview },
  { identifier: 'gmb', component: GmbCreativePreview },
];

// a creative as a post on the channel it is made for
export const ShowCreativePreview: FC<PreviewProps> = (props) => {
  const Preview =
    Previews.find((p) => p.identifier === props.channel?.identifier)
      ?.component || GeneralCreativePreview;
  return <Preview {...props} />;
};
