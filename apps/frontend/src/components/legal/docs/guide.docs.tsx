import { FC } from 'react';
import { H } from '@gitroom/frontend/components/legal/legal.templates';
import {
  HELP_GUIDES,
  HelpTopic,
} from '@gitroom/frontend/components/help/help.guides';
import { HelpTopicText } from '@gitroom/frontend/components/help/help.text';

const Topics: FC<{ topics: HelpTopic[] }> = ({ topics }) => (
  <>
    {topics.map((topic) => (
      <section
        key={topic.id}
        id={topic.id}
        className="scroll-mt-[20px] py-[20px] border-t border-newTableBorder"
      >
        <h2 className="font-heading text-[18px] font-[600] mb-[8px]">
          {topic.title}
        </h2>
        <HelpTopicText topic={topic} />
      </section>
    ))}
  </>
);

export const GuideDocs: FC<{ page: string }> = ({ page }) => {
  const guide = HELP_GUIDES.find((p) => p.key === page)!;
  return (
    <>
      <Topics topics={guide.topics} />
      {!!guide.creative && (
        <>
          <H>For graphic designers and content creators</H>
          <Topics
            topics={guide.creative.filter(
              (topic) => !guide.topics.some((p) => p.id === topic.id)
            )}
          />
        </>
      )}
    </>
  );
};
