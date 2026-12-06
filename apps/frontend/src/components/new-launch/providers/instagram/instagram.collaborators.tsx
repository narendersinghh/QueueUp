'use client';

import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { FC, useMemo } from 'react';
import { Select } from '@gitroom/react/form/select';
import { Checkbox } from '@gitroom/react/form/checkbox';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import {
  InstagramDto,
  instagramCaptionLimitError,
} from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/instagram.dto';
import { InstagramUserTags } from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.user.tags';
import { FacebookLocationSelector } from '@gitroom/frontend/components/new-launch/providers/facebook/facebook.location';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
import { InstagramCollaboratorsTags } from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.tags';
import { InstagramAudioSelector } from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.audio';
import { useIntegration } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { InstagramPreview } from '@gitroom/frontend/components/new-launch/providers/instagram/instagram.preview';
const postType = [
  {
    value: 'post',
    label: 'Post / Reel',
  },
  {
    value: 'story',
    label: 'Story',
  },
];

const graduationStrategies = [
  {
    value: 'MANUAL',
    label: 'Manual',
  },
  {
    value: 'SS_PERFORMANCE',
    label: 'Auto (based on performance)',
  },
];
const InstagramCollaborators: FC<{
  values?: any;
}> = (props) => {
  const t = useT();
  const { watch, register, formState, control } = useSettings();
  const { integration, value } = useIntegration();
  const postCurrentType = watch('post_type');
  const isTrialReel = watch('is_trial_reel');
  // The Audio API is only available with Facebook Login, not Instagram Login
  const supportsAudio = integration?.identifier === 'instagram';
  // Searching places needs a Facebook token, with Instagram Login the place
  // is given by its Facebook Page ID
  const supportsLocationSearch = integration?.identifier === 'instagram';
  const firstContent = value?.[0]?.content || '';
  // Instagram rejects a caption over its hashtag / mention limits, the post
  // fails with the same message when it is published
  const captionError = useMemo(
    () =>
      postCurrentType === 'story'
        ? ''
        : instagramCaptionLimitError(stripHtmlValidation('none', firstContent)),
    [firstContent, postCurrentType]
  );
  return (
    <>
      <Select
        label="Post Type"
        {...register('post_type', {
          value: 'post',
        })}
      >
        <option value="">{t('select_post_type', 'Select Post Type...')}</option>
        {postType.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>

      {!!captionError && (
        <div className="mt-[18px] text-[14px] text-red-400">{captionError}</div>
      )}

      {postCurrentType !== 'story' && (
        <InstagramCollaboratorsTags
          label="Collaborators (max 3) - accounts can't be private"
          {...register('collaborators', {
            value: [],
          })}
        />
      )}

      {postCurrentType !== 'story' && (
        <div className="mt-[18px]">
          <FacebookLocationSelector
            label={t('instagram_location_label', 'Location')}
            searchable={supportsLocationSearch}
            {...register('location')}
          />
        </div>
      )}

      {postCurrentType !== 'story' && (
        <div className="mt-[18px]">
          <InstagramUserTags
            label={t(
              'instagram_user_tags_label',
              'Tag people (max 20, photos only - first photo of a carousel)'
            )}
            {...register('user_tags', {
              value: [],
            })}
          />
        </div>
      )}

      {postCurrentType !== 'story' && (
        <div className="mt-[18px] flex flex-col gap-[6px]">
          <Checkbox
            label={t(
              'instagram_hashtags_first_comment',
              'Move hashtags to the first comment'
            )}
            {...register('hashtags_first_comment')}
          />
          <div className="text-[12px] opacity-70">
            {t(
              'instagram_hashtags_first_comment_note',
              'The lines of hashtags and the hashtags ending the caption are posted as the first comment, hashtags inside a sentence stay in the caption'
            )}
          </div>
        </div>
      )}

      {postCurrentType === 'post' && (
        <div className="mt-[18px]">
          <InstagramAudioSelector
            label={t(
              'instagram_audio_label',
              'Audio (Reels only - single video)'
            )}
            disabled={!supportsAudio}
            {...register('audio')}
          />
        </div>
      )}

      {postCurrentType === 'post' && (
        <div className="mt-[18px] flex flex-col gap-[18px]">
          <Checkbox
            {...register('is_trial_reel', {
              value: false,
            })}
            label={t('trial_reel', 'Trial Reel (share only to non-followers first)')}
          />

          {isTrialReel && (
            <Select
              label="Graduation Strategy"
              {...register('graduation_strategy', {
                value: 'MANUAL',
              })}
            >
              {graduationStrategies.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}

      <div className="mt-[18px]">
        <Checkbox
          label={t('label_made_with_ai', 'Made with AI')}
          {...register('made_with_ai')}
        />
      </div>
    </>
  );
};
export default withProvider<InstagramDto>({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: InstagramCollaborators,
  CustomPreviewComponent: InstagramPreview,
  dto: InstagramDto,
  maximumCharacters: 2200,
  comments: 'no-media'
});
