import { FC, Fragment } from 'react';
import type { HelpTopic } from '@gitroom/frontend/components/help/help.guides';

// **words** are the name of a button, a tab or a page
const Labels: FC<{ text: string }> = ({ text }) => (
  <>
    {text.split('**').map((part, index) =>
      index % 2 ? (
        <strong key={index} className="font-[600] text-newTextColor">
          {part}
        </strong>
      ) : (
        <Fragment key={index}>{part}</Fragment>
      )
    )}
  </>
);

// One answer, the same in the help panel and on the documentation pages
export const HelpTopicText: FC<{ topic: HelpTopic }> = ({ topic }) => (
  <div className="flex flex-col gap-[10px] text-[14px] leading-[1.6] text-textItemBlur">
    {!!topic.text && (
      <p>
        <Labels text={topic.text} />
      </p>
    )}
    {!!topic.steps?.length && (
      <ol className="list-decimal ps-[20px] flex flex-col gap-[6px] marker:font-[600]">
        {topic.steps.map((step) => (
          <li key={step} className="ps-[4px]">
            <Labels text={step} />
          </li>
        ))}
      </ol>
    )}
    {!!topic.tip && (
      <p className="rounded-[10px] bg-boxFocused text-newTextColor px-[12px] py-[9px]">
        <Labels text={topic.tip} />
      </p>
    )}
  </div>
);
