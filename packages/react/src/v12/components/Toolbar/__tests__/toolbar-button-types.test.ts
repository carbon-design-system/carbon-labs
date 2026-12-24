/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment node

// ToolbarButton's types take a link's props. The other tests here run without
// a type check, so this one asks the compiler.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const probe = path.join(here, 'link-props.probe.ts');

/** The type errors in `source`, as a file of its own beside this one. */
function errors(source: string): string[] {
  const options: ts.CompilerOptions = {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    preserveSymlinks: true,
    noEmit: true,
    skipLibCheck: true,
    strict: true,
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists } = host;
  host.fileExists = (file) => file === probe || fileExists(file);
  host.getSourceFile = (file, version, ...rest) =>
    file === probe
      ? ts.createSourceFile(file, source, version)
      : getSourceFile(file, version, ...rest);
  const program = ts.createProgram([probe], options, host);
  return program
    .getSemanticDiagnostics(program.getSourceFile(probe))
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' '));
}

describe('ToolbarButtonProps', () => {
  it("take a link's href, target and rel", () => {
    expect(
      errors(`
        import type { ToolbarButtonProps } from '../components/ToolbarButton';
        export const link: ToolbarButtonProps = {
          label: 'Docs',
          href: '/docs',
          target: '_blank',
          rel: 'noreferrer',
        };
      `)
    ).toEqual([]);
  }, 60000);
});
