import { describe, expect, it } from 'vitest';

import { credentialLabel } from './credentialLabel';

describe('credentialLabel (contracts/app-routes.md)', () => {
  it('names the kind and the credential', () => {
    expect(credentialLabel('degree', 'Médico Cirujano')).toBe('Carrera · Médico Cirujano');
    expect(credentialLabel('specialty', 'Pediatría')).toBe('Especialidad · Pediatría');
  });

  it('says so when the credential has no name', () => {
    expect(credentialLabel('degree', null)).toBe('Carrera sin nombre');
    expect(credentialLabel('specialty', '  ')).toBe('Especialidad sin nombre');
  });
});
