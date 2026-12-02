import { useEffect, useState } from 'react';

/**
 * An address `blob:` for the certificate, to show it in the browser (research D4). The address is
 * memory of the browser, an external system: it is made in an effect and revoked when the file
 * changes or the review closes, so the certificate never outlives the review (FR-009). Only the
 * address of the current file is ever given, never the one of a file that is gone.
 */
export function useCertificateObjectUrl(file: Blob | undefined): string | undefined {
  const [current, setCurrent] = useState<{ readonly file: Blob; readonly url: string } | null>(
    null,
  );

  useEffect(() => {
    if (file === undefined) {
      return undefined;
    }
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronizing with the blob store of the browser (research D4), not derived render state
    setCurrent({ file, url });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return current !== null && current.file === file ? current.url : undefined;
}
