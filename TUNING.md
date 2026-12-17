# Tuning log

What was tuned in finding people, animals and vehicles at the house's cameras, when, and why: a stake in the sand
for each, so what was decided, and what it rested on, is not lost. The newest at the top. annkeserv shows this at
the end of its admin's help page.

## 2026-12-17

- **Snow, and front's motion detection at 40** (was 60): from 2026-12-15 16:00 it snowed at night, and front's IR,
  under the eaves, lit the flakes and the dark ground: 566, 962 and 482 clips a day (10 to 34 before), all in the dark,
  2 of them with anything (an animal each, by day). Side, at 60 too, had 2 to 60. Changed in the camera 09:52; looked
  at again after a day of it. If not enough: its person/vehicle filter, which would lose front's animals.
- **The oak's crown to its lower branches**: `realtime-animals-areas=2169,361,2884,1250:0.9` (was to y 1070). Its lower
  branches hang to about 1250, and their dead leaves were called animals below the old edge: 29 there, all false (23
  removed by hand, the rest left out already), up to 0.83. The trunk's foot (about y 1300) stays out, so an animal by
  the tree counts as anywhere.
- **People too big to be one are left out**: `realtime-people-largest=300` (px, a box's shorter side). Snow falling in
  the IR at night was called a person, the whole of a search (633 to 638 px; 14, 11 of them since the snow came, all
  removed by hand). The real people have been 90 px at most.
- The size rule for animals (250) was leaving out the snow's streaks well: 166 on 12-17 by 09:00, none told.

## 2026-12-15

- **Two weeks of wide gone through** (2026-11-30 to 12-13, every still, a backscan for people and animals),
  and each find marked on annkeserv's pages: 405 false, 93 real (roe deer, birds, people; MegaDetector calls people
  animals too). The false: snow falling in the IR at night (long diagonal streaks, as big as a search), tree trunks,
  a flower bed, and the leaves in the oak's crown.
- **Animals too big to be one are left out**: `realtime-animals-largest=250` (px, a box's shorter side). The real ones
  were 91 px at most, the roe deer 64 to 70 (the closest, by the flower bed, 70x105). The camera is 7 m up on a pole, so a
  deer at its foot would be about 110 to 170 px: 250 leaves room. Catches 133 of the false, none of the real.
- **Animals in the oak's crown need 0.9**: `realtime-animals-areas=2169,361,2884,1070:0.9`. Its leaves were up to 0.77
  (127 false), the roe deer in the open 0.79 to 0.91. In summer the leaves hide what is behind them anyway, birds at
  most. People there are as before.
- **A screen on wide leaves out only those under 0.7** (annkeserv `screens-below-wide=0.7`; a screen's own `"below"`,
  or a little over its own score). What the screens hid was 0.63 at most, so nothing came back; a clear animal by a
  screened trunk still counts. A remove still leaves out its one whatever the score.
- With those three, 335 of the 405 false (83%) go, and none of the real: about 5 false a day left, mostly one-offs by day.
- **The flower bed is not screened**, by choice: an animal or a person on it could be hidden. A screen goes by place
  and size (half to twice), so the deer by it would not have been, but a bigger one could. Its few finds are removed.
- **Animals live at wide** (`realtime-animals-topic=camera/wide/animals`, with MegaDetector v1000 spruce), switchable as
  people are. People are not touched by the animals' rules.
- **Wide in the daily report** (06:00): the stills with people, with animals (those that count), and the vehicles that
  arrived, since the last report.
- **A remove or screen near people**: one screen on a flower pot (people, 12-11) also hid a person bending over it on
  12-08 (0.67). Changed to removes. Where people or animals walk, remove rather than screen.

- **First live test, 09:01-09:14** (two people and a dog walking along the far side, on a well-trodden path by the
  fence): **missed**. They were about 23 px tall there, partly behind posts and birches. The change rule did see them (their
  blocks changed 22 to 35, where 10 counts) and searched exactly there, but YOLO26s gave them under 0.12 at those
  searches, and MegaDetector nothing, even on a 2x zoom; the dog (17x26 px) got 0.21 once (animals count from 0.25).
  And two "people" it did find, at 09:05:30 (0.49 and 0.43, 34 and 38 px), were **false**: in the oak's crown, where only
  animals need more. So the far path is beyond what the models see: a lower people score there would not have caught
  them. To look into: the movement itself on that path (a zone drawn for it), as people walking it changed it strongly
  in three stills running.
- **Movement on the path** (`realtime-path-topic=camera/wide/path`, the zone `wide-mask-path.png` drawn by hand along
  the far path), as its own kind (👣), switchable as the others. In the walk above, the path's blocks changed in 11
  stills from 09:08:30 to 09:15:30, from the right end of the path to the left: the whole walk, which nothing had told.
  - **Daylight only**: the camera in colour. Under the IR the far path is noise: about 30 of its blocks each changed by
    about 20 in one still in eight, all night. The camera switched exactly twice a day on each of the 15 days (about
    07:00 and 15:00 UTC in December), so no clock or sun tables: it follows the year.
  - Replayed over 2026-12-01 to 12-15 (34,542 stills), each rule against what was there, by eye:
    - change in two stills under 90 s apart: 260 passings by day. Most were two fixed spots taking turns (the oak's
      branch tip where it crosses the path, birches right of the house).
    - **the change must move 512 px** in a passing: 100. A branch tip flickers in one place; walkers crossed 2,700 px.
    - **a block that changed 5 times or more in the day before is left out**: 42. The oak's branches over the path
      changed up to 50 times a day; the blocks the walkers crossed, 2 to 12 times in the 15 days.
    - **a still with more than 20 blocks changed over the whole zone is left out** (the wind; walkers changed 1 to 8):
      18. Of them: **13 people** walking the path or the road, **5 of them missed by the models** (two on 12-01 at
      12:04, and the walk above among them); 1 a vehicle maybe; **3 false** (wind in the birches and the oak, on the
      windy 12-01 and the busy 12-11); 1 on damaged stills, which are not searched live. So about one false in five
      days for one real catch more in three.
  - Settings, at the top of annkescan-realtime: `PATH_CHANGE` 15, `PATH_NOISY` 5 a day, `PATH_WIND` 20,
    `PATH_WITHIN` 90 s, `PATH_ALONG` 512 px. Its score is the most a block changed, of 100, not a model's.
  - It finds what moves, not what: a deer or a car on the path counts too. The 09:05:30 false people in the crown: not
    changed (a crown rule for people too, if it happens again).

Ideas not taken up yet: a second-still check for weak animal finds (a real one is usually in two stills running;
a leaf or a snowflake not), for animals only; alerts on people at wide (too noisy for now); a monthly look at the
removes and screens, as this one, to see what comes back and whether the rules still hold.

## 2026-12-14

- **Screen and remove from annkeserv's pages** (user `admin`), for all three cameras, rather than copying files by hand:
  a screen for a place, a remove for one find. Wide's stills go by the screens too (annkescan-realtime).
- What is left out is hidden from the admin's list by default ("hide N removed/screened").

## 2026-12-12

- **People live at wide** (13:43), only where something changed more than is usual for that block, 3 searches a still
  at most, from 0.4. Before it, replayed: half an hour of 11-16 (28 found, all real) and three hours of 12-12 in snow
  (7 real, 2 false: a trunk by a tarp, the flower bed).
- **Detection switched per camera and kind over MQTT** (`camera/request`), so people can be off while we are home.
- **The rule for all tuning: rather more false finds, removed by hand, than a person missed.** So no threshold or
  movement rule is tightened for people if it could drop a real one; false places are screened instead.
- **MegaDetector for wide's animals**, not for side and front (they stay on YOLO26s): COCO has no deer, and YOLO26s
  saw nothing of a roe deer in full view that MegaDetector gave 0.91.
- The damage check widened: stills of stripes or blocks (brighter than 205, or a strong colour) are damaged too.

## 2026-10-28

- **YOLO26s for the clips** recorded from then on, after a bake-off with YOLOX-S: no false positives where YOLOX had
  them, weaker on side's vehicles. The clips before stay with YOLOX.

## 2026-10-25

- Wide's zone for people and animals drawn by hand (`wide-mask-people-and-animals.png`).
