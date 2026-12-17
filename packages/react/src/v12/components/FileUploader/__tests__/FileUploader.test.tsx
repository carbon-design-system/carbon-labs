/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import {
  FileUploader,
  FileUploaderDropContainer,
  FileUploaderItem,
  type FileUploaderHandle,
} from '../index';

setReducedMotion(true);

afterEach(() => {
  setReducedMotion(true);
  vi.restoreAllMocks();
});

describe('FileUploaderDropContainer', () => {
  it('exposes a button role, activates the hidden file input via Enter/Space, and handles disabled', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <FileUploaderDropContainer labelText="Drag and drop files here or click to upload" />
    );

    const dropBtn = screen.getByRole('button', {
      name: 'Drag and drop files here or click to upload',
    });
    const input = container.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    const inputClick = vi.spyOn(input, 'click');

    await user.tab();
    expect(dropBtn).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(inputClick).toHaveBeenCalledTimes(2);

    rerender(
      <FileUploaderDropContainer
        disabled
        labelText="Drag and drop files here or click to upload"
      />
    );
    expect(dropBtn).toBeDisabled();
    expect(dropBtn).toHaveClass('cds-file__drop--disabled');
  });

  it('tracks dragover/dragleave state and validates accepted types and maxFileSize on drop', () => {
    const onAddFiles = vi.fn();
    const { container } = render(
      <FileUploaderDropContainer
        accept={['.png', 'image/jpeg']}
        maxFileSize={100}
        multiple
        onAddFiles={onAddFiles}
      />
    );

    const zone = container.querySelector('.cds-file')!;
    const btn = screen.getByRole('button', { name: 'Add file' });

    fireEvent.dragOver(zone, {
      clientX: 20,
      clientY: 20,
      dataTransfer: { dropEffect: '' },
    });
    expect(btn).toHaveAttribute('data-drag-over', 'true');
    expect(btn).toHaveClass('cds-file__drop--drag-over');

    // Leaving into a child inside the zone keeps drag-over active.
    const innerLeave = new MouseEvent('dragleave', {
      bubbles: true,
      cancelable: true,
      relatedTarget: btn,
    });
    Object.defineProperty(innerLeave, 'dataTransfer', {
      value: { dropEffect: '' },
    });
    fireEvent(zone, innerLeave);
    expect(btn).toHaveAttribute('data-drag-over', 'true');

    // Leaving outside clears drag-over.
    const outerLeave = new MouseEvent('dragleave', {
      bubbles: true,
      cancelable: true,
      relatedTarget: document.body,
    });
    Object.defineProperty(outerLeave, 'dataTransfer', {
      value: { dropEffect: '' },
    });
    fireEvent(zone, outerLeave);
    expect(btn).not.toHaveAttribute('data-drag-over');

    // Drop: one valid png, one rejected extension (.txt), one oversized png (> 100 bytes).
    const validPng = new File(['ok'], 'photo.png', { type: 'image/png' });
    const badExt = new File(['nope'], 'notes.txt', { type: 'text/plain' });
    const tooBig = new File(['x'.repeat(150)], 'huge.png', {
      type: 'image/png',
    });

    fireEvent.drop(zone, {
      dataTransfer: {
        items: [],
        files: [validPng, badExt, tooBig],
      },
    });

    expect(onAddFiles).toHaveBeenCalledTimes(1);
    const { addedFiles } = onAddFiles.mock.calls[0]![1];
    expect(addedFiles).toHaveLength(3);
    expect(addedFiles[0].name).toBe('photo.png');
    expect(addedFiles[0].invalidFileType).toBeUndefined();
    expect(addedFiles[1].name).toBe('notes.txt');
    expect(addedFiles[1].invalidFileType).toBe(true);
    expect(addedFiles[2].name).toBe('huge.png');
    expect(addedFiles[2].invalidFileType).toBe(true);
  });
});

describe('FileUploader and FileUploaderItem', () => {
  it('adds files, enforces maxFileSize, removes files returning focus to the button, and clears via ref', async () => {
    const user = userEvent.setup();
    const ref = createRef<FileUploaderHandle>();
    const onDelete = vi.fn();
    const onAddFiles = vi.fn();

    const { container } = render(
      <FileUploader
        ref={ref}
        labelTitle="Upload documents"
        labelDescription="Max file size is 50 bytes"
        buttonLabel="Add files"
        filenameStatus="edit"
        iconDescription="Delete file"
        maxFileSize={50}
        multiple
        onAddFiles={onAddFiles}
        onDelete={onDelete}
      />
    );

    const input = container.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    const valid = new File(['abc'], 'report.pdf', { type: 'application/pdf' });
    const oversized = new File(['z'.repeat(80)], 'large.pdf', {
      type: 'application/pdf',
    });

    fireEvent.change(input, { target: { files: [valid, oversized] } });
    expect(onAddFiles).toHaveBeenCalledTimes(1);
    expect(screen.getByText('report.pdf')).toBeInTheDocument();
    // Oversized file is flagged invalid and excluded from the listed items.
    expect(screen.queryByText('large.pdf')).not.toBeInTheDocument();

    // Remove the file: calls onDelete and returns focus to the upload button.
    const deleteBtn = screen.getByRole('button', {
      name: /Delete file - report\.pdf/,
    });
    await user.click(deleteBtn);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('report.pdf')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add files' })).toHaveFocus();

    // Re-add and clear via imperative ref.
    fireEvent.change(input, { target: { files: [valid] } });
    expect(screen.getByText('report.pdf')).toBeInTheDocument();
    act(() => {
      ref.current?.clearFiles();
    });
    expect(screen.queryByText('report.pdf')).not.toBeInTheDocument();
  });

  it('renders invalid FileUploaderItem error details and invokes onDelete', () => {
    const onDelete = vi.fn();
    render(
      <FileUploaderItem
        uuid="item-1"
        name="broken.csv"
        status="edit"
        invalid
        errorSubject="File exceeds limit"
        errorBody="500 KB max."
        iconDescription="Remove file"
        onDelete={onDelete}
      />
    );

    expect(screen.getByText('File exceeds limit')).toBeInTheDocument();
    expect(screen.getByText('500 KB max.')).toBeInTheDocument();
    const removeBtn = screen.getByRole('button', {
      name: /Remove file - broken\.csv/,
    });
    fireEvent.click(removeBtn);
    expect(onDelete).toHaveBeenCalledWith(expect.anything(), {
      uuid: 'item-1',
    });
  });
});
