# Spec: Stay Signed In

## 1. Overview
Readers and the author have to sign in again far too often, mostly on
phones. The sign-in cookie has no expiry date, so the browser deletes it
whenever it closes or throws away the tab, and phones do that all the time.
Checked on the E2E server: after signing in, the cookie's expiry is `-1`
(browser-session only).

This makes a sign-in last 30 days from the device's last visit. Each visit
pushes the date out again, so anyone who visits at least monthly never sees
the sign-in page. Changing a role's password signs out every device using
that role. Deploys sign out no one.

## 2. Goals
- A reader who visits at least once every 30 days never has to sign in
  again on that device.
- Closing the browser, or the phone dropping the tab, doesn't sign anyone
  out.
- Changing the reader password signs out every reader device, and changing
  the author password signs out every author device, without any extra step.
- Shipping this feature doesn't make anyone currently signed in sign in
  again.

## 3. Non-Goals
- A "Keep me signed in" checkbox. Every sign-in lasts like this.
- Different lengths for readers and the author.
- Per-person accounts or signing out one particular device.
- Sharing a sign-in between separate cookie stores on the same phone (for
  example Safari and the browser inside Messages or Instagram). Each still
  signs in once.
- Changing how signing out works.

## 4. User Scenarios
- As a reader on my phone, I sign in, close the browser, and come back the
  next day. I go straight to the timeline.
- As a reader who visits every week, I'm still signed in months later.
- As a reader who hasn't visited in five weeks, I see the sign-in page,
  sign in, and I'm kept for another 30 days.
- As the author, I change the reader password because it leaked. Every
  reader device is signed out on its next visit. My author sign-in is
  unaffected.
- As the author, I deploy a fix. Nobody is signed out.
- As a reader who was signed in before this shipped, my next visit keeps me
  signed in and now lasts 30 days.

## 5. Functional Requirements
The system must
- keep a **Sign-in** valid for 30 days after the device's most recent visit,
  the same for both roles
- push a sign-in's expiry out when the device visits, at most once a day
- keep the sign-in through browser restarts
- end every sign-in for a role when that role's password changes
- check that a sign-in is still valid both in the route gate and in every
  page, action and route that reads the role (the existing defense in depth)
- convert a sign-in made before this shipped into the new kind on its next
  visit, until a fixed cutoff 30 days after release; after that cutoff,
  old sign-ins are rejected

The system must not
- sign anyone out because of a deploy
- ask the reader to choose whether to stay signed in
- weaken the existing cookie protections (HTTP-only, secure in production,
  same-site lax, host-only)

## 6. Success Criteria
- After signing in as either role, the cookie expires about 30 days out.
- After a browser restart, the device is still signed in.
- A sign-in made under an old password is rejected once the password
  changes.
- Someone signed in before release stays signed in after it.
