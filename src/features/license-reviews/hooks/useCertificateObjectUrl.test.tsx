import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useCertificateObjectUrl } from './useCertificateObjectUrl';

const pdf = (content: string) => new Blob([`%PDF-1.7 ${content}`], { type: 'application/pdf' });

function spyOnUrls() {
  let next = 0;
  const create = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    next += 1;
    return `blob:http://localhost:8082/certificate-${next}`;
  });
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  return { create, revoke };
}

describe('useCertificateObjectUrl (research D4)', () => {
  it('gives no address without a file', () => {
    const { create } = spyOnUrls();

    const { result } = renderHook(() => useCertificateObjectUrl(undefined));

    expect(result.current).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });

  it('creates an address for the file and revokes it when the file changes and when it goes away', async () => {
    const { create, revoke } = spyOnUrls();
    const first = pdf('uno');
    const second = pdf('dos');
    const initialProps: { file: Blob | undefined } = { file: first };
    const { result, rerender, unmount } = renderHook(({ file }) => useCertificateObjectUrl(file), {
      initialProps,
    });

    await waitFor(() => {
      expect(result.current).toBe('blob:http://localhost:8082/certificate-1');
    });
    expect(create).toHaveBeenCalledWith(first);

    rerender({ file: second });
    await waitFor(() => {
      expect(result.current).toBe('blob:http://localhost:8082/certificate-2');
    });
    expect(revoke).toHaveBeenCalledWith('blob:http://localhost:8082/certificate-1');

    unmount();
    expect(revoke).toHaveBeenCalledWith('blob:http://localhost:8082/certificate-2');
  });

  it('never gives the address of another file while the new one is being made', async () => {
    spyOnUrls();
    const initialProps: { file: Blob | undefined } = { file: pdf('uno') };
    const { result, rerender } = renderHook(({ file }) => useCertificateObjectUrl(file), {
      initialProps,
    });
    await waitFor(() => {
      expect(result.current).toBeDefined();
    });

    rerender({ file: undefined });

    expect(result.current).toBeUndefined();
  });
});
