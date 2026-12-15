#!/usr/bin/env node

// -----------------------------------------------------------------------------------------------------------------------------------------
// camera: what annkescan looks for at each camera (people, animals, vehicles; and wide's path) - a huustool tool, and on its own: ./camera.js <command>.
//
//   camera [status]                   the bridge (annkescan-realtime), and each camera: what is on and off
//   camera state                      the same, a row each, and since when
//   camera detect <camera|type ...> on|off
//                                     look for it, or not, from now on (and in the clips recorded from now on):
//                                       detect people off            at every camera
//                                       detect front people off      at one
//                                       detect front off             all of them, at one
//                                       detect all off               everything
// -----------------------------------------------------------------------------------------------------------------------------------------

'use strict';

const PREFIX = 'camera';
const TOPIC = `${PREFIX}/detection`;

const when = (ts) => new Date(ts * 1000).toLocaleString('sv-SE').slice(0, 16);
const text = (on) => (on === null ? '-' : on ? 'on' : 'off');

async function settings(ctx) {
    const v = await ctx.retained(TOPIC, { wait: 1500 });
    if (!v || typeof v !== 'object' || !v.detection) throw new Error(`nothing on ${TOPIC}`);
    return v;
}

async function status(ctx) {
    const [{ checks }, v] = await Promise.all([ctx.bridgeStatus(module.exports), settings(ctx).catch(() => null)]);
    if (!v) checks.push({ what: 'detection', level: 'off', text: `nothing on ${TOPIC}` });
    for (const [camera, groups] of Object.entries(v?.detection || {}))
        checks.push({
            what: camera,
            level: 'ok',
            text: Object.entries(groups)
                .filter(([, on]) => on !== null)
                .map(([g, on]) => `${g} ${text(on)}`)
                .join(', '),
        });
    return checks;
}

// the words: a camera, a type, or both, or all; and on or off - in any order
function detectArgs(words, { detection }) {
    const args = {},
        cameras = Object.keys(detection),
        types = [...new Set(Object.values(detection).flatMap(Object.keys))];
    for (const word of words.map((w) => w.toLowerCase())) {
        const type = types.find((t) => t === word || { person: 'people', animal: 'animals', vehicle: 'vehicles' }[word] === t);
        if (word === 'on' || word === 'off') args.on = word === 'on';
        else if (word === 'all') args.camera ??= 'all';
        else if (cameras.includes(word)) args.camera = word;
        else if (type) args.type = type;
        else throw new Error(`'${word}': a camera (${cameras.join(', ')}), a type (${types.join(', ')}), all, on or off`);
    }
    if (args.on === undefined) throw new Error('on, or off');
    return args;
}

const table = (ctx, { detection, since }) =>
    ctx.table(
        [{ title: 'camera' }, ...Object.keys(Object.values(detection)[0]).map((title) => ({ title }))],
        Object.entries(detection).map(([c, groups]) => [
            c,
            ...Object.entries(groups).map(([g, on]) => (on === null ? '-' : `${ctx.level(on ? 'ok' : 'warn', text(on))}${since?.[c]?.[g] ? ` (${when(since[c][g])})` : ''}`)),
        ])
    );

module.exports = {
    name: 'camera',
    title: 'what is looked for at the cameras',
    order: 86,
    bridge: { prefix: PREFIX, name: 'annkescan-realtime', host: 'workshop', requests: true },
    topics: [`${PREFIX}/#`],
    status,
    commands: {
        state: { help: 'what is looked for at each camera, and since when (if it was ever switched)', run: settings, show: table },
        detect: {
            help: 'look for people, animals, vehicles (or movement on wide\'s path) at a camera, or not, from now on (a camera, a type, or both; all: everything)',
            usage: '<camera|type|all ...> on|off',
            write: true,
            run: async (ctx, words) => ctx.request(PREFIX, 'detect', detectArgs(words, await settings(ctx)), { timeout: 20000 }),
            show: (ctx, r) => {
                ctx.print(r.switched.length ? `switched: ${r.switched.map((s) => `${s.camera} ${s.type}`).join(', ')}` : 'as it was: nothing to switch');
                table(ctx, r);
            },
        },
    },
};

if (require.main === module) require('./include/huustool-lib.js').standalone(module.exports);
