import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

test('phone D-pad selects the focused control in a section dialog', () => {
  const source = fs.readFileSync(new URL('../src/utils/remoteDialogNavigation.ts', import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

  const document = { activeElement: null, querySelectorAll: () => [dialog] };
  class Button {
    constructor(name, left, top) {
      this.name = name;
      this.left = left;
      this.top = top;
      this.clicks = 0;
    }
    getClientRects() { return [{}]; }
    getBoundingClientRect() { return { left: this.left, top: this.top, width: 80, height: 40 }; }
    hasAttribute(name) { return name === 'data-remote-item' && this.media === true; }
    focus() { document.activeElement = this; }
    click() { this.clicks++; }
  }
  const music = new Button('Music', 0, 0);
  const library = new Button('Library', 100, 0);
  const cinema = new Button('Cinema', 200, 0);
  const controls = [music, library, cinema];
  const dialog = {
    getClientRects: () => [{}],
    querySelectorAll: () => controls,
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, document,
    getComputedStyle: () => ({ visibility: 'visible' }),
    HTMLButtonElement: Button,
    HTMLAnchorElement: class {},
    HTMLInputElement: class {},
  });

  music.focus();
  exports.navigateRemoteDialog('navRight');
  assert.equal(document.activeElement, library);
  exports.navigateRemoteDialog('navRight');
  assert.equal(document.activeElement, cinema);
  library.focus(); // A modal rerender can restore DOM focus to an earlier control.
  exports.navigateRemoteDialog('navSelect');
  assert.equal(cinema.clicks, 1);
  assert.equal(library.clicks, 0);

  const search = new Button('Search', 0, 100);
  const stationA = new Button('Station A', 100, 100);
  const stationB = new Button('Station B', 200, 100);
  stationA.media = true;
  stationB.media = true;
  controls.splice(0, controls.length, search, stationA, stationB);
  search.focus();
  exports.navigateRemoteDialog('navDown');
  assert.equal(document.activeElement, stationA);
  exports.navigateRemoteDialog('navRight');
  exports.navigateRemoteDialog('navSelect');
  assert.equal(stationB.clicks, 1);
  assert.equal(search.clicks, 0);

  document.querySelectorAll = () => [];
  document.querySelector = () => ({ ...dialog, matches: () => true });
  stationA.focus();
  assert.equal(exports.navigateRemoteDialog('navRight', true), true);
  assert.equal(document.activeElement, stationB);
});
