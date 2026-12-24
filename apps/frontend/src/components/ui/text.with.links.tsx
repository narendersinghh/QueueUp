import { FC, Fragment } from 'react';

// Plain text whose web addresses can be clicked, for a reason or a note that
// says where to fix something
export const TextWithLinks: FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(/(https:\/\/[^\s]*[^\s.,;:)])/).map((part, index) =>
      index % 2 ? (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline break-all"
        >
          {part}
        </a>
      ) : (
        <Fragment key={index}>{part}</Fragment>
      )
    )}
  </>
);
