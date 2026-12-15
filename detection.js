// detection -- what is looked for at each camera (people, animals, vehicles; and wide's path), switched while running: shared by
// annkescan-realtime, which takes the requests and writes it, and annkescan, which reads it.
//
// Each cell, a camera and a group, is on or off; or null, not looked for there at all, and not to be switched on:
// what the camera's line in the config leaves out. A cell never switched is on. Each switch is kept with its time, oldest first, in <file>:
//   {"changes": [{"ts": 1797080400, "camera": "front", "group": "people", "on": false}, ...]}
// because a clip is looked at some time after it was recorded (annkepull brings them every 2 hours or so): what
// counts for it is what was on when it was recorded, not what is on by then.

'use strict';
const fs = require('fs');

const GROUPS = ['people', 'animals', 'vehicles', 'path']; // path: wide's alone (annkescan-realtime), movement on the path
const KEPT = 400 * 86400; // seconds a change is kept (the last of each cell always is)

const now = () => Math.floor(Date.now() / 1000);

// the clips' cameras as the config has them: camera-<name>=<groups>; a group left out can't be switched on
function clipCameras(cfg) {
    return Object.fromEntries(
        Object.entries(cfg)
            .filter(([k, v]) => k.startsWith('camera-') && v)
            .map(([k, v]) => {
                const groups = v.split(',').map((g) => g.trim());
                return [k.slice('camera-'.length), Object.fromEntries(GROUPS.map((g) => [g, groups.includes(g) ? true : null]))];
            })
    );
}

class Detection {
    // file      where the changes are kept; empty: none, and all is as in cameras
    // cameras   {<camera>: {people: true|null, animals: ..., vehicles: ...}}, as the config has them
    constructor({ file, cameras, log = console.log }) {
        Object.assign(this, { file, cameras, log, changes: [], stamp: null });
        this.load();
    }

    // re-read when it has changed; one that can't be read leaves things as they were
    load() {
        if (!this.file) return;
        try {
            const { mtimeMs, size } = fs.statSync(this.file),
                stamp = `${mtimeMs} ${size}`;
            if (stamp === this.stamp) return;
            this.stamp = stamp;
            const { changes } = JSON.parse(fs.readFileSync(this.file, 'utf8'));
            if (!Array.isArray(changes)) throw new Error('no changes in it');
            this.changes = changes;
        } catch (e) {
            if (e.code !== 'ENOENT') this.log(`detection: ${this.file}: ${e.message}, left as it was`);
        }
    }

    // whether a group is looked for at a camera, at a time (seconds; now, when left out); null: never there
    on(camera, group, at = Infinity) {
        let on = this.cameras[camera]?.[group] ?? null;
        if (on === null) return null;
        for (const c of this.changes) if (c.camera === camera && c.group === group && c.ts <= at) on = c.on;
        return on;
    }

    // when a cell was last switched; null: never
    since(camera, group) {
        if ((this.cameras[camera]?.[group] ?? null) === null) return null;
        return this.changes.findLast((c) => c.camera === camera && c.group === group)?.ts ?? null;
    }

    // {<camera>: {<group>: what(camera, group)}}
    each(what) {
        return Object.fromEntries(Object.keys(this.cameras).map((c) => [c, Object.fromEntries(GROUPS.map((g) => [g, what(c, g)]))]));
    }

    // cells ([[camera, group], ...]) switched on or off, and kept; returns those that were not so already. Throws,
    // with nothing switched, if it can't be kept
    set(cells, on) {
        const ts = now(),
            switched = cells.filter(([c, g]) => this.on(c, g) !== null && this.on(c, g) !== on);
        if (!switched.length) return [];
        const changes = [...this.changes, ...switched.map(([camera, group]) => ({ ts, camera, group, on }))];
        const last = new Set(GROUPS.flatMap((g) => Object.keys(this.cameras).map((c) => changes.findLast((x) => x.camera === c && x.group === g))));
        const kept = changes.filter((c) => last.has(c) || c.ts > ts - KEPT);
        if (this.file) {
            fs.writeFileSync(`${this.file}.part`, JSON.stringify({ changes: kept }) + '\n');
            fs.renameSync(`${this.file}.part`, this.file);
        }
        this.changes = kept;
        return switched;
    }
}

module.exports = { Detection, GROUPS, clipCameras };
