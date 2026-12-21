# Roadmap (source of truth, written by the project owner)

**What the app is:** a calendar / task tracker drawn as a snakes-and-ladders board. Days are squares,
tasks are objects on the board (tree, snake, ladder, log), and a token marks today.
It is **not** a dice game. There are no turns, dice or opponents.

> **Changed on 21 December 2026.** The owner asked for an overview you can understand without reading, working like
> Google Calendar and Jira. Objects no longer stand for a task's length: a task is a named bar coloured by status, and
> the pieces are the statuses (log = pending, token = in progress, ladder = completed, snake = overdue). Tasks gained a
> description and a status, can be edited and dragged, and there are week and status views. This replaces the object
> rules in Phase 3, the board drawings in Phase 4 and the 2.5D visuals in Phase 5. The README describes the app as built.

## Phase 1: Foundation and setup (done)
Vite + React + TypeScript frontend, FastAPI in `/api` on Vercel, Firebase Auth + Firestore, service-account key in a
Vercel env var, `GET /api/health`, Git → Vercel auto-deploy with previews, art direction.

## Phase 2: Accounts and email
Goal: a user can sign up, verify their email, log in, and reset their password.

* Firebase Auth with email/password; Google sign-in is an optional free extra.
* Connect SMTP (Brevo or Resend) to Firebase Auth's email templates: verification and password reset.
* Build the login, sign-up, and forgot-password screens, all mobile-friendly.
* FastAPI: check the Firebase login token on every request; reject unverified or expired users.
* Firestore security rules: no direct browser access to data. All reads and writes go through the Python API.

Done when: a new user gets the verification email, can log in, and protected API calls fail without a valid login.

## Phase 3: Task engine (backend first)
Goal: all task rules working and tested, shown in a plain list UI.

* Data: `users/{uid}/tasks/{id}` → `{ name, start, end, months: ["2026-12","2027-01"], createdAt }`.
  * Times are stored in UTC and shown in IST.
  * The `months` list lets one cheap query fetch every task touching a month.
* API:
  * `POST /api/tasks`: checks the name isn't empty and that end is after start. If the task overlaps others, it returns
    them as a warning, and the app re-sends with `confirm=true` to save anyway.
  * `GET /api/tasks?month=2026-12` and `GET /api/tasks?day=2026-12-08`
  * `DELETE /api/tasks/{id}`
  * `GET /api/export`: your own backup as JSON
* Object-type logic (tree, snake, ladder, log), exposed so the frontend never re-implements it.
* pytest tests for edge cases: midnight crossings, month ends, exactly 4 days, Dec → Jan year change.

Done when: tasks can be created, listed, and deleted through a simple list page, and all rule tests pass.

## Phase 4: The game board
Goal: both screens working, in flat 2D first.

* Month board:
  * Zigzag path numbered from the top-left, with the weekday shown small on each square
  * Snakes, ladders, and logs drawn across their days, side by side in lanes when they share squares
  * The player token on today's square, and month switching by swipe or arrows
* Day board:
  * 24 hour squares in a zigzag
  * Trees sized by their exact start and end minutes
  * Multi-day objects shown as a band entering and leaving at the board edges
  * A "now" marker on the current hour
* Create: a + form with name, start date and time, and end date and time, plus drag-to-draw on the board.
* Delete: tap an object to see its details, then Delete, with a 5-second Undo. The delete call is only sent after the
  undo window, so undo costs no database writes.
* Responsive layouts for phone and desktop.

Done when: you can manage a full month of real tasks on your phone using only the board.

## Phase 5: 3D polish, hardening and launch
Goal: the game look, and something safe to use every day.

* 2.5D visuals: tilted board in perspective; shaded snake, ladder, tree, log, token with soft shadows; small animations
  (snake slithering in on create, token hopping to today).
* Performance on mid-range phones; big tap targets on thin objects.
* Free-tier guards: browser cache to cut Firestore reads, API rate limiting, watch Firebase and Vercel usage.
* Error handling: friendly offline and error states, basic error logging.
* Testing: Chrome, Safari on iPhone, Android; accessibility (colour contrast, labels on objects).
* Launch: optional custom domain, final SMTP setup (SPF and DKIM) so mail doesn't go to spam.
