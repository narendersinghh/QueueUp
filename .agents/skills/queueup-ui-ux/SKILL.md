---
name: queueup-ui-ux
description: Researched UI and UX rules for QueueUp, the social media scheduler for agencies. Use it before you design, build, change, review or write text for anything people see in QueueUp, such as a page, dialog, form, menu, button, empty state, error, email, the AI agent or the client approval page. Also use it for requests such as "make it simpler", "make it beautiful", "it looks off", "too many clicks", "users are confused", colours, dark mode, spacing, fonts or mobile, even when nobody says "UX".
---

# QueueUp UI and UX

QueueUp is used all day by agency people who are not technical: managers, designers, content creators and their clients. Many read English as a second language. The worst things that can happen to them are a post on the wrong client's channel, a post that fails without anyone noticing, and lost work. A good change makes one of those less likely, or makes a daily task clearer. Looks come from the same care: fewer things, aligned, consistent.

## How to work

1. **Name the job.** Who is on this screen, what do they want, how often? Write it as a goal with an end you can see: "Schedule one post to two channels of client X for Friday 10:00".
2. **Look at the real thing.** Open the page in a browser with real-looking data, as the right role, at desktop and phone width. Code and guesses hide what people see.
3. **Ask what can go.** People asked to improve something nearly always add. First ask what can be removed, merged, prefilled or said once. Simplify things; do not just hide them.
4. **Follow the page's pattern** in `references/patterns.md`, and reuse the components and colour tokens that exist. A second way of doing the same thing makes the app harder to learn.
5. **Build every state:** empty, loading, error, no permission, long names, many items, one item.
6. **Check** with the list at the end, in all three themes. For a review or a redesign follow `references/review.md`.

Work in small steps on proven problems. People rely on where things are: keep main menu positions, addresses and known words unless there is a clear reason.

## The rules that matter most

**Client first.** Choosing the client comes before the channels, and then only that client's channels are offered. The client's name stays visible while someone writes, and is in the final button or beside it: "Schedule to 3 channels for Acme". A warning alone does not stop a tired expert; a picker that cannot mix clients by accident does.

**One main action.** One filled blue button per page or dialog, labelled with a verb and its object. Everything else is quieter. Three loud buttons are the same as none.

**Status is always true and always the same.** One plain word for each state, the same everywhere, with icon or text as well as colour. Say whose turn it is.

**Failure is a main flow.** Say what happened, to which client and channel, why in plain words, what did go out, and offer the button that fixes it. It stays visible until it is solved. A message that disappears is not enough.

**Nothing to remember.** What is needed for a decision is on the screen where it is made: client, channels, date, time, time zone.

**Two levels at most.** A page and one "more" step. No dialog on a dialog. The door names what is behind it ("First comment, tags, location", not "Advanced") and shows when something behind it is set.

**Undo before asking.** Do reversible things at once and offer Undo. Ask only before what is public, cannot be undone, or hits many items; name the item and the result, and label the buttons with the outcome. Questions that come all the time are clicked away unread. A dialog asks before closing only if work would be lost.

**Catch it early.** Limits and wrong files show next to the channel while people write. Check a field when they leave it, and clear the error the moment it is right. Keep what they typed.

**Prefill what the system can know**, visible and editable. Never prefill a guess that would publish or choose the client.

**Labels are visible.** Menu icons always have their word. An icon alone is only for close, search and "more", with an accessible name.

**Each role lands on its own work**, and can still reach everything it is allowed to use. Do not hide features to look simple: most people want rare ones tucked away, not gone.

**Plain words.** Short sentences, everyday verbs, one word per thing. See `references/writing-and-ai.md`.

## Look

Details, tokens and ratios are in `references/visual.md`. In short:

- Neutrals do almost all the work. Blue `#101ec5` means "act here" or "selected". Yellow `#f5d708` is a rare highlight on dark. Red, amber and green are only for status.
- Dark surfaces are near black with one soft light of brand blue in the top left corner of the navigation. One, still, never behind forms or tables.
- `#101ec5` is unreadable as text, icon or line on dark (1.9:1), and yellow is unreadable on white (1.4:1).
- Separate with space first, then a background step, then a thin line. No card inside a card.
- Inter Tight for headings, Inter for the rest. Never negative letter spacing. Cards in a row have equal height, or use masonry.
- No decoration without a reason: no gradient text, glowing buttons, glass, pulsing dots or animated backgrounds.

## Do not claim these

They are often quoted but wrong or unproven, so do not use them to justify a design: at most 7 menu items, everything within 3 clicks, "Hick's law says show fewer options", fewer choices always work better, 400 ms as a proven limit, thumb zone maps, skeletons proven to feel faster, dark mode proven worse with astigmatism, design for the F pattern, beautiful means usable. Sources and what holds up instead: `references/evidence.md`.

## Check before you finish

1. Is it clear within 5 seconds what the page is for and what to do first?
2. One main button?
3. Are client, channels, date, time and time zone visible where they matter?
4. Does the final button say what happens, and for whom?
5. Same words and colours for a status as elsewhere, never colour alone?
6. At most two levels, and nothing important hidden?
7. Undo where possible, a question only where needed?
8. Do errors say what, why and how to fix it, with input kept?
9. Empty, loading, error, no permission and long text all look right?
10. Text contrast 4.5:1, control outlines, icons and focus 3:1, in light, dark and mix?
11. Works at 320 px wide, by keyboard, and without dragging? Targets at least 24 px, 44 px on touch?
12. Do edges line up, with 4 text sizes or fewer, and does every border and icon have a reason?
13. What did you remove?

## References

| File | Read it when |
|---|---|
| `references/patterns.md` | You build or change a page, form, dialog, list, calendar or menu |
| `references/visual.md` | You touch colour, theme, type, spacing, cards, icons or motion |
| `references/writing-and-ai.md` | You write any text, or work on the AI agent |
| `references/access-mobile-speed.md` | You build a control, a phone layout, or anything that takes time |
| `references/review.md` | You audit a page, plan a redesign or compare before and after |
| `references/evidence.md` | You need to justify a decision, or someone quotes a "UX law" |
