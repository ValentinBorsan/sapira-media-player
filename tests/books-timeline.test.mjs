import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../src/desk/books/storyTimeline.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const sandbox = { exports: {} };
vm.runInNewContext(compiled, sandbox);
const { placeTimelineEvents, timelineGroupKey } = sandbox.exports;

test('timeline placements use date coordinates, zoom and proportional durations', () => {
  const events = [
    { id: 'a', date: { kind: 'exact', value: '2020-01-01', duration: '10 days' } },
    { id: 'b', date: { kind: 'exact', value: '2020-01-11' } },
    { id: 'c', date: { kind: 'exact', value: '2020-01-21' } },
  ];
  const base = placeTimelineEvents(events, 1);
  const zoomed = placeTimelineEvents(events, 3);
  assert.equal(base[0].x, 0);
  assert.equal(base[0].width, 15);
  assert.equal(base[1].x, 15);
  assert.equal(zoomed[1].x, base[1].x * 3);
  assert.notEqual(base[0].lane, base[1].lane);
});

test('relative moments support explicit numeric units without becoming calendar dates', () => {
  const events = [
    { id: 'w1', date: { kind: 'relative', value: 'Week 1', calendar: 'Story time' } },
    { id: 'w2', date: { kind: 'relative', value: 'Week 3', calendar: 'Story time' } },
  ];
  const placed = placeTimelineEvents(events, 1);
  assert.equal(placed[0].x, 0);
  assert.equal(placed[1].x, 21);
  assert.equal(timelineGroupKey(events[0].date), 'relative:Story time');
  assert.notEqual(timelineGroupKey(events[0].date), timelineGroupKey({ ...events[0].date, kind: 'exact' }));
});

test('invalid dates, unsupported free text and missing dates stay unplaced', () => {
  const events = [
    { id: 'invalid', date: { kind: 'exact', value: '2025-02-30' } },
    { id: 'free', date: { kind: 'relative', value: 'after the storm' } },
    { id: 'none', date: { kind: 'unset', value: '' } },
  ];
  assert.deepEqual(Array.from(placeTimelineEvents(events, 2)), []);
  assert.equal(timelineGroupKey(events[0].date), undefined);
});

test('end dates take precedence over a free-form duration', () => {
  const [placement] = placeTimelineEvents([{ id: 'period', date: { kind: 'exact', value: '2020-01-01', endValue: '2020-01-11', endKind: 'exact', duration: '999 days' } }], 1);
  assert.equal(placement.width, 15);
});

test('numeric period ranges scale from their first year through their last year', () => {
  const [placement] = placeTimelineEvents([{ id: 'period', date: { kind: 'period', value: '1939–1945' } }], 1);
  assert.ok(placement.width > 2_000);
});
