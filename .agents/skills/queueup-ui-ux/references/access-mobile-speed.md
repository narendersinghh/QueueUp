# Access, phones, speed

Target: WCAG 2.2 AA. **Must** is required by it, the rest is advice.

## Must

- Text 4.5:1, large text 3:1. Outlines of controls, states and meaningful icons 3:1.
- Never colour alone.
- Visible focus, not hidden under sticky bars (`scroll-padding`).
- Targets at least 24 by 24 px. Use 44 on touch and on the approval page.
- Whatever can be dragged also works with clicks. A keyboard way alone does not pass.
- Works at 320 px wide without scrolling sideways (a calendar grid may, its toolbar may not).
- Every field has a label, every icon button a name. These and low contrast are the most common faults on the web ([WebAIM 2026](https://webaim.org/projects/million/)).
- Never block paste or password managers. Use `autocomplete` (`current-password`, `new-password`, `one-time-code`).
- Messages are announced (`role="status"`) without moving focus.
- One-letter shortcuts can be switched off, and do nothing while typing.
- Nothing important disappears on a timer.

## Which control

- Runs an action: menu button. Picks a value: select or combobox. Goes to a page: link. Holds fields or search: dialog or popover, not `role="menu"`.
- Dialog: named, focus stays inside, Esc closes, focus returns to what opened it. For something that cannot be undone, focus the safe button.
- Tabs: one stop, arrows move. Half a pattern is worse than plain HTML: if arrow keys are not built, do not claim `role="grid"` or `role="menu"`.
- Patterns: [ARIA guide](https://www.w3.org/WAI/ARIA/apg/patterns/). It is advice, not a standard.

## Phones

- People prefer to look at and touch the middle of the screen; edges need larger targets ([Hoober](https://www.uxmatters.com/mt/archives/2017/03/design-for-fingers-touch-and-people-part-1.php)).
- Show the 3 to 5 main places instead of hiding all in a menu, if a phone layout is reworked. The evidence for this is moderate.
- Tables: keep the first column, or turn rows into entries.
- Fields with at least 16 px text, or iPhones zoom in. Right keyboard: `type="email"`, `inputmode="numeric"`.
- The client approval page is opened on phones first: one column, two large buttons, no sign-in.

## Speed

- 0.1 s feels instant, 1 s keeps the thought, 10 s is the limit of attention ([NN/g](https://www.nngroup.com/articles/response-times-3-important-limits/)).
- Every click shows a reaction within 0.1 s.
- Good values: main content in 2.5 s, reaction to input 200 ms, layout shift 0.1 ([web.dev](https://web.dev/articles/defining-core-web-vitals-thresholds)).
- Show the result at once for moving, renaming, switching and commenting. If it fails, put it back and say why. Not for publishing, approving, connecting or paying: say "done" only when it is.
- Keep the old data while the next loads. Reserve the size of pictures.
