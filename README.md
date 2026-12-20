# PawCircle — Pi Next Hackathon

**Tagline:** Real pets. Daily joy.
**Story:** Pi's most-staked app is a virtual pet game. PawCircle is for real pets — built by a pet-shop owner and Somi, the Pomeranian mascot.

## Core loop (retention)
1. **Daily mission** — a photo theme every day (sleepy face, today's walk, snack-time eyes…)
2. **Vote battle** — tap to vote, language-free, country/breed leagues
3. **Post your pet** — streaks + points for showing up daily
4. **Pet profile + care reminders** — weight, vaccination, walk goals
5. **Lost & found** — verified-neighbor alerts (KYC trust), boostable with Pi
6. **Premium (1 Pi / 30 days)** — golden frame, extra entry, city-wide lost alert boost, monthly photo book

## Compliance
- Pi Authentication only; Pi-only payments; no external funnels (no shop links in-app)
- Name has no "Pi"; no Pi logo/brand colors (peach/cream identity)
- Minimal data: username, pet profile, posted photos

## Tech
- Frontend: HTML/CSS/JS + Pi SDK (`Pi.init({version:"2.0"})`, sandbox in dev)
- Backend: Node/Express; `/api/verify` via Platform API `/v2/me`; payment approve/complete server-side, idempotent
- Next: DB (users/pets/posts/votes), image storage + moderation/report, push reminders, i18n (EN/KO/VI/ID/ES)

## Schedule (deadline 2027-01-06 16:59 KST, submit target Jan 4)
- Dec 21–24: backend DB, photo upload/storage, vote feed, moderation basics
- Dec 25–28: leagues, lost&found, care reminders, i18n
- Dec 29–31: Pi Sandbox payment E2E, production deploy, domain verification
- Jan 1–2: beta with real pet owners, engagement numbers
- Jan 3: demo video (Somi as star), Jan 4: submit

## Checklist
- [x] Developer KYC completed
- [ ] Hackathon registration: https://developers.minepi.com/hackathon
- [ ] App registered in Developer Web Console; staging/production URLs
- [ ] Sandbox → production payment test
- [ ] Logo, preview images, privacy policy live
- [ ] Demo video ≤ 3 min, submit by Jan 4
