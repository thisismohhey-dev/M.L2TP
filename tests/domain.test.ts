import { describe, expect, it } from 'bun:test';
import {
  buildWindowsConnectionName,
  DomainValidationError,
  validateProfileFields,
} from '../src/domain/entities/VpnProfile';
import { evaluateSignalQuality } from '../src/domain/entities/ConnectionStatus';

describe('Domain: VpnProfile validation', () => {
  it('accepts valid L2TP profile fields', () => {
    expect(() =>
      validateProfileFields({
        name: 'DE-Frankfurt',
        serverAddress: '185.220.101.4',
        preSharedKey: 'my-secret-psk',
        username: 'alice',
        password: 'strongpassword',
        dnsServer: '1.1.1.1',
      }),
    ).not.toThrow();
  });

  it('rejects short profile names', () => {
    expect(() =>
      validateProfileFields({
        name: 'A',
        serverAddress: 'vpn.example.com',
        preSharedKey: 'psk',
        username: 'u',
        password: 'p',
      }),
    ).toThrow(DomainValidationError);
  });

  it('rejects invalid server address with spaces', () => {
    expect(() =>
      validateProfileFields({
        name: 'Bad Server',
        serverAddress: 'not a host',
        preSharedKey: 'psk',
        username: 'u',
        password: 'p',
      }),
    ).toThrow(DomainValidationError);
  });

  it('rejects invalid DNS IPv4 format', () => {
    expect(() =>
      validateProfileFields({
        name: 'Bad DNS',
        serverAddress: 'vpn.example.com',
        preSharedKey: 'psk',
        username: 'u',
        password: 'p',
        dnsServer: 'dns.google',
      }),
    ).toThrow(DomainValidationError);
  });

  it('builds sanitized Windows connection names', () => {
    expect(buildWindowsConnectionName('abc123def456')).toBe('ML2TP_abc123def456');
  });
});

describe('Domain: Signal quality evaluation', () => {
  it('evaluates quality tiers accurately', () => {
    expect(evaluateSignalQuality(35, 0)).toBe('excellent');
    expect(evaluateSignalQuality(110, 0)).toBe('good');
    expect(evaluateSignalQuality(190, 10)).toBe('fair');
    expect(evaluateSignalQuality(320, 20)).toBe('poor');
    expect(evaluateSignalQuality(null, 100)).toBe('offline');
  });
});
