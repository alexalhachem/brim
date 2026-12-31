# Brim: the plan

A personal app that runs the day: university, tasks, habits and focus. "Brim" is a working name.

## The idea
1. **Today says one thing.** The next thing to do is large. Everything else is quiet below it.
2. **The sun crosses the sky.** Each finished item moves a small sun along its arc over the sea. There are no points or badges.
3. **The sea shows flow.** The water at the horizon is still after quiet days and rolls after consistent ones. It is the only measure of consistency across the app: five words, no numbers, nothing to collect.
4. **The day gets closed.** It closes only once every open task has an answer: done, tomorrow or deleted. Then three priorities are picked for tomorrow.
5. **Strict about deciding, forgiving about missing.** One missed day never ends a run. Two in a row do. On a rough day, only the priorities count. An all-or-nothing app gets deleted after the first bad week.

## What there is
- **A task is anything to get done.** It has one type (Uni, Personal, Chores, Work, or your own) and happens once, on chosen weekdays, or every few days. A repeating one can have a last day. A chore is a task, not a thing of its own.
- **A habit is only about discipline.** It runs on chosen weekdays, never ends, and counts how often it was done in a row.
- **Every thing has one home.** Today shows what counts now. Tasks holds every task, by when it is on. Habits holds the habits. Uni holds exams, the timetable and courses on one page. Homework is a task, and is also listed on the page of its course.
- **The + button always opens the same form**, with a switch between task and habit. The screen it was opened from only fills in what is likely.
- Every tab shows its name. An icon alone is not enough.

## Rules worth knowing
- A repeating task has one open copy. Finishing it adds the next one, so nothing piles up.
- On chosen days it shows up on those days only. A missed one waits for its next day. Homework is different: a missed deadline stays until it is done.
- "Every few days" counts from the last time it was done, and waits until it is.
- A repeating task can be skipped once, moved to tomorrow, or deleted for good. Closing the day offers to skip it, never to delete it.
- A day ends at 4 am, so finishing something at 1 am counts for the evening before.
- Flow rises with full days. Four finished things make one. Long tasks count for their length, 25 minutes of focus counts as one thing, two hours of class take the place of one, and habits fill at most half.
- Two good weeks with a rest day each reach deep flow. One quiet day a week barely matters, several do, even spread out. Closing the day halves the cost, and a rough day costs nothing if something got done. Today can only add, and finishing more never lowers it.
- At most three priorities a day.
- A class takes over the top of Today 20 minutes before it starts.
- Today lists only the classes still to come. The timetable keeps the whole week and shows the free time between classes.
- Dates, lengths and repeats typed at the end of a title are understood ("Essay Friday 45 min", "Dishes every Mon and Fri", "Study every weekday until the 15th"). For coursework a day means the deadline, for anything else the day to do it. The form always shows what it understood and can keep the text as written.
- Picking a day shows what that day already holds.
- Revision for an exam is one session per topic, in order, on the lighter days before it, and a last session over everything the day before. Missed sessions can be given new days in one tap. Sessions planned for later stay with their exam and out of the lists.
- An exam within 14 days without revision shows under "Coming up".
- Repeating homework that ends in a number counts up: "Problem set 4" becomes "Problem set 5".
- Today warns when time estimates do not fit between now and 22:00, minus classes. One tap then moves the least urgent tasks to tomorrow, never a priority or something that is due.
- Pulling a task to the left moves it to tomorrow. Every move can be undone.
- During a class, Today offers to add homework for it. New coursework picks the course being taught, up to half an hour after class, and can be due before the next class in one tap.
- A course has its own page with its open work and its classes.
- Closing a form with something typed offers it back.

## Why flow moves at this pace
No study measures "flow over weeks", so this is a model built on the closest evidence. The numbers are at the top of the flow part in `src/data/plan.ts`.
- **Two weeks to get deep.** Sustained attention improved after two weeks without mobile internet ([Castelo and others, 2025](https://academic.oup.com/pnasnexus/article/4/2/pgaf017/8016017)). Two weeks of mindfulness classes reduced mind-wandering in 48 students ([Mrazek and others, 2013](https://journals.sagepub.com/doi/10.1177/0956797612459659)).
- **Fast at first, then slower.** Habits form along such a curve and took 66 days on average, from 18 to 254 ([Lally and others, 2009](https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit)). After that long, flow fades half as fast.
- **One missed day hardly counts, many do.** From the same study ([summary](https://bps.org.uk/research-digest/how-form-habit)).
- **Our own choices, not research:** four things for a full day, the names of the levels, how fast flow fades, and that closing a day halves the cost. Adjust them after a month of real use.

## Design
- The backdrop is a sky over the sea that follows the real time: morning, midday, evening, night. Closing the day brings the night. Settings can fix one sky.
- Morning and midday use dark text on pale frosted panels. Evening and night use white text on deep ones. All values are in `src/styles/tokens.css`.
- The next thing to do sits on the most solid panel, everything below it on quieter ones.
- One typeface, Hanken Grotesk: thin for numbers, medium for text. Actions are pills, black or white.
- The sun is the only warm accent. Motion confirms an action, shows time passing or shows flow, nothing else.
- The icon is a bowl filled to the brim with the sun above it. It also reads as the sun over the sea. `public/icon.svg` is the original of all sizes.
- The skies are our own renders, not photos. `tools/sky/sky.html` holds the renderer.
- Things leave the way they came: sheets slide down and can be pulled down, lists glide together when something is finished.
- Numbers are set with minus and plus buttons, so the keyboard stays closed. Forms show the essentials first.
- An iPhone always draws its clock in white, so the sky deepens towards the top, and the page dissolves into it while scrolling.
- Since iOS 26 an iPhone also blurs installed web apps up to 40px below the clock, and a page cannot turn that off. Content starts below that line (`--top` in `tokens.css`); only the sky lies under it.
- Only the floating bar uses blur. Blurring every panel would make scrolling stutter.
- One way to switch views everywhere, a bar with the choices in it. Settings that belong together share one card.
- A single class or exam is one row. Two or more sit side by side.
- Tried and dropped: a scroll-driven animation for the fade behind the clock. Browsers keep its last state on pages too short to scroll.
- Tried and dropped: a row of seven round day buttons under each habit. Nobody could tell what they meant. The list now says it in words, and the days are named switches on the habit's own page.
- Tried and dropped: chores as a third kind of thing, and a Uni page with three views. Both made it unclear where something belongs.
- Tried and dropped: a dark red level that rose behind the screen. It read as a glitch.

## Status
### Version 1 (built)
- [x] Today, with next action, minimum day and closing the day
- [x] Weekly timetable, courses, homework, exams, revision
- [x] Tasks with areas, deadlines, estimates and a smallest first step
- [x] Habits
- [x] Tasks that repeat on chosen days, with a last day (chores are tasks)
- [x] Focus: pomodoro, timer, count up
- [x] Works offline, backup and restore, phone and computer layouts
- [x] Revision planner
- [x] Tasks typed in one line, and how full a day is
- [x] Flow
- [x] On GitHub and published: https://alexalhachem.github.io/brim/
- [x] Runs on the real iPhone (iPhone 13, iOS 27)
- [ ] Still to confirm there: clock on light skies, focus sound

### Version 2 (next)
- [ ] Sync between phone and computer, with a private login
- [ ] A separate gym app with its own ranking (training and food). It gets its own repository.
- [ ] Reminders (these need the same small server as sync), or calendar export

### Later, only if missed
Grades, notes, statistics, a separate Work tab.

## Known limits
- Data lives only on the device it was entered on, until sync exists.
- Data from earlier versions is converted once (`src/data/upgrade.ts`), and the old copy stays in the browser's storage as `brim.db.before-update`.
- Apple does not let web apps vibrate from code since iOS 26.5, so a tick cannot be felt.
- An iPhone will not let a web app ring from a locked screen. The timer keeps the screen on instead, and the time stays correct either way.

## Code
```
src/
  data/      what is stored, the rules for a day, and their tests (no screens in here)
  today/     Today and closing the day
  uni/       timetable, courses, coursework
  tasks/     task lists, task form, types
  habits/    habits
  focus/     the timer and its screen
  settings/  sound and backups
  sky/       the backdrop and which one to show
  ui/        shared pieces: sheets, checkboxes, the sun's arc
  styles/    design values and styles
```
`demo/` builds a clickable preview with sample data (`npm run demo`). It is not part of the real app.

React, TypeScript and Vite. No other runtime libraries except the icon set and the font.
