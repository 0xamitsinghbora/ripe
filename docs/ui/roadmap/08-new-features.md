# Phase 08: New features

These screens have no mockup yet. Build them from the shared components (F-07 to F-14) and the patterns of the nearest screen named in each task. The logic, API and storage are built and tested; each task names what to call. Build the screen only.

**Rules:**
- No new logic in components. If something is missing, stop and say so in your reply.
- Never show a member's weight, body numbers, period data or health conditions to anyone else. The family API never sends them; do not add them.
- Every destructive action (leave, remove someone, delete a photo) acts at once with a toast and Undo where Undo is possible; otherwise a confirmation screen that names the action, like YU-13.

---

## NF-01 · Family (looks like YU-07)

**What it is (owner decision):** separate Ripe accounts, each with their own plan, linked into a family. The family head sees how each member's day is going (only members who share it). Whoever cooks gets one prep list for everyone: one dish, each person's portion. Needs sign-in.

**Files:** new `app/app/(settings)/family.tsx`, opened from the "Family" row in YU-01. Logic: `lib/family/familySync.ts` (`useFamily`, `saveFamily`, `refreshFamily`, `pushFamilyUpdates`), client calls in `lib/api/client.ts` (`createFamily`, `joinFamily`, `updateFamilyMe`, `leaveFamily`, `removeFamilyMember`, `rotateFamilyInvite`), `familyStatusLevel` in `shared/family.ts`.

**Not in a family:** `Title size="question"` "Plan meals for the whole family". Lead "Everyone keeps their own plan. You cook once." Two cards: "Start a family" / "You'll get a code to share" (asks the family name and what to call you, then `createFamily`), "Join with a code" / "From the person who set it up" (code field, 8 characters, letters and numbers, then `joinFamily`). Save the returned family with `saveFamily(family)`. Not signed in: `openAuthSheet({ reason: "Sign in to link your family." })`.

**In a family:** header with the family name. Card of members, the head first: a person icon (never a name initial), the name 16/600, and a subtitle of roles ("Head", "Cook") and, for the head only, the line from `memberStatusLine(member, today)` (`lib/family/familyView.ts`): "On track", "Protein at 45%", "Calories at 130%", "Nothing logged yet", "No update today" or "Keeps their day private", plus "Workout done". Percentages only, never grams or weight.

**Built (first version, current tokens):** `app/app/(settings)/family.tsx`, `components/family/` (`FamilyStart`, `FamilyHome`, `FamilyMeSection`, `FamilyInviteCard`), `lib/family/useFamilyAction.ts`. When Phase 00 lands, restyle these with the new components; keep the behaviour.

**Your settings card:** "Show my day to the head" `Switch` (`updateFamilyMe({ shareStatus })`, on by default, subtitle "Calories, protein and water as a percent, and workouts. Never your weight."); "I cook for the family" `Switch` (`isCook`); "Name in the family" row.

**Head only:** invite card with the code in 24/800 letter spacing 2, a "Share" button (system share sheet: "Join our family on Ripe with code ABCD2345") and `text` "Get a new code" (`rotateFamilyInvite`). Member rows have a more menu "Remove from family" (`removeFamilyMember`, confirmation screen; no Undo, they can rejoin with the code).

**Leave:** `text` in deep rose "Leave family" → confirmation screen "Leave the family?" / "Your plan and logs stay with you." → `leaveFamily()` then `saveFamily(null)`. If the head leaves, the next member becomes head (the server does it); say so in the lead when you are the head.

After any change, call `pushFamilyUpdates(Date.now(), true)`.

---

## NF-02 · The cook's list (looks like FD-13 and FD-14)

**Files:** new `app/app/(mealPlan)/family-prep.tsx`, opened from a card on Food (FD-07) for members with `isCook` ("Cooking for 4 tonight" / "One list for everyone"). Logic: `getFamilyPrep(day)` (`lib/api/client.ts`), `familyShoppingList(days)` (`shared/family.ts`).

**Layout:** `ModalHeader` "Cooking for the family". Day `SegmentedControl` "Today", "Tomorrow", and the day after (3 days are synced). For each meal of the day (`meals[i].mealType`, slot colours from TD), a card: each dish a row with its name 16/600 and the total 16/800 right ("Toor dal · 450 g"), then each person's portion under it, 14/500 `textSecondary` ("Ravi 220 g · Asha 150 g · Mira 80 g"). Dishes everyone eats come first (the API already orders them).

**Shopping for everyone:** a secondary button "Shopping list for 3 days" fetches the 3 days, combines them with `familyShoppingList` and shows them like FD-14 (no aisles: one card, biggest first; share as text).

**Empty:** "Nothing planned yet" / "Plans show up here once family members make a meal plan." No error when one member has no plan; their name just isn't on any dish.

**Built (first version, current tokens):** `app/app/(mealPlan)/family-prep.tsx`, `components/family/` (`FamilyPrepMeals`, `FamilyShoppingCard`, `FamilyCookCard` on the Food tab), `lib/family/familyPrepView.ts` and `useFamilyPrep.ts`. The Food card reads "Cooking for the family" / "4 people · one list for everyone" (no network call on the Food tab). Outside a family the screen shows "Link your family first" with "Set up family". "(Jain Friendly)" stays on dish names here, since it changes how the dish is cooked.

---

## NF-03 · Progress photos (looks like TD-20 and TD-05)

**Files:** new `app/app/(home)/photos.tsx`, opened from the "Progress photos" row in TD-20. Logic: `lib/progress/progressPhotos.ts` (`PHOTO_POSES`, `photosOfPose`, `comparePair`, `compareCaption`, `photoDue`), storage `lib/db/repositories/progressPhotoRepository.ts` (`getProgressPhotos`, `addProgressPhoto`, `deleteProgressPhoto`).

**Privacy (say it on the screen):** "Photos stay on this phone. They're never uploaded or synced." They are not backed up by cloud sync, and they are deleted with the app data.

**Layout:** `ModalHeader` "Progress photos". `SegmentedControl` "Front", "Side", "Back". The compare card: two photos side by side (aspect 3:4, radius 16) from `comparePair(photos, pose)`, dates under each 13/600, and the caption `compareCaption(before, after)` 15/700 ("6 weeks apart · −3.2 kg"). Tap either photo to pick another from a strip of that pose's photos underneath. With fewer than two: one photo or an empty frame and "Take another in 2 weeks to compare".

**Taking one:** primary "Take a photo" opens the camera (front-facing allowed, a 3-second timer button, an outline guide). Save with `addProgressPhoto(uri, pose, latestWeighInKg)`. When `photoDue(photos, now)` is true, TD-20's row says "Time for a new photo".

**Delete:** long press a photo in the strip (or the screen reader's "Delete photo" action) → confirmation "Delete this photo?" / "It's deleted from this phone and can't be brought back." → toast "Photo deleted". A confirmation, not Undo, because the file is gone for good.

**Built (first version, current tokens):** `app/app/(home)/photos.tsx`, `components/progress/` (`PhotoCompare`, `PhotoStrip`), `lib/progress/captureProgressPhoto.ts`, `useProgressPhotos`, `weightForPhoto` (a weigh-in from the last 3 days, or none). Photos are taken with the phone's own camera app (it has the front camera and a self-timer) or picked from the gallery, instead of a custom camera screen. Reached from "Progress photos" on the You tab until TD-20 is built.

---

## Done when (phase)

- [ ] NF-01 works with two test accounts: create, join, status shown to the head only when shared, leave.
- [ ] NF-02 shows one dish with two portions when two members plan the same food.
- [ ] NF-03 photos survive an app restart and are gone after "Delete account" / app reset.
- [ ] typecheck, lint and tests pass.
