'use client';

import { FC, useEffect, useState } from 'react';
import { useCustomProviderFunction } from '@gitroom/frontend/components/launches/helpers/use.custom.provider.function';
import { Select } from '@gitroom/react/form/select';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { NothingToSelect } from '@gitroom/frontend/components/new-launch/providers/nothing.to.select';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

export const WhopExperienceSelect: FC<{
  name: string;
  companyId: string | undefined;
  onChange: (event: {
    target: {
      value: string;
      name: string;
    };
  }) => void;
}> = (props) => {
  const { onChange, name, companyId } = props;
  const t = useT();
  const customFunc = useCustomProviderFunction();
  const [experiences, setExperiences] = useState<any[] | undefined>();
  const { getValues } = useSettings();
  const [currentExperience, setCurrentExperience] = useState<
    string | undefined
  >();
  const onChangeInner = (event: {
    target: {
      value: string;
      name: string;
    };
  }) => {
    setCurrentExperience(event.target.value);
    onChange(event);
  };
  useEffect(() => {
    if (!companyId) {
      setExperiences(undefined);
      setCurrentExperience(undefined);
      return;
    }
    customFunc
      .get('experiences', { id: companyId })
      .then((data) => setExperiences(data || []))
      .catch(() => setExperiences([]));
  }, [companyId]);
  useEffect(() => {
    const settings = getValues()[name];
    if (settings) {
      setCurrentExperience(settings);
    }
  }, []);
  if (!companyId || !experiences) {
    return null;
  }
  if (!experiences.length) {
    return (
      <NothingToSelect
        label="Select forum"
        text={t(
          'whop_no_forums',
          'This company has no forum. Add one on Whop first.'
        )}
      />
    );
  }
  return (
    <Select
      name={name}
      label="Select forum"
      onChange={onChangeInner}
      value={currentExperience}
    >
      <option value="">{t('select_1', '--Select--')}</option>
      {experiences.map((experience: any) => (
        <option key={experience.id} value={experience.id}>
          {experience.name}
        </option>
      ))}
    </Select>
  );
};
