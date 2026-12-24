# Words and the AI agent

## Words

Simpler text raised task success from 46% to 82% for weaker readers and from 68% to 93% for stronger ones in a test with 50 people ([NN/g](https://www.nngroup.com/articles/writing-for-lower-literacy-users/)). Plain text does not annoy experts.

- Aim for 15 words a sentence, 25 at most. The important word first.
- Everyday words: "buy", "help", "about". No idioms, jokes or culture-bound phrases.
- In warnings and errors write "cannot" and "do not" in full; short forms are misread ([GOV.UK](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/)).
- No "please", "sorry", "oops", "invalid", "an error occurred" in errors ([GOV.UK](https://design-system.service.gov.uk/components/error-message/)).
- Whole sentences with placeholders, never glued from pieces. Leave room for longer text. All text goes through `t()`.

### One word per thing

channel (not integration, account, provider) · client (not customer, group) · post · draft · schedule (later) · publish (goes out) · creative (what designers and writers hand in) · approve / ask for changes · workspace · reconnect

### Templates

| Case | Form | Example |
|---|---|---|
| Error | What happened, where. Why. One action. | "This post did not go out on Instagram (Acme). The Instagram login ended. Reconnect the channel, then try again." [Reconnect] [Try again] |
| Empty field | An instruction | "Enter a name for the client" |
| Broken rule | The rule | "Use 2,200 characters or fewer for Instagram" |
| Question | Title with item and count, result, two outcomes | "Delete 3 scheduled posts? They will not go out. This cannot be undone." [Delete 3 posts] [Keep posts] |
| Empty page | What shows here, how to start | "No posts this week. Posts you schedule show here." [Create post] |
| No permission | What, who can help | "Only admins can remove a channel. Ask an admin of this workspace." |
| Success | Same verb as the button | "Schedule post" then "Post scheduled for Fri, 10:00" |
| Partly done | Both parts | "3 of 4 posts are scheduled. LinkedIn: the login ended." |

Say when work is safe: "Your draft is saved."

## AI

Based on Microsoft's 18 guidelines ([paper](https://www.microsoft.com/en-us/research/wp-content/uploads/2019/01/Guidelines-for-Human-AI-Interaction-camera-ready.pdf)), [Apple](https://developer.apple.com/design/human-interface-guidelines/generative-ai) and [Google PAIR](https://pair.withgoogle.com/chapter/explainability-trust/). The table is judgement; no controlled study was found.

- A known, repeated job is a button where the work is ("Shorten", "Suggest a time"). Chat is for open requests and work across many items, and never the only way.

| Action | What the agent does |
|---|---|
| Read, search, suggest | Does it, and says which period or client it used |
| Make or change a draft | Does it, with Edit, Undo, Try again |
| Schedule, move, change many | One preview card with client, channels, time, zone and text, then asks once |
| Publish now, delete, disconnect, write to a client, change roles, spend money | Always asks. The button says the result: "Publish to 4 channels" |

- One question for a batch, not one per post. Too many questions are approved unread.
- If client, channel or date is unclear, ask one short question.
- Show steps in users' words ("Looking at your calendar"), with Stop.
- Afterwards say what was done and what failed, with links.
- The first screen says what it can do, and offers 3 or 4 examples from real data ("Fill the empty days next week for Acme").
- Text from the AI is a normal draft that can be edited. Keep the original.
- Roles count here too: who cannot publish cannot publish through the agent.
