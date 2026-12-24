# Reviewing and redesigning

Reviews by an AI are useful but not reliable alone: in two studies 17 to 24% of the findings were false, mostly guesses from still pictures about things they cannot show ([1](https://arxiv.org/html/2506.16345v1), [2](https://arxiv.org/html/2510.17056v1)). Human experts also disagree often. So: use the live app, look several times, and try to prove yourself wrong.

## Review

1. Write 5 to 8 tasks as goals with a start and a visible end, for each role.
2. Do each in the browser, at desktop and phone width. Picture of every step. Note steps, decisions, fields, waits and dead ends.
3. At each step: would a new person know what to do? After doing it, would they know it worked?
4. Three separate looks, best by separate helpers who do not see each other's results: flow and structure; words; states and recovery (empty, loading, error, no permission, long text, many items).
5. Write down for each finding: screen, element, picture or code line, which task suffers, what goes wrong, the fix, and whether you saw it, read it in code, or guess.
6. Try to disprove each one. Drop what cannot be shown. Merge by cause.
7. Look on purpose for what AI reviews miss: undo and cancel, things to remember across screens, bulk work, recovery from errors.
8. Rate: 0 no problem, 1 cosmetic, 2 small, 3 large, 4 must be fixed first. Use the mean of the three looks.
9. Say plainly that it was a review, not a test with users. Never report a satisfaction score from an imagined user.

## Order of work

- Wrong client, wrong time, lost work and silent failures first, whatever the score. Then severity times how often times how many people, divided by effort. It sorts; it does not measure.
- Broken or misleading, then words, then flow, then consistency, then decoration.
- Shared parts first (tokens, buttons, dialogs, empty and error states), then one task from start to end. No flow that is half old and half new.

## Changing a live app

- Small steps by default. A dated look alone is a weak reason for a big change ([NN/g](https://www.nngroup.com/articles/radical-incremental-redesign/)).
- Keep addresses, menu positions, saved choices and known words. If something moves, say where it went.
- A big visible change: say why, let people go back for a while, listen, fix fast.

## Compare

- Same tasks, data and sizes before and after. Pictures side by side.
- Say what became worse too. Accept only if no main task got less clear and nothing was lost: features, contrast, keyboard, phone.
- Fewer clicks is not the goal if each screen gets harder.

## With real people

5 per round, fix, repeat; one group of 5 found on average 85% of the problems, but between 55% and nearly all. Ask them to do a task, not for an opinion. Good first tests: schedule one post for a client; find and fix a failed post; a client approves on a phone.
