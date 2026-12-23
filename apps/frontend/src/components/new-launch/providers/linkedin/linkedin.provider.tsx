'use client';

import { hasExtension } from '@gitroom/helpers/utils/has.extension';
import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { Checkbox } from '@gitroom/react/form/checkbox';
import { Input } from '@gitroom/react/form/input';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { Select } from '@gitroom/react/form/select';
import { MultiSelect } from '@gitroom/react/form/multi.select';
import { Button } from '@gitroom/react/form/button';
import { useIntegration } from '@gitroom/frontend/components/launches/helpers/use.integration';
import {
  LinkedinDto,
  linkedinJobFunctions,
  linkedinSeniorities,
} from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/linkedin.dto';
import { LinkedinPreview } from '@gitroom/frontend/components/new-launch/providers/linkedin/linkedin.preview';

// The options of the poll, 2 to 4
const PollOptions = () => {
  const t = useT();
  const { watch, setValue, register, formState } = useSettings();
  register('poll_options');
  const saved: string[] = watch('poll_options') || [];
  const options = saved.length > 1 ? saved : [saved[0] || '', ''];
  const save = (list: string[]) =>
    setValue('poll_options', list, { shouldValidate: true, shouldDirty: true });

  return (
    <div className="flex flex-col gap-[8px] mb-[16px]">
      {options.map((option, index) => (
        <div key={index} className="flex gap-[8px] items-end">
          <div className="flex-1">
            <Input
              label={t('poll_option', 'Option {{number}}', {
                number: index + 1,
              })}
              name={`poll_option_${index}`}
              disableForm={true}
              removeError={true}
              maxLength={30}
              value={option}
              onChange={(e) =>
                save(options.map((p, i) => (i === index ? e.target.value : p)))
              }
            />
          </div>
          {options.length > 2 && (
            <Button
              type="button"
              secondary={true}
              onClick={() => save(options.filter((_, i) => i !== index))}
            >
              {t('remove', 'Remove')}
            </Button>
          )}
        </div>
      ))}
      {!!formState.errors?.poll_options && (
        <div className="text-red-600 dark:text-red-400 text-[12px] leading-[16px]">
          {String(formState.errors.poll_options.message || '')}
        </div>
      )}
      {options.length < 4 && (
        <div>
          <Button
            type="button"
            secondary={true}
            onClick={() => save([...options, ''])}
          >
            {t('add_option', 'Add option')}
          </Button>
        </div>
      )}
    </div>
  );
};

// Only a Page can choose who sees a post
const Audience = () => {
  const t = useT();
  const { watch, setValue, register } = useSettings();
  register('target_seniorities');
  register('target_functions');

  return (
    <div className="flex flex-col mt-[8px]">
      <div className="text-[13px] leading-[18px] text-textItemBlur mb-[12px]">
        {t(
          'linkedin_audience_hint',
          'Audience (optional): only the matching followers see the post. LinkedIn refuses an audience of 300 members or fewer.'
        )}
      </div>
      <Input
        label={t('linkedin_target_locations', 'Location numbers')}
        placeholder="102713980, 103644278"
        {...register('target_locations')}
      />
      <div className="text-[12px] leading-[17px] text-textItemBlur mb-[16px]">
        {t(
          'linkedin_target_locations_hint',
          'Search jobs in a place on LinkedIn: its number is after geoId= in the address. India is 102713980, the United States 103644278.'
        )}
      </div>
      <MultiSelect
        label={t('linkedin_target_seniorities', 'Seniority')}
        name="target_seniorities"
        options={linkedinSeniorities}
        value={watch('target_seniorities') || []}
        onChange={(value) =>
          setValue('target_seniorities', value.map(String), {
            shouldValidate: true,
            shouldDirty: true,
          })
        }
      />
      <MultiSelect
        label={t('linkedin_target_functions', 'Job function')}
        name="target_functions"
        options={linkedinJobFunctions}
        value={watch('target_functions') || []}
        onChange={(value) =>
          setValue('target_functions', value.map(String), {
            shouldValidate: true,
            shouldDirty: true,
          })
        }
      />
    </div>
  );
};

const LinkedInSettings = () => {
  const t = useT();
  const { watch, register } = useSettings();
  const { integration, value } = useIntegration();
  const hasPdf = !!value?.[0]?.image?.some((p) => hasExtension(p?.path, 'pdf'));
  const isCarousel = watch('post_as_images_carousel');
  const attachment = watch('attachment');

  return (
    <div className="mb-[20px]">
      {!hasPdf && (
        <Checkbox
          variant="hollow"
          label={t('post_as_images_carousel', 'Post as images carousel')}
          {...register('post_as_images_carousel', {
            value: false,
          })}
        />
      )}
      {(isCarousel || hasPdf) && (
        <div className="mt-[10px]">
          <Input
            label={
              hasPdf
                ? t('pdf_title', 'Title of the PDF, shown on LinkedIn')
                : t('carousel_name', 'Carousel slide name')
            }
            placeholder="slides"
            {...register('carousel_name')}
          />
        </div>
      )}
      <div className="mt-[16px]">
        <Select
          label={t('linkedin_attachment', 'Add to the post')}
          {...register('attachment', {
            value: 'none',
          })}
        >
          <option value="none">{t('nothing', 'Nothing')}</option>
          <option value="link">{t('link_card', 'Link card')}</option>
          <option value="poll">{t('poll', 'Poll')}</option>
        </Select>
      </div>
      {attachment === 'link' && (
        <>
          <Input
            label={t('link_card_url', 'Link')}
            placeholder="https://"
            {...register('link_url')}
          />
          <Input
            label={t('link_card_title', 'Title')}
            placeholder={t('link_card_from_page', 'Read from the page')}
            {...register('link_title')}
          />
          <Input
            label={t('link_card_description', 'Description')}
            placeholder={t('link_card_from_page', 'Read from the page')}
            {...register('link_description')}
          />
          <div className="text-[12px] leading-[17px] text-textItemBlur mb-[16px]">
            {t(
              'link_card_image_hint',
              'The image of the post is the picture of the card. Without one, the picture of the page is used.'
            )}
          </div>
        </>
      )}
      {attachment === 'poll' && (
        <>
          <Input
            label={t('poll_question', 'Question')}
            maxLength={140}
            {...register('poll_question')}
          />
          <PollOptions />
          <Select
            label={t('poll_duration', 'Poll length')}
            {...register('poll_duration', {
              value: 'THREE_DAYS',
            })}
          >
            <option value="ONE_DAY">{t('one_day', '1 day')}</option>
            <option value="THREE_DAYS">{t('three_days', '3 days')}</option>
            <option value="SEVEN_DAYS">{t('one_week', '1 week')}</option>
            <option value="FOURTEEN_DAYS">{t('two_weeks', '2 weeks')}</option>
          </Select>
        </>
      )}
      {integration?.identifier === 'linkedin-page' && <Audience />}
    </div>
  );
};
export default withProvider<LinkedinDto>({
  postComment: PostComment.COMMENT,
  minimumCharacters: [],
  SettingsComponent: LinkedInSettings,
  CustomPreviewComponent: LinkedinPreview,
  dto: LinkedinDto,
  maximumCharacters: 3000,
});
