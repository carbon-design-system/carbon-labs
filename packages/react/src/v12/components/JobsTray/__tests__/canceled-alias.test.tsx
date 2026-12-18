/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { JOB_STATUS, JobsTray } from '../components/JobsTray';

setReducedMotion(true);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("JobsTray's old spelling, `cancelled`", () => {
  it("reads the status 'cancelled' as 'canceled', and warns once in development", () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <JobsTray
        open
        toast={false}
        onRetry={() => {}}
        statusLabels={{ cancelled: 'Stopped' }}
        jobs={[{ id: 'a', title: 'Export table', status: 'cancelled' }]}
      />
    );
    const job = document.querySelector('[data-job="a"]');
    expect(job?.getAttribute('data-status')).toBe('canceled');
    expect(job?.textContent).toContain('Stopped');
    expect(
      screen.getByRole('button', { name: 'Retry Export table' })
    ).toBeTruthy();
    expect(
      warn.mock.calls.filter((c) =>
        String(c[0]).includes('`cancelled` is deprecated')
      )
    ).toHaveLength(1);
  });

  it('keeps `JOB_STATUS.cancelled` as `JOB_STATUS.canceled`', () => {
    expect(JOB_STATUS.cancelled).toBe(JOB_STATUS.canceled);
    expect(JOB_STATUS.canceled.label).toBe('Canceled');
  });
});
