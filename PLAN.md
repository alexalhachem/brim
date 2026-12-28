# Brim: the plan

A personal app that runs the day: university, to-dos, habits, chores and focus. "Brim" is a working name.

## The idea
1. **Today says one thing.** The next thing to do is large. Everything else is quiet below it.
2. **The day fills up.** Each finished item raises the oxblood level behind the screen. There are no points, badges or rings.
3. **The day gets closed.** It closes only once every open task has an answer: done, tomorrow or deleted. Then three priorities are picked for tomorrow.
4. **Strict about deciding, forgiving about missing.** One missed day never ends a run. Two in a row do. On a rough day, only the priorities count. An all-or-nothing app gets deleted after the first bad week.

## Rules worth knowing
- A day ends at 4 am, so finishing something at 1 am counts for the evening before.
- At most three priorities a day.
- Habits run on chosen weekdays. Chores come back a number of days after they were last done.
- A class takes over the top of Today 20 minutes before it starts.
- Today warns when time estimates do not fit between now and 22:00, minus classes.

## Design
- One typeface: Hanken Grotesk. One dark theme: near-black, oxblood, warm white. All values are in `src/styles/tokens.css`.
- The rising level is the only decorative element. Other motion only confirms an action.
- No cards around content, no gradients, no glass, no emoji.

## Status
### Version 1 (built)
- [x] Today, with next action, minimum day and closing the day
- [x] Weekly timetable, courses, homework, exams, revision
- [x] Tasks with areas, deadlines, estimates and a smallest first step
- [x] Habits and chores
- [x] Focus: pomodoro, timer, count up
- [x] Works offline, backup and restore, phone and computer layouts
- [ ] On GitHub, published, and tested on the real iPhone

### Version 2 (next)
- [ ] Revision planner: enter an exam and its topics, get sessions spread over the days before it
- [ ] Sync between phone and computer, with a private login
- [ ] Reminders (these need the same small server as sync), or calendar export
- [ ] Repeating tasks

### Later, only if missed
Grades, notes, statistics, a separate Work tab, a light theme.

## Known limits
- Data lives only on the device it was entered on, until sync exists.
- An iPhone will not let a web app ring from a locked screen. The timer keeps the screen on instead, and the time stays correct either way.

## Code
```
src/
  data/      what is stored, the rules for a day, and their tests (no screens in here)
  today/     Today and closing the day
  uni/       timetable, courses, coursework
  tasks/     task lists, task form, areas
  habits/    habits and chores
  focus/     the timer and its screen
  settings/  sound and backups
  ui/        shared pieces: sheets, checkboxes, the rising level
  styles/    design values and styles
```
`demo/` builds a clickable preview with sample data (`npm run demo`). It is not part of the real app.

React, TypeScript and Vite. No other runtime libraries except the icon set and the font.
