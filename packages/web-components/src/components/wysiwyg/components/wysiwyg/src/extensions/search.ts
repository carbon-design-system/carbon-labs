/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension, Mark } from '@tiptap/core';
import SearchIcon from '@carbon/icons/es/search/16.js';
import type { Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { ActionContext } from '../core/index.js';
import type { SearchValue } from '../ui/search.js';
import '../ui/search.js';

/** Search state, kept in the ProseMirror state so every view agrees. */
interface SearchState extends SearchValue {
  decorations: DecorationSet;
}

/** Transaction meta that changes the search. */
interface SearchMeta {
  term?: string;
  focus?: boolean;
}

const EMPTY: SearchState = {
  term: '',
  count: 0,
  focus: 0,
  decorations: DecorationSet.empty,
};

export const searchPluginKey = new PluginKey<SearchState>('search');

const SearchHighlight = Mark.create({
  name: 'searchHighlight',
  addOptions() {
    return { HTMLAttributes: { class: 'search-highlight' } };
  },
  parseHTML() {
    return [{ tag: 'mark.search-highlight' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['mark', { ...this.options.HTMLAttributes, ...HTMLAttributes }, 0];
  },
});

/**
 * Finds case-insensitive matches of a term.
 * @param {ProseMirrorNode} doc - Document
 * @param {string} term - Search term
 * @returns {Pick<SearchState, 'count' | 'decorations'>} Matches
 */
const find = (
  doc: ProseMirrorNode,
  term: string
): Pick<SearchState, 'count' | 'decorations'> => {
  if (!term) {
    return { count: 0, decorations: DecorationSet.empty };
  }
  const regex = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) {
      return;
    }
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(node.text))) {
      decorations.push(
        Decoration.inline(
          pos + match.index,
          pos + match.index + match[0].length,
          { class: 'search-highlight' }
        )
      );
    }
  });
  return {
    count: decorations.length,
    decorations: DecorationSet.create(doc, decorations),
  };
};

/**
 * Creates the search plugin. Its state is replaced only when the search or
 * its matches change, so the search field re-renders only then.
 * @returns {Plugin} Plugin
 */
const createSearchPlugin = () =>
  new Plugin<SearchState>({
    key: searchPluginKey,
    state: {
      /** @returns {SearchState} Empty search */
      init: () => EMPTY,
      /**
       * Applies a search change, or finds matches again after an edit.
       * @param {any} tr - Transaction
       * @param {SearchState} prev - Previous state
       * @returns {SearchState} Next state
       */
      apply: (tr, prev) => {
        const meta = tr.getMeta(searchPluginKey) as SearchMeta | undefined;
        if (meta) {
          const term = meta.term ?? prev.term;
          return {
            term,
            focus: meta.focus ? prev.focus + 1 : prev.focus,
            ...(term === prev.term && !tr.docChanged
              ? { count: prev.count, decorations: prev.decorations }
              : find(tr.doc, term)),
          };
        }
        if (tr.docChanged && prev.term) {
          return { ...prev, ...find(tr.doc, prev.term) };
        }
        return prev;
      },
    },
    props: {
      /**
       * @param {any} state - Editor state
       * @returns {DecorationSet} Match highlights
       */
      decorations: (state) => searchPluginKey.getState(state)?.decorations,
    },
  });

/**
 * Scrolls the first match into view.
 * @param {Editor} editor - Editor
 */
const revealFirstMatch = (editor: Editor) => {
  const [first] =
    searchPluginKey.getState(editor.state)?.decorations.find() ?? [];
  if (!first) {
    return;
  }
  const { node } = editor.view.domAtPos(first.from);
  const element = node instanceof Element ? node : node.parentElement;
  element?.scrollIntoView({ block: 'nearest' });
};

/**
 * Highlights matches of a term as the user types, with a match count.
 * Mod-f moves focus to the search field and searches for the selected text.
 */
export const Search = Extension.create({
  name: 'search',
  /** Add extensions */
  addExtensions: () => [SearchHighlight],
  addProseMirrorPlugins() {
    return [createSearchPlugin()];
  },
  addKeyboardShortcuts() {
    return {
      /**
       * Focuses the search field, searching for the selection if any.
       * Falls through to the browser's find when no field is visible.
       * @returns {boolean} Whether the shortcut was handled
       */
      'Mod-f': () => {
        const { view, state } = this.editor;
        const root = view.dom.getRootNode() as ParentNode;
        const field = root.querySelector?.<HTMLElement>('clabs-wysiwyg-search');
        if (!field?.offsetParent) {
          return false;
        }
        const { from, to } = state.selection;
        const selected = state.doc.textBetween(from, to, ' ');
        const meta: SearchMeta = { focus: true };
        if (selected) {
          meta.term = selected;
        }
        view.dispatch(state.tr.setMeta(searchPluginKey, meta));
        return true;
      },
    };
  },

  /** Declares the search field */
  addActions() {
    return [
      {
        id: 'core.search',
        group: 'search',
        collapse: false,
        label: 'Search',
        icon: SearchIcon,
        kind: 'custom' as const,
        element: 'clabs-wysiwyg-search',
        shortcut: 'Mod-f',
        /**
         * Searches for a term and announces the match count.
         * @param {ActionContext} ctx - Context
         * @param {unknown} value - Search term
         * @returns {boolean} Whether it ran
         */
        run: ({ editor, host }: ActionContext, value: unknown) => {
          const term = String(value ?? '');
          editor.view.dispatch(
            editor.state.tr.setMeta(searchPluginKey, { term })
          );
          const count = searchPluginKey.getState(editor.state)?.count ?? 0;
          if (term) {
            revealFirstMatch(editor);
            host.announce(
              host
                .localize('core.search-results', '{count} matches')
                .replace('{count}', String(count))
            );
          }
          return true;
        },
        /**
         * @param {ActionContext} ctx - Context
         * @returns {SearchState} Current search; a new object only on change
         */
        value: ({ editor }: ActionContext) =>
          searchPluginKey.getState(editor.state) ?? EMPTY,
      },
    ];
  },
});
