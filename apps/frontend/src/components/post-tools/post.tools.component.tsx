'use client';

import { FC, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useUser } from '@gitroom/frontend/components/layout/user.context';
import { HashtagGroupsComponent } from '@gitroom/frontend/components/settings/hashtag.groups.component';
import { SignaturesComponent } from '@gitroom/frontend/components/settings/signatures.component';
import ShortlinkPreferenceComponent from '@gitroom/frontend/components/settings/shortlink-preference.component';
import { Sets } from '@gitroom/frontend/components/sets/sets';
import { Autopost } from '@gitroom/frontend/components/autopost/autopost';
import { Plugs } from '@gitroom/frontend/components/plugs/plugs';
import {
  SectionBody,
  SectionGroup,
  SectionNav,
  useSectionTab,
} from '@gitroom/frontend/components/settings/settings.ui';

// the tools this user can open, also listed by the command palette
export const usePostToolsGroups = () => {
  const user = useUser();
  const t = useT();
  const paid = user?.tier?.current !== 'FREE';
  return useMemo(() => {
    const groups: SectionGroup[] = [
      {
        name: t('post_tools_group_write', 'Write posts faster'),
        items: [
          ...(paid
            ? [
                {
                  tab: 'hashtag_groups',
                  label: t('hashtag_groups', 'Hashtag groups'),
                  description: t('hashtag_groups_hint', 'Add saved hashtags'),
                  icon: 'hashtag_groups' as const,
                },
                {
                  tab: 'signatures',
                  label: t('signatures', 'Signatures'),
                  description: t(
                    'signatures_hint',
                    'The same ending every time'
                  ),
                  icon: 'signatures' as const,
                },
                {
                  tab: 'sets',
                  label: t('sets', 'Post templates'),
                  description: t(
                    'post_templates_hint',
                    'Start from a ready-made post'
                  ),
                  icon: 'sets' as const,
                },
              ]
            : []),
          {
            tab: 'short_links',
            label: t('short_links', 'Short links'),
            description: t('short_links_hint', 'Shorten and count clicks'),
            icon: 'links',
          },
        ],
      },
      {
        name: t('post_tools_group_automatic', 'Let QueueUp do it'),
        items: [
          ...(user?.tier?.autoPost
            ? [
                {
                  tab: 'autopost',
                  label: t('auto_post', 'Auto Post'),
                  description: t('auto_post_hint', 'Drafts from a news feed'),
                  icon: 'autopost' as const,
                },
              ]
            : []),
          {
            tab: 'plugs',
            label: t('plugs', 'Auto actions'),
            description: t('auto_actions_hint', 'Repost or reply for you'),
            icon: 'plugs',
          },
        ],
      },
    ];
    return groups;
  }, [user, paid, t]);
};

export const PostToolsComponent: FC = () => {
  const t = useT();
  const groups = usePostToolsGroups();
  const [tab, setTab] = useSectionTab(groups, useSearchParams().get('tab'));

  return (
    <>
      <SectionNav
        label={t('post_tools', 'Post tools')}
        groups={groups}
        tab={tab}
        setTab={setTab}
      />
      <SectionBody>
        {tab === 'hashtag_groups' && <HashtagGroupsComponent />}
        {tab === 'signatures' && <SignaturesComponent />}
        {tab === 'sets' && <Sets />}
        {tab === 'short_links' && <ShortlinkPreferenceComponent />}
        {tab === 'autopost' && <Autopost />}
        {tab === 'plugs' && <Plugs />}
      </SectionBody>
    </>
  );
};
