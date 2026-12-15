// screens -- known false positives: shared by annkescan (the clips) and annkescan-realtime (the wide camera's stills).
//
// Each .json in <dir> is a result (a clip's recording_<...>.json, or one shaped like it), and each detection in it is a
// false positive, for that result's camera:
//   {"camera": "side", "detections": [{"group": "vehicles", "box": [x0, y0, x1, y1]}, ...]}
// A detection of the same group in the same place is then left out, in any clip or still of that camera.
// With "only": "<result>" (a file's name without its .json: recording_20261213103722, or 20261211131238-animals), in that
// one alone: that detection was wrong, but what comes there later still counts.
// With "below": <score>, one for all (not "only") leaves out only those scoring less: so a clear one there still counts
// (wide's, from annkeserv: 0.7; the trunks it screens were 0.63 at most, the roe deer 0.79 to 0.91).
//
// annkeserv writes such files too (web-<...>.json), and applies them by the same rule to what it shows.

'use strict';
const fs = require('fs');
const path = require('path');

const area = (b) => (b[2] - b[0]) * (b[3] - b[1]);

// The same place: the box's centre inside the false positive's box, at no more than twice or half its size.
// Not overlap (IoU): on a small box a few pixels' shift halves it -- side's turquoise thing at the back,
// 98x29 one day and 131x32 the next, overlapped by 0.39.
function samePlace(s, box) {
    const cx = (box[0] + box[2]) / 2,
        cy = (box[1] + box[3]) / 2,
        ratio = area(box) / area(s);
    return cx >= s[0] && cx <= s[2] && cy >= s[1] && cy <= s[3] && ratio <= 2 && ratio >= 0.5;
}

// what is said of a detection left out: {why, screen}
const SCREENED = ['screen', 'removed'];
const why = (s) => ({ why: s.only ? 'removed' : 'screen', screen: s.file });

const SETTLE = 2000; // ms: a copy is a create and then writes

class Screens {
    // dir       the folder; empty: no screens
    // cameras   only those for these; none given: all
    constructor({ dir, cameras, log = console.log }) {
        Object.assign(this, { dir, cameras, log, list: [], key: null, files: null, dirty: true, watching: false });
    }

    // the screen that leaves this detection of <result> out, if any (score: the detection's, for a screen with "below")
    find(camera, group, box, result, score) {
        return this.list.find(
            (s) =>
                s.camera === camera &&
                s.group === group &&
                (s.only ? s.only === result : s.below === undefined || !(score >= s.below)) &&
                samePlace(s.box, box)
        );
    }

    // read again when the files have changed (or at the first call); says whether the screens (for <cameras>) have
    async load() {
        if (!this.dir) return false;
        let names = [];
        try {
            names = (await fs.promises.readdir(this.dir)).filter((n) => n.endsWith('.json')).sort();
        } catch {
            /* no folder: no screens */
        }
        const stats = names.map((n) =>
            fs.promises.stat(path.join(this.dir, n)).then(
                (s) => `${n}@${s.mtimeMs}`,
                () => `${n}@gone`
            )
        );
        const files = (await Promise.all(stats)).join(' ');
        if (files === this.files) return false;
        const list = [];
        for (const n of names)
            try {
                const r = JSON.parse(await fs.promises.readFile(path.join(this.dir, n), 'utf8'));
                for (const d of r.detections || [])
                    if (r.camera && d.group && d.box && (!this.cameras || this.cameras.includes(r.camera)))
                        list.push({
                            camera: r.camera,
                            group: d.group,
                            box: d.box,
                            ...(r.only ? { only: r.only } : !isNaN(parseFloat(r.below)) ? { below: Number(r.below) } : {}),
                            file: n,
                        });
            } catch (e) {
                this.log(`screens: ${n}: ${e.message}, ignored`);
            }
        const key = JSON.stringify(list),
            changed = key !== this.key;
        Object.assign(this, { list, key, files });
        if (changed) {
            const only = list.filter((s) => s.only).length;
            this.log(`screens: ${list.length - only} false positives${only ? `, and ${only} in one clip or still alone` : ''}, in ${this.dir}`);
        }
        return changed;
    }

    // The folder is watched (inotify) rather than listed each time: a change marks it to be read again and calls
    // <changed>, so a file dropped in takes effect within seconds, even when there is nothing to do.
    watch(changed) {
        if (!this.dir) return;
        let settle = null;
        try {
            fs.watch(this.dir, () => {
                clearTimeout(settle);
                settle = setTimeout(() => {
                    this.dirty = true;
                    changed();
                }, SETTLE);
            }).on('error', (e) => {
                this.watching = false;
                this.log(`screens: watching ${this.dir} stopped (${e.message}): read each time instead`);
            });
            this.watching = true;
        } catch (e) {
            this.log(`screens: cannot watch ${this.dir} (${e.message}): read each time instead`);
        }
    }

    // load(), when there may be something new
    async fresh() {
        if (this.watching && !this.dirty) return false;
        this.dirty = false;
        return this.load();
    }
}

// Which results a change of the screens may have changed, from the list last applied to them (null: not known) and the
// one now: {cameras: [those with one for all their results], results: {<camera>: [<result>, ...]}}; null: all of them
function affected(before, after) {
    if (!Array.isArray(before)) return null;
    const keys = (list) => new Set(list.map((s) => JSON.stringify([s.camera, s.group, s.box, s.only, s.file, s.below])));
    const was = keys(before),
        is = keys(after);
    const cameras = new Set(),
        results = {};
    for (const k of [...was].filter((k) => !is.has(k)).concat([...is].filter((k) => !was.has(k)))) {
        const [camera, , , only] = JSON.parse(k);
        if (!only) cameras.add(camera);
        else (results[camera] ??= new Set()).add(only);
    }
    return { cameras: [...cameras], results: Object.fromEntries(Object.entries(results).map(([c, s]) => [c, [...s]])) };
}

// a result's detections, and those it left out for a screen (or a rule), gone through again by the screens as they are
// now: {detections, ignored}, with what else it ignored (zone, static, off) as it was. rule(d): why a detection is left
// out whatever the screens, as annkescan-realtime's for wide's animals (too big, or not sure enough in an area), if it is
const RULED = ['size', 'area'];
function rescreened(screens, camera, name, r, rule = () => undefined) {
    const again = [...SCREENED, ...RULED],
        left = r.ignored || [],
        candidates = [...r.detections, ...left.filter((d) => again.includes(d.why)).map(({ why, screen, ...d }) => d)];
    const detections = [],
        ignored = left.filter((d) => !again.includes(d.why));
    for (const d of candidates) {
        const ruled = rule(d),
            s = !ruled && screens.find(camera, d.group, d.box, name, d.score);
        if (ruled) ignored.push({ ...d, why: ruled });
        else if (s) ignored.push({ ...d, ...why(s) });
        else detections.push(d);
    }
    return { detections, ignored };
}

module.exports = { Screens, SCREENED, RULED, affected, rescreened, samePlace, why };
