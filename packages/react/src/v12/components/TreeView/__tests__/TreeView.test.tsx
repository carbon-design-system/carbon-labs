/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TreeNode, TreeView } from '../index';

// jsdom runs no Web Animations and loads no fonts: the tree's motion gets
// finished stand-ins.
beforeAll(() => {
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
  });
  const finished = {
    finished: Promise.resolve(),
    ready: Promise.resolve(),
    cancel() {},
    finish() {},
    pause() {},
    play() {},
    commitStyles() {},
    addEventListener() {},
    removeEventListener() {},
    onfinish: null,
  };
  Element.prototype.getAnimations = () => [];
  Element.prototype.animate = () => finished as unknown as Animation;
});

/** A tree with one parent, in a page running `dir`. */
function tree(dir: 'ltr' | 'rtl') {
  render(
    <div dir={dir}>
      <TreeView label="Files">
        <TreeNode id="docs" label="Documents">
          <TreeNode id="cv" label="Resume" />
        </TreeNode>
      </TreeView>
    </div>
  );
  const parent = screen.getAllByRole('treeitem')[0]!;
  return parent;
}

const press = (node: HTMLElement, key: string) =>
  fireEvent.keyDown(node.querySelector('.cds-tree__row') ?? node, { key });

describe('TreeView keys by direction', () => {
  it('opens with the right arrow and closes with the left, left to right', () => {
    const parent = tree('ltr');
    press(parent, 'ArrowRight');
    expect(parent).toHaveAttribute('aria-expanded', 'true');
    press(parent, 'ArrowLeft');
    expect(parent).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens with the left arrow and closes with the right, right to left', () => {
    const parent = tree('rtl');
    press(parent, 'ArrowRight');
    expect(parent).toHaveAttribute('aria-expanded', 'false');
    press(parent, 'ArrowLeft');
    expect(parent).toHaveAttribute('aria-expanded', 'true');
    press(parent, 'ArrowRight');
    expect(parent).toHaveAttribute('aria-expanded', 'false');
  });
});

/** A parent with two children and a disabled node, some of them selected. */
function files(selected: string[], multiselect = true) {
  render(
    <TreeView label="Files" multiselect={multiselect} selected={selected}>
      <TreeNode id="docs" label="Documents" isExpanded>
        <TreeNode id="cv" label="Resume" />
        <TreeNode id="letter" label="Letter" />
      </TreeNode>
      <TreeNode id="locked" label="Locked" disabled />
    </TreeView>
  );
  return (name: string) => screen.getByRole('treeitem', { name });
}

describe('TreeView selection states', () => {
  it('multiselect: a branch with some of its nodes selected is mixed', () => {
    const node = files(['cv']);
    expect(node('Documents')).toHaveAttribute('aria-checked', 'mixed');
    expect(node('Resume')).toHaveAttribute('aria-checked', 'true');
    expect(node('Letter')).toHaveAttribute('aria-checked', 'false');
  });

  it('multiselect: a branch is checked with all of its nodes, unchecked with none', () => {
    const node = files(['cv', 'letter']);
    expect(node('Documents')).toHaveAttribute('aria-checked', 'true');
    cleanup();
    expect(files([])('Documents')).toHaveAttribute('aria-checked', 'false');
  });

  it('multiselect: toggling a node moves its branch from unchecked to mixed', () => {
    const node = files([]);
    fireEvent.click(
      node('Resume').querySelector('.cds-tree__row') as HTMLElement
    );
    expect(node('Resume')).toHaveAttribute('aria-checked', 'true');
    expect(node('Documents')).toHaveAttribute('aria-checked', 'mixed');
  });

  it('multiselect: no node carries `aria-selected`, and a disabled one neither state', () => {
    const node = files(['cv']);
    for (const item of screen.getAllByRole('treeitem')) {
      expect(item).not.toHaveAttribute('aria-selected');
    }
    expect(node('Locked')).not.toHaveAttribute('aria-checked');
  });

  it('single select: `aria-selected`, and no `aria-checked`', () => {
    const node = files(['cv'], false);
    expect(node('Resume')).toHaveAttribute('aria-selected', 'true');
    expect(node('Letter')).toHaveAttribute('aria-selected', 'false');
    expect(node('Documents')).toHaveAttribute('aria-selected', 'false');
    for (const item of screen.getAllByRole('treeitem')) {
      expect(item).not.toHaveAttribute('aria-checked');
    }
  });
});
