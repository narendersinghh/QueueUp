# Page and interaction patterns

"(judgement)" marks a rule reasoned from the research for QueueUp, without a study behind it.

## Pages

| Page | It answers | Needs | Avoid |
|---|---|---|---|
| Home | What needs me now? | Needs attention with one fix each, next posts, create a post | A wall of numbers, long set-up lists |
| Calendar | What goes out when? | Week for work, month for gaps, click a slot, move without dragging, "+N more", time zone | Dragging as the only way, colour-only status |
| Create post | What, where, when? | Client, channels, one text adapted per channel, live limits, preview, saved draft | Stacked dialogs, losing text on a click outside |
| Creatives | Whose turn is it? | Board in the order of the work, counts, a menu to move, note when changes are asked | Too many states |
| Agent | Help me do this | Examples from real data, a preview card, Stop | Publishing without asking |
| Analytics | How did it go? | Client and period on top, line and bar charts | Doughnuts, gauges |
| Media | Where is that file? | Search, client and type filters, load more, bulk bar | Losing the scroll position |
| Settings | Change one thing | Groups named in users' words, current value visible, one way of saving per form | "General", "Advanced" as a bucket |
| Logs | What happened? | Newest first, filters, plain reason, details on demand | IDs and codes first |
| Client approval | Is this right? | No sign-in, real preview, two clear buttons, end message | App menus, jargon |

(The table is judgement built on the findings below.)

## Navigation

- Keep the main menu visible with words. In a test with 179 people hidden menus were used far less, and desktop tasks took at least 39% longer ([NN/g](https://www.nngroup.com/articles/hamburger-menus/)).
- There is no proven maximum number of entries. Group by the user's jobs, daily ones first, rare ones at the bottom.
- Broad and shallow beats deep. Breadcrumbs only from the third level.
- Back closes what looks like a page or overlay, and undoes a filter or date change. Keep page, client, date, view and filters in the address ([Baymard](https://baymard.com/blog/back-button-expectations)).
- Search (Ctrl or Cmd + K) speeds up people who know it. Everything in it also exists somewhere visible.
- Never reorder a menu by itself. Let people pin.

## Home

- Order: needs attention, coming up, start something, a few numbers that link on (judgement).
- A row in "needs attention": what, which client and channel, since when, one button that fixes it. Worst first: failed posts, disconnected channels, approvals close to their time, empty days.
- Nothing to do is good news: say so in one line.
- By role: designers see changes asked, managers see approvals, everybody allowed sees failures.

## Forms and settings

- Label above the field, one column, never a placeholder as the label.
- Check on leaving a field, not while typing and not before. Once an error shows, check on every key and remove it as soon as it is right. In a small 2009 test this gave fewer errors and more success ([A List Apart](https://alistapart.com/article/inline-validation-in-web-forms/)). GOV.UK prefers checking only on submit; that fits one-time public forms better than daily work.
- Do not flag an empty field because someone tabbed past it. Flag it on submit.
- Text and grouped fields: one Save button that stays clickable and says what is wrong. A single switch saves at once. Never both in one form ([Primer](https://primer.style/ui-patterns/saving)).
- Settings: show the current value, most used first, split when a screen has more than about 15 entries ([Android](https://source.android.com/docs/core/settings/settings-guidelines)).
- Lists longer than the screen get a search field, recent ones on top.

## Dialog, side panel, page, inline

1. Must they see what is behind it? Side panel.
2. Short and blocking? Dialog.
3. Long, complex or many parts? A page or a full screen with its own address.
4. One value? Edit in place.

- No dialog on a dialog, no tabs or steps inside a small dialog, no dialog for errors or news ([Smashing](https://www.smashingmagazine.com/2026/03/modal-separate-page-ux-decision-tree/)).
- Close button, Esc and Back work. If text would be lost, keep a draft or ask.
- Steps (wizard) only for rare set-up in a fixed order, such as connecting a channel. Writing a post is not one: text, files and channel limits depend on each other.

## Create post

- Client, then its channels, whole client selectable in one click. Going across clients is a separate, labelled act.
- One shared text, a tab per network to adapt it. Mark adapted tabs and allow going back to the shared text.
- Disconnected channels are apart, with Reconnect.
- One main button whose label follows the choice: "Schedule for Fri 5 Jan, 10:00", "Publish now". Save draft is quieter, the rest in a menu.
- Drafts save by themselves, and it says so.

## Lists, tables, boards

- List or table to find and compare, grid for pictures, board for moving work along.
- First column is a name people know. Filters show that they are on, with "Clear filters".
- Main row actions are visible; the rest in a "more" menu, delete last and apart. Never hide the reason for visiting the row (Approve, Reconnect) in the menu.
- Bulk: a bar appears on selection with the count, about 5 actions, and says whether "all" is this page or everything.
- Paging or "Load more" when people look for something. Endless scrolling only for browsing.
- Lists do not jump while someone reads.

## Calendar

- Click an empty slot: create a post with that date, time and client. Past slots say why not.
- Move by dragging, and also by a menu entry "Change time". Required by WCAG 2.5.7; a keyboard way alone does not count ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)). After it: old and new time, with Undo.
- A post on five channels is one entry with a count. Status has an icon or text.
- "+N more" opens the day. Failed posts come first and are never hidden in it.
- One line states the time zone. Pickers show the city and offset, never the offset alone.
- Phone: a list by day, not a tiny grid (judgement).

## Approval

- No sign-in for clients. Name asked once and remembered. Link can be switched off.
- Show the post as it will look, with date and time zone.
- Two buttons: approve, ask for changes. A note is needed for changes only.
- Approval belongs to a version. Editing after it returns the item to review and says so.
- Say who can read a note: "Team only" or "Client can see". Team only is the default.

## Empty, loading, feedback, permission

- Empty: what will show here, and the button that starts it. A filter without results names the filters. Never say "nothing here" while loading.
- Nothing under 1 second, then a spinner for a part or a skeleton with the real layout for a page. Over 10 seconds: progress, cancel, and let them leave.
- Success is the change on the screen. A short message only if the result is elsewhere, or for Undo. Problems stay on the page.
- Teach in place. Tutorials did not raise success in a test with 70 people and made tasks feel harder ([NN/g](https://www.nngroup.com/articles/mobile-tutorials/)). A set-up list has 5 steps at most, ticks itself off and can be closed.
- Never possible for this role: hide. Possible after a step or by an admin: show it and say how. Not possible right now: say why next to it.

## Buttons

- Verb and object, 1 to 3 words, sentence case. Title, button and message use the same verb.
- Destructive actions apart from others, with words, never the default.
- Do not grey out a button without a visible reason.
