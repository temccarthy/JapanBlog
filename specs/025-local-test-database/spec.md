# Spec: Local Test Database

## 1. Overview
The browser tests run against a Neon database in the United States. From
Japan each query takes about a fifth of a second, so a full run took 2
minutes 26 seconds on 2.3.0 and needs a network connection. The same tests
against a Postgres on this Mac took 71 seconds one at a time.

The tests also have a gap in the middle. Logic that needs a database but not
a browser, such as who gets the weekly digest or which photos the daily
cleanup deletes, is either tested through a browser or not tested.

This moves testing onto a local database, then uses it to fill that gap.
Nothing readers see changes. In order, each part able to ship on its own:

- A: Local database
- B: Database tests
- C: When to run what
- D: Phone test

## 2. Goals
- The browser tests run on this Mac against a local Postgres, much faster,
  with every existing scenario kept.
- Code that deletes things, emails people or guards access is tested against
  a real database, without a browser where possible.
- Neon still gets checked, but only when something that could break it
  changes.
- One test sees the site the way family does: the finished build, on a phone.
- No test can reach the real database, send a real email or delete a real
  photo.

## 3. Non-Goals
- Automated CI, such as GitHub Actions, or anything that blocks a push.
- Full test coverage (constitution principle 5).
- Changing port 3000. `npm run dev` still shows the real posts.
- Changing how the site talks to its database in production.
- Rewriting or removing existing browser tests.
- Tests for the map, or for real photo uploads.

## 4. User Scenarios
- As the author, I run the browser tests on a train with no signal and they
  pass.
- As the author, I look at a new feature on port 3000 with my real posts, as
  I do today. It's the only local site I ever open.
- As the author, I ask Claude for a new delete button. Claude tries it out on
  its own throwaway copy of the site, so none of my posts are touched.
- As the author, I add a migration. The next local test run already has it.
- As the author, I upgrade the Neon package. Claude runs the Neon check
  before asking me to push.
- As the author, I run one command before a push and it runs everything.

## 5. Functional Requirements

### Part A: Local database
The system must
- run tests on Postgres 17, the version Neon runs
- start its own throwaway Postgres for a test run, and stop and delete it
  afterwards, including when the run fails or is cancelled
- apply every migration to a new local database by itself
- let the site use its normal Neon driver unchanged, through a small adapter
  used only by tests
- split the browser tests into three groups that run at the same time, each
  with its own site and its own database, and still one test at a time
  within a group
- run a single test file, or tests matching a name, when asked
- give Claude a scratch server on port 3100 for trying out changes that
  save, delete or send. It starts empty, runs only while Claude is using it,
  and its database is deleted when it stops
- work without the author ever starting, filling or knowing about the scratch
  server
- refuse to run if a test would reach a database that isn't the local one,
  except in the Neon check
- say plainly what to install if Postgres 17 is missing

### Part B: Database tests
The system must test, with stand-ins for the email and photo storage
services,
- the weekly digest: who gets it, what counts as new, and that two runs at
  the same moment send it once
- the reply digest: that it's sent to the author once, without the author's
  own replies
- the photo cleanup: that it deletes unused photos and stray files, keeps
  anything in use, too new or not recognised, and deletes nothing when a
  safety stop applies
- the daily job: that it turns away callers without the secret, publishes
  due posts before the digest, and carries on when one step fails
- the bounce webhook: that a permanent bounce removes that subscriber, a
  temporary one doesn't, and a forged request changes nothing
- photo upload permission: that only the author gets it

### Part C: When to run what
The system must
- keep `npm test` as the quick run that needs no database
- have one command each for the database tests, the browser tests, and
  everything
- have a separate command that runs the browser tests against Neon's e2e
  branch, applying any missing migrations there first
- say in CLAUDE.md to run the Neon check after a migration, a Neon or
  Drizzle upgrade, or a change to the database connection code
- say in CLAUDE.md to run everything before asking to push, and only the
  related tests while working
- replace the rule that every migration goes to both databases in the same
  sitting. The author still applies production's by hand

### Part D: Phone test
The system must
- build the finished site and open it at phone size, against a local
  database
- as a reader, sign in, open a post, view a photo full screen, close it, and
  leave a reply
- never load the real settings file while doing so

## 6. Non-Functional Requirements
See [constitution.md](../constitution.md). No migrations and no paid
services. One new development-only package, `pg`. Nothing new reaches the
live site, so the version number doesn't change.

The browser tests should take about a minute on this Mac. The first run after
an install needs a network connection, because Next downloads the site's
fonts once.

## 7. Key Entities
No stored data changes shape.

- **Test database**: a local database made for one run and deleted after it.
- **Dev server**: the site on port 3000, with the real posts, photos and
  subscribers. The only local site the author uses.
- **Scratch server**: the site on port 3100, with a throwaway local database.
  Only Claude uses it.
- **Neon check**: the browser tests run against Neon's e2e branch.

## 8. Success Criteria
- Every existing browser test passes locally in about a minute, and again in
  the Neon check.
- With the network off, a second local run passes.
- After a normal, failed or cancelled run, no test Postgres is left running.
- The database tests finish in a few seconds.
- Breaking a tested rule on purpose, such as dropping the "confirmed
  subscribers only" condition, fails a test.
- The phone test passes with no `.env` file in the folder it builds from.

## 9. Needs Human Decision
1. **A digest that fails to send.** Reading the code for this spec showed
   that the weekly and reply digests are marked as sent before they are sent.
   If the email service is down at that moment, that digest is lost, not
   retried. Marking it first is what stops a double send. Recommendation:
   leave it out of this spec, don't write a test that locks it in, and decide
   separately whether to put the mark back after a failure.

   **Decided 2026-12-24:** fix it. A failed send now undoes the mark, so a
   later run covers the same stretch (2.3.7). If the email service sends the
   digest but reports failure, the next one repeats it.
