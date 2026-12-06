'use client';

import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { ReactTags } from 'react-tag-autocomplete';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { INSTAGRAM_MAX_USER_TAGS } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/instagram.dto';

interface UserTag {
  username: string;
  x: number;
  y: number;
}

// People tagged in the photo, by username: Instagram places each tag at x/y
// (0 to 1) on the photo, the center when only the username is given
export const InstagramUserTags: FC<{
  name: string;
  label: string;
  onChange: (event: {
    target: {
      value: UserTag[];
      name: string;
    };
  }) => void;
}> = (props) => {
  const { onChange, name, label } = props;
  const { getValues } = useSettings();
  const [tagValue, setTagValue] = useState<UserTag[]>([]);
  const [suggestions, setSuggestions] = useState<string>('');
  const t = useT();

  const emit = useCallback(
    (modify: UserTag[]) => {
      setTagValue(modify);
      onChange({
        target: {
          value: modify,
          name,
        },
      });
    },
    [onChange, name]
  );

  const onDelete = useCallback(
    (tagIndex: number) => {
      emit(tagValue.filter((_, i) => i !== tagIndex));
    },
    [tagValue, emit]
  );

  const onAddition = useCallback(
    (newTag: any) => {
      const username = String(newTag?.label || '')
        .trim()
        .replace(/^@+/, '');
      if (
        !username ||
        tagValue.length >= INSTAGRAM_MAX_USER_TAGS ||
        tagValue.some(
          (p) => p.username.toLowerCase() === username.toLowerCase()
        )
      ) {
        return;
      }
      emit([...tagValue, { username, x: 0.5, y: 0.5 }]);
    },
    [tagValue, emit]
  );

  useEffect(() => {
    const settings = getValues()[name];
    if (Array.isArray(settings)) {
      setTagValue(settings);
    }
  }, []);

  const selected = useMemo(
    () =>
      tagValue.map((p) => ({
        label: p.username,
        value: p.username,
      })),
    [tagValue]
  );

  const suggestionsArray = useMemo(() => {
    return [
      ...selected,
      {
        label: suggestions,
        value: suggestions,
      },
    ].filter((f) => f.label);
  }, [suggestions, selected]);

  return (
    <div>
      <div className={clsx(`text-[14px] mb-[6px]`)}>{label}</div>
      <ReactTags
        placeholderText={t('add_a_username', 'Add a username')}
        suggestions={suggestionsArray}
        selected={selected}
        onAdd={onAddition}
        onInput={setSuggestions}
        onDelete={onDelete}
      />
    </div>
  );
};
