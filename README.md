# annkescan

One of four tools for a house's Annke cameras: three keep an archive of their clips, each working on what the one before
left, and one drives the cameras themselves:

| | |
|---|---|
| [annkepull](https://github.com/matthewgream/annkepull) | fetches the event clips from the cameras' SD cards into the archive, every 2 hours by day, 4 by night |
| **annkescan** | flags the people, animals and vehicles in each clip, with reports to MQTT; and vehicles and people at the wide camera, as its stills come, with what is looked for at each camera switched over MQTT; and, once they are old, removes the clips with nothing in them (annkeprune) |
| [annkeserv](https://github.com/matthewgream/annkeserv) | browses the archive over HTTP, with what annkescan found |
| [annkemqtt](https://github.com/matthewgream/annkemqtt) | the cameras over MQTT, and back: their alarm (a siren, spoken warnings, a prompt tone) sounded, their white light on for a while, and a recording to their cards, on request, for the house console; and keeps each camera's settings, a snapshot when they change (annkeconf) |

The archive's three share nothing but its files (`<archive>/<camera>/<YYYYMMDD>/recording_<...>.mp4`, with annkescan's
`.json` and `.jpg` beside each clip), and annkemqtt nothing but the cameras, so each runs on its own.

Flags the people, animals and vehicles seen in the camera archive's clips (those `annkepull` fetches), for
`annkeserv` to show. A long-running worker at idle priority: it works through the clips that have no
result yet, newest first, so a new clip is flagged soon after it arrives and the backlog is done in the
gaps; it looks for new clips every `rescan` seconds (default an hour; workshop's is 10 minutes: annkepull brings them every 2 hours by day, 4 by night).

Per clip it decodes the keyframes (one every 8 s on side, 3.8 s on front), runs an object detector on each
-- YOLOX-S or YOLO26s, trained on COCO, through ONNX Runtime (see [Detectors](#detectors)) -- and writes
beside the clip:

| | |
|---|---|
| `recording_<...>.json` | `{"seen": {"people": 0.85, "animals": 0.47}, "detections": [...], "ignored": [...], ...}` -- written last, so it marks the clip done |
| `recording_<...>.jpg` | only when something was seen: the keyframe with the best detection, 640 wide, boxes drawn (people red, animals yellow, vehicles cyan) |

`seen` is the best score per group; `model` the detector; `duration` the clip's length in seconds;
`detections` lists each one counted (`t` seconds into the clip, class, score, box in the clip's pixels)
and `ignored` those left out, with `why` (`zone` or `static`). To have clips done again -- after changing
masks or settings -- remove their `.json`.

Old clips with nothing in them are cycled out by `annkeprune` (see [Prune](#prune)).

## Report

Once a day, at `report-at` (default 06:00, local time), a report of the clips done since the last one goes to
MQTT (`mqtt-server`, empty for none), not retained, on `<mqtt-topic>/<YYYYMMDD>` (default `camera/detect/...`).
annkepull brings clips every 2 hours by day and 4 by night, so the report waits for a time of day rather than
going each time they are done (the [scan's report](#each-scan) does that): the night's last pull (05:00-05:15,
done in some minutes) and its clips are done by then, and the
wait between looks for clips ends at that time, so there is one last look first. If clips are still being
done then, it goes when they are. What it has so far is kept in `/var/lib/annkescan/report.json`, so a
restart in the day loses nothing. With `report-at` empty, it goes each time the clips are done.

With `realtime-log` set, it has wide's too, since the last report: the stills with people, with animals, and with
[movement on the path](#movement-on-the-path), that count (after the screens and rules), and the vehicles that arrived
(from `realtime.jsonl`), each with their times (local), as
`"wide": {"people": 4, "animals": 4, "path": 0, "arrivals": 0, "times": {"people": "12:24-14:11", "animals": "14:11-14:16"}}`
and a line of the summary, `wide: people in 4 stills, 12:24-14:11; animals in 4, 14:11-14:16`; and `people_or_animals`
counts them (the path's too: people, mostly). A day with no clips but something at wide still has a report.

```json
{"day": "20261030", "from": "20261029042337", "to": "20261030041512",
 "clips": 92, "seconds": 11523, "failed": 0, "people": 3, "animals": 1, "vehicles": 0,
 "cameras": {"front": {"clips": 46, "seconds": 4980, "failed": 0, "people": 2, "animals": 1, "vehicles": 0}, "side": {...}},
 "summary": "all 92 clips, 3h12m: people 3, animals 1\nfront 46 clips, 1h23m: people 2, animals 1\nside 46 clips, 1h49m: people 1",
 "people_or_animals": true}
```

The counts are of clips (a clip with three people in it counts once), `seconds` their total length.
mqtt-watchdog notifies on `people_or_animals` (the `house` instance: ntfy, default priority, with the
summary). Its alerts are states -- a field holding a value -- not events, so a report with people or
animals in it is sent twice, `true` and then `false`, as zigbee's test button does: one notification per
report, and nothing left held for the next day's to be lost behind.

### Each scan

Each time the clips that came are done -- after every pull -- what was done since the last one goes to
`scan-topic` (default `camera/scan`, empty for none), retained, for the house console: huuscon's backend keeps
the cameras' recent clips and detections by it. It is not under the day's report's topic and has no
`people_or_animals`, so the watchdog's notifications are as they were. Its times are UTC (the clips' names are
local). What it has so far is kept with the day's report, in `report.json`.

```json
{"at": "2026-12-11T09:05:12Z", "from": "2026-12-11T06:12:40Z", "to": "2026-12-11T08:34:32Z",
 "cameras": {"side": {"clips": 12, "seconds": 366, "failed": 0, "people": 1, "animals": 0, "vehicles": 0,
                      "list": [{"start": "2026-12-11T06:12:40Z", "seconds": 30.5},
                               {"start": "2026-12-11T07:38:18Z", "seconds": 30.5, "seen": {"people": 0.9}}, ...]},
             "front": {...}}}
```

| | |
|---|---|
| `annkescan` | the tool (Node; npm dependency `onnxruntime-node`; uses `ffmpeg`, `ffprobe`, and `mosquitto_pub` for the report) |
| `annkescan-realtime` | the wide camera's stills as they come: vehicles and people (see [Wide](#wide-realtime)); and the requests that switch what is looked for (see [Control](#control)); also needs `mqtt` |
| `annkescan.service` | the worker, `Nice=19`, `CPUSchedulingPolicy=idle`, `IOSchedulingClass=idle` |
| `annkescan-realtime.service` | it, at the usual priority |
| `detection.js` | what is looked for at each camera, and the switches: both use it |
| `screens.js` | the known false positives (see [False positives](#false-positives)): both use it |
| `camera.js` | a [huustool](#control) tool, and on its own: what is on and off, and switching it |
| `include/` | the house's request protocol and its tools' library (copied from huusmon) |
| `annkescan-storage.service` | gate: both need `opt-storage-disk.mount` |

## What counts

- **Groups, not species.** People; animals (bird, cat, dog, horse, sheep, cow); vehicles (bicycle, car,
  motorcycle, bus, truck). At these distances the species is often wrong -- a white dog and a cat both
  scored as "sheep" -- while the group is right. A tractor comes out as a truck.
- **Zones.** With `masks=<dir>`, a detection counts only where its bottom centre (feet, wheels) is white in
  `<camera>-mask.png` (every group) or `<camera>-mask-<group>[-and-<group>].png` (`cars` is vehicles); a
  group's own mask overrides the general one for that group, so `side-mask-vehicles.png` can paint out
  fixed clutter that is only ever mistaken for a vehicle while people and animals keep `side-mask.png`.
  Only the part of the frame the masks cover is decoded and searched. Paint masks over a full-size
  snapshot of the camera; any size of the same shape works. They are re-read when they change.
- **Not parked.** A vehicle in the same place in every keyframe is ignored (something parked, or a round
  lid the model took for a car): the cameras record on motion, so what set the clip off moves. People and
  animals standing still still count.
- **Detail.** The model sees 640x640. `tiles-<camera>=2` searches overlapping 640 px tiles of a frame
  scaled to two tiles wide: four times the pixels per object for about twice the time. On side, at one
  tile, a dog (0.18) and a cat in the yard were missed; at two they were found (0.47, 0.68).
- `threshold` (default 0.4) is the score a detection needs. Lowering it on side brought the brick stacks
  and pallets in as "cars" well before it found the dog.
- **Not a known false positive.** See below.
- **Not switched off.** See [Control](#control).

## Control

With `control-topic` set (`camera` on workshop), what is looked for can be switched while running, per camera and
type: people off while you are at home yourselves, say. `annkescan-realtime` takes the requests, for all the
cameras.

| | |
|---|---|
| `camera/detection` | retained: at the start, at each switch, and every `control-refresh` seconds (6 h, on the clock) |
| `camera/request` | `{"id": "1", "op": "detect", "camera": "front", "type": "people", "on": false}`; `camera` or `type` left out (not both), or `all`: all of them. Also `state`, `ping` and `describe` |
| `camera/response` | `{"id": "1", "op": "detect", "ok": true, "result": {"switched": [{"camera": "front", "type": "people"}], "detection": {...}, "since": {...}}, "ts": ...}`, or `"ok": false` and `"error"` |
| `camera/status` | retained: `online`, `offline` |

```json
{"ts": 1797079995, "reason": "request",
 "detection": {"front": {"people": false, "animals": true, "vehicles": null, "path": null},
               "side": {"people": true, "animals": true, "vehicles": true},
               "wide": {"people": true, "animals": null, "vehicles": true, "path": true}},
 "since": {"front": {"people": 1797079995, "animals": null, "vehicles": null}, ...}}
```

`true` is looked for, `false` not, and `null` never is, there, and can't be switched on: what `camera-<name>` leaves
out, such as front's vehicles, and at wide, people without `realtime-people-topic`, animals without
`realtime-animals-topic` and the path without `realtime-path-topic`. `since` is when it was last switched; `null`, never, so it is on.

- **Clips go by when they were recorded**, not when they are looked at, which is up to some hours later: the
  switches are kept with their times (`control-state`). Switch people off as you come and on as you leave, and the
  clips of the time between stay unflagged, whenever they are pulled.
- **Off is ignored, not lost.** A group that can be switched is still detected in a clip; one that was off is listed in `ignored` with
  `"why": "off"`, and is not in `seen`, the thumbnail, the reports or the notifications. The result's `off` has the
  groups that were. (So to annkeprune it is a clip with nothing seen.)
- **On wide**, what is off is not searched for. `camera/wide` then says `"still": "off"` and no vehicle present, and
  `camera/wide/people` (and `/animals`) `"still": "off"` and none. Switched on again, the next still is as the first one: a
  vehicle that is there is present, and people are found from the one after.
- It holds over a restart.

```sh
huustool camera                        # what is on and off
huustool camera detect people off      # at every camera
huustool camera detect front people on
huustool camera detect side off        # all of them, at one
```

## Detectors

| | |
|---|---|
| `yolox` | YOLOX-S, from the OpenCV model zoo (2022). The first, and still what the clips recorded before `yolo26-from` get. |
| `yolo26` | YOLO26s (Ultralytics, AGPL-3.0), as exported to ONNX by onnx-community. The clips recorded from `yolo26-from` (`YYYYMMDDHHMMSS`, the time in their names) get it. |

On workshop YOLO26 took over at 2026-10-28 15:40, for new clips only: the backlog, all recorded before,
stays with YOLOX, so there is one switchover at a time rather than a mix through the archive, and results
already written stay as they are. Each result's `model` says which it got.

Why: in a bake-off on 57 clips (known catches, the screened false positives, YOLOX's flags and empty
clips), YOLO26 flagged none of the screened false positives even without the screens, and nothing on the
empty clips. Of the clips YOLOX flagged, it left out eight that were wrong (a log by the front tarp as a
"dog" three times, a downpipe and a night reflection in the window as a "person", a patch by the old barn
as a "car", two heads at side's bottom edge as "birds"), and got a person YOLOX took for a dog and a
tractor's driver. What it costs: it missed side's tractor at night (0.26 to YOLOX's 0.49) and the robot
mower on one day, and the cat only just counts (0.41). D-FINE-S found more but added false positives on
half the screened clips and most of the empty ones; DEIMv2-S did much the same, three times slower.

Both missed what is only on screen between keyframes (a person at the end of a clip, a quad behind the
foliage): that is the sampling, not the detector.

To see what either makes of a clip: `make test MODEL=yolox CLIP=...` (or `MODEL=yolo26`).

## Wide (realtime)

The wide camera has no clips: rtsptomqtt on vader publishes a still every 30 s over MQTT
(`snapshots/imagedata`, then `snapshots/metadata` with its time), and workshop's mosquitto bridges them in,
so a still crosses the network once for every subscriber here (the archiver, and this).
`annkescan-realtime` looks at each as it comes and says whether vehicles are there -- not how many: one van
comes out as two boxes (the whole of it and its cab), and parked cars hide each other.

For each still:

- **Damage.** The camera sometimes cuts a keyframe short, and below the cut the still is flat (pale) or in
  magenta or purple blocks. It is looked for in the lower two thirds of a small copy of the whole still: a
  fifth or more of it with green under both red and blue (real stills are green, or grey under the IR), or
  flatter than 6 (the mean difference between neighbours, of 255) and either pale (brightness over 100) or all one
  strong colour; or, however flat, brighter than 205 or a very strong colour (stripes and blocks: the whole, even in
  sun on snow, are 181 at most). A damaged still is not looked at
  further, nor compared with. Over ten days the damaged had 40% or more magenta or were flatter than 4.1;
  the whole -- day, night, fog -- had none and were 9 or more. (The trial went by size, much smaller than
  the last few: at night in fog whole stills shrink as much, and 45 of its 69 were whole; it missed 2.) Flat alone
  was not enough: on the nights of 2026-12-06 to 12-09 the whole stills were as flat as 5.8, only dark, and nearly all
  were passed over.
- **Change** in the zone since the last good still: blocks whose brightness moved, the zone's overall shift
  taken out. None, and it is not searched: whatever was there still is.
- **Search**: YOLO26 on the cars zone (`wide-mask-cars.png`, plus a margin above for the bodies of cars at
  the far end), for vehicles whose wheels are in the zone at the threshold or better. One with a quarter or
  more of the change blocks under it changed has moved (or come); one where nothing changed is `static`.

Presence follows from that:

- Absent, and a vehicle moved: present, one **arrived**. A static one does not count: the trial's false
  positives (a dark patch at the top of the zone, at dusk or night, 3 in 5000 searches) were all static.
- Present, and nothing found where the vehicles were and that changed: **leaving**. The next still is
  searched whatever its change; nothing again, and they **left**, as of the first. Nothing found where
  nothing changed is the detector missing a parked car.
- After a start it takes up from the last heartbeat; the first still has no change to go by, so whatever
  is found.

The first van, 2026-11-11: there at 09:32:58 (UTC) and not at 09:32:28, moved on the next as it settled; for
1h28m every still was unchanged, or changed a little (doors, people) and was searched and found static,
nine times; at 11:00:58 the zone changed and nothing was found, and 11:01:28 confirmed it.

Out, each still:

| | |
|---|---|
| `camera/wide` | retained: `{"time": "<still>", "present": true, "since": "<still it changed at>", "movement": false, "still": "searched", "boxes": [...]}`. `still` is `searched`, `same` or `damaged`; `movement` that a vehicle moved in this one (one came, a second beside one parked, one turning); `boxes` those last found while present, in the still's pixels. One per still, so also the heartbeat. |
| `snapshot_<time>.json` | beside the still in the archiver's folder (`realtime-snapshots`), only when a vehicle is present or found (most of the year, none), as the clips' results: `{"time", "model", "present", "since", "movement", "still", "seen": {"vehicles": 0.89}, "detections": [...], "change": {...}}` |

In `realtime-log` (`/opt/storage/disk/weather/detections` on workshop, beside the archive): `latest.jpg`,
the last still's zone with the boxes; the stills where something was found, kept like that by day, at
most one each `realtime-keep` minutes (15) while the number found stays the same, since a parked car is
found all day and the archive has every still; and `realtime.jsonl`, a line per still. The journal has
the stills searched, the damaged, the arrivals and departures, and a summary each hour:

```
20261111093258 change 5/202 | car 0.89 moved, car 0.85 moved | 4.0s of 5.3s  << arrived
20261111110058 change 7/202 | - | 3.8s of 5.1s  -- nothing where they were: the next is searched
20261111110128 same 0/202 | - | 4.0s of 5.3s  << left (there from 20261111093258, 1h28m)
```

A still takes ~1.2 s to decode and check, and a search ~4 s more; if it is still busy when the next comes,
only the newest waits. It runs at the usual priority, ahead of annkescan's clips. The archiver's timelapse
takes only the `.jpg` stills from the folder. It grew from `widewatch`, a trial run by hand from 2026-10-28
until the first van; YOLOX ran beside that for the first hour and was dropped for a "car" at the zone's left
edge, again and again.

### People

With `realtime-people-topic` set, each still is then searched for people as well, once the vehicles are
published. They go to their own topic, so `camera/wide`, the results beside the stills and what follows from
them are as they were.

People are small there, 30 to 100 px over most of the still, so they are looked for at its full size. All of it
takes about 50 s a still, and finds a tarp and a firepit, so it is searched only where something changed:

- The zone is `wide-mask-people.png` (or `wide-mask-people-and-animals.png`, or `wide-mask.png`).
- For each 32 px block of it, the change of its detail since the last good still: how far its pixels' changes
  are from its mean change, so that the sun coming and going does not count, less the median block's, so that
  neither does a soft keyframe or snow.
- A block counts as changed at 10 or more, and at 3 times what is usual for it, which is learned (twigs in the
  sun, the clock the camera writes). Blocks with a person on them are not learned from.
- A 640 px search goes around the block that changed most, then around the most of those left, at most
  `realtime-people-searches` (3).
- A person counts at `realtime-people-threshold` or better with a changed block under them. So a thing that is
  always there does not, but nor does someone who stood still from one still to the next.

| | |
|---|---|
| `camera/wide/people` | retained, each still: `{"time": "<still>", "still": "searched", "people": 1, "score": 0.9, "boxes": [[3928, 1001, 3977, 1066]], "last": "<last still with any>"}`. `still` is `searched`, `same` (nothing unusual), `first`, `damaged` or `failed`. |
| `<YYYYMMDD>/<time>-people.jpg` | in `realtime-log`, each still with people: the whole of it with them boxed, and below it a closer view of the surest. annkeserv shows them on the camera's pages. |
| `<YYYYMMDD>/<time>-people.json` | beside it, as the clips' results: `{"camera": "wide", "time", "seen", "detections": [{"group": "people", "class", "score", "box", "share"}], "ignored": [...]}`. `share` is how much of the blocks under them changed. |

`realtime.jsonl` has `people` for each still: the blocks changed, the searches, the changes left unsearched, and
what was found, with those scoring 0.25 to the threshold as `maybe`.

Replayed on archived stills before it went live (2026-12-12):

- Half an hour of 2026-11-16 (60 stills, two people about): people in 27 stills, 28 in all, every one real, the smallest
  46 px tall; 1.9 searches and 4.5 s a still on workshop.
- Under three hours of 2026-12-12, in snow and low sun (326 stills): people in 5 stills, 7 in all, the smallest 38 px
  tall; and 2 stills with false ones, a tree trunk by a blue tarp in flickering light, and a flower bed.

The `screens` below are for wide's stills too. A vehicle that one leaves out is as if it were not in the zone. A person (or
an animal) is not told, but the picture is kept, with it as `ignored` in the `.json`, so that what a screen leaves out can be
looked over.

Archived stills can be gone through in order, as if they came, with nothing published:

```sh
annkescan-realtime /etc/default/annkescan --people-topic x --log /tmp/replay --replay <snapshots>/20261212/snapshot_2026121211*.jpg
```

Animals have two rules of their own at wide, from two weeks of its stills (2026-11-30 to 12-13: 405 false, 93 real). One
too big to be one is left out, `realtime-animals-largest` (250: its box's shorter side, in px): the real ones were 91 px
across at most, the roe deer 64 to 70, and a deer at the foot of the 7 m pole would be under 170; the false were snow
falling in the IR at night, as big as a search (640), and trunks and a flower bed. And `realtime-animals-areas`
(`x0,y0,x1,y1:<score>`, the box's centre inside): there they need that score, for the oak's crown, its leaves (127 false,
up to 0.77; 0.9 there; to y 1250, where its lower branches hang). People have the first, `realtime-people-largest`
(300): the real ones were 90 px across at most, and snow falling in the IR at night is called a person too, the whole
of a search (633 to 638). All are kept as the screens' are (`"why": "size"`, `"area"`), and what was found before goes
through them again at each start.

`--look vehicles,people,animals,path` says which to look for in a replay (as live: vehicles and people, animals with
`realtime-animals-topic`, the path with `realtime-path-topic`); `--megadetector <file.onnx>` in place of
`realtime-megadetector`.

### Animals

With `realtime-animals-topic` set (and `realtime-people-topic`: it is the same searches), animals are looked for too,
by the same rules as people, and with the two of their own above; on workshop since 2026-12-15, after two weeks of
wide's stills were gone through for them and looked over. By YOLO26s's animals (bird, cat, dog, horse, sheep, cow), and
with `realtime-megadetector`, by MegaDetector's: v1000 spruce, a YOLOv5s for wildlife cameras (AGPL, so not in this
repo: the ONNX inside `MDv1000-spruce.bq` of huggingface's boquila/megadetector-v1000), about 1.2 s more a search. COCO
has no deer, and YOLO26s missed one in full view that MegaDetector gave 0.91. It calls people animals too. They can be
switched off and on at wide as people can (`huustool camera detect wide animals off`).

| | |
|---|---|
| `camera/wide/animals` | retained, each still, as the people's: `{"time", "still", "animals": 1, "score": 0.91, "boxes": [...], "last"}` |
| `<YYYYMMDD>/<time>-animals.jpg`, `.json` | in `realtime-log`, as the people's, in yellow |

### Movement on the path

People on the far path, by the fence at the back of wide's view, are too far off for the models: on 2026-12-15 two
people and a dog walked its length, about 23 px tall and behind posts and birches, and YOLO26s gave them under 0.12
where they were searched (MegaDetector nothing, even zoomed 2x). But the people's change blocks had them in every still,
changed 15 to 44 where 10 counts. So with `realtime-path-topic` set (and `realtime-people-topic`: it is their change
blocks), where `<masks>/wide-mask-path.png` is white, the change itself counts:

- in daylight only: the camera in colour (under the IR it is grey, colour 0). It switches twice a day, by the light, so
  it follows the year; under the IR the far path is noise in every still.
- a path block that changed (over its own bar, as for people) by 15 or more; not one that did 5 times or more in the day
  before (branches over the path, in the wind: the oak's, 50 times a day), and not in a still where more than 20 blocks
  changed over the whole zone (the wind in all the trees).
- a passing: such stills less than 90 s apart; it counts once its change has moved 512 px or more (the centres of its
  stills' change), so a branch tip flickering in one place does not. From then on each still of it with change is told,
  and kept.

A replay of 2026-12-01 to 12-15 by daylight gave 18 passings: 13 of them people walking (5 that the models had missed,
today's among them), 1 a vehicle maybe, 3 false (wind in the birches and the oak), and 1 on damaged stills, which are not
searched live. Its blocks' counts of the day before are taken up from `realtime.jsonl` at a start (each still's
`path.hits`). It finds what moves, not what it is: a deer or a car on the path counts too. Switched as the others
(`huustool camera detect wide path off`). Its score is not a model's: the most a block changed, of 100.

| | |
|---|---|
| `camera/wide/path` | retained, each still: `{"time", "still", "path": 1, "score": 0.44, "boxes": [...], "since": "<the passing's first still>", "last"}`, still as the people's, or `night`, or `wind` |
| `<YYYYMMDD>/<time>-path.jpg`, `.json` | in `realtime-log`, as the people's, in cyan |

## False positives

Some things are taken for something else again and again, but not in every keyframe, so the "not parked"
rule misses them: on side, the lid of the waste tank is a "car" (0.41-0.69) in one keyframe of a clip
here and there, always in much the same box. To screen one out, copy a result that shows it into the
`screens` folder:

```sh
cp /opt/storage/camera/side/20261006/recording_20261006131456.json /opt/annkescan/annkescan.workshop/screens/
```

Every detection in a file there becomes a known false positive for that result's camera (if the clip also
caught something real, delete that entry from the copy). A detection counts as the same when it is of the
same group on the same camera and in the same place: its box's centre inside the false positive's box, at
no more than twice or half its size. (Not box overlap: on a small, distant box a shift of a few pixels
halves it -- a turquoise thing at the back of side's view, 98x29 one day and 131x32 the next, overlapped by
0.39.) A person by the lid is a different group, so still counts. A matched detection is listed in
`ignored` with `"why": "screen"` and the file it matched.

A file with `"only": "<result>"` (`recording_20261213103722`, or for wide's stills `20261211131238-animals`) is for that
one alone: it is left out there, as `"why": "removed"`, and what is found in that place in others still counts.

A file with `"below": <score>` leaves out only those scoring less, so something clear in that place still counts. annkeserv
writes wide's screens so, at 0.7: at wide the trunks and the flower bed it screens were 0.63 at most, the roe deer 0.79 to
0.91.

annkeserv's admin can make both kinds from its pages, and take them away again (`web-<...>.json`).

When the folder changes, every result already written is checked against it again -- from what the
result recorded, without detecting again -- so dropping a file in clears the past too, and taking it out
brings those detections back; thumbnails are redrawn or removed to match. The folder is watched
(inotify), so that happens within seconds of the change, even when there are no clips to do. Which screens
the archive was last checked against is kept in `/var/lib/annkescan`: only what a change may have changed is checked
(a camera's results, or the one result), and a restart does not check it all again. For wide's stills, annkescan-realtime
does the same, and draws a picture again, from the archived still, when only some of its boxes are left out.

## Tuning

[TUNING.md](TUNING.md) is the log of what was tuned, when, and why (thresholds, rules, screens, models), each with
what it rested on; annkeserv shows it at the end of its admin's help page (`tuning=`).

## Prune

`annkeprune`, daily (its timer, around 13:00, between annkepull's pulls), removes a camera's clips older than
`prune-<camera>=<months>` that annkescan checked and found nothing in -- no detections, or only ones left out
(zone, static, screen, removed). The `.json` stays, as the record that the clip was there, its length and what it was
checked for; clips not checked yet, or with anything seen, are kept whatever their age. Only the cameras
annkescan checks (`camera-<name>`) with a `prune-<name>` are pruned; others, and top-level files such as the
wide camera's timelapses, are never touched.

A clip annkeserv's admin marked to keep (the star by it: a file `<camera>-<clip>.json` in `kept=<dir>`) is never removed,
whatever was or wasn't seen in it.

annkepull fetches every clip on a card that the archive has no `.mp4` for, so a removed clip must be one the
card has already overwritten (side's and front's reach back four to five months): `prune-<camera>` is at least
6 months. annkeserv lists clips by their `.mp4`, so removed ones are gone from it; annkescan leaves a result
without its clip alone.

```sh
make prune-test              # what it would remove now, removing nothing
make prune-test MONTHS=3     # as if every camera's were 3 months: what it will take, ahead of time
```

## Cost

On workshop (Celeron 847, 2 cores, no AVX): ~0.4 s to decode a 4K HEVC keyframe and ~4.2 s per 640 px
search with YOLOX, ~3.6 s with YOLO26. So ~15-20 s per front clip (whole frame) and ~25-35 s per side clip (two tiles), ~45 minutes a day
for both cameras, and a few days for the whole archive. `days=<n>` limits it to recent clips.

## Install

```sh
make install      # models (fetched, checksummed), tools + npm dependencies to /usr/local/lib/annkescan, config, units, annkeprune's timer
make status       # the worker, annkescan-realtime, annkeprune's timer, and their last log lines
make test CLIP="/opt/storage/camera/side/<YYYYMMDD>/recording_<...>.mp4"   # what a clip would get, writing nothing
```

Config goes to `/etc/default/annkescan`; a per-host `annkescan.<hostname>.cfg` is used instead of
`annkescan.cfg` when present. A host's masks can sit beside it in `annkescan.<hostname>/` (with the
snapshots they were painted on); like the per-host config, that folder is not committed.

## Notes

- YOLOX expects BGR, 0..255, unnormalised, letterboxed with 114, and its output is per anchor of
  80x80/40x40/20x20 grids (strides 8/16/32): centre and size in cells, objectness, then the 80 COCO
  class scores. Decoding and non-maximum suppression are done here.
- YOLO26 expects RGB, 0..1 (`pixel_values`), and is end to end: 300 queries, each with 80 class logits
  (a sigmoid makes them scores) and a box as centre and size in fractions of the input. Non-maximum
  suppression is still done across tiles.
- ONNX Runtime's prebuilt binaries run on this CPU without AVX (TensorFlow's and recent PyTorch's need it);
  `make install` keeps only the linux/x64 ones.
- Keyframe times come from the packet flags (`ffprobe -show_entries packet`), without decoding.

## License

CC BY-NC-SA 4.0 — see [LICENSE](LICENSE).
