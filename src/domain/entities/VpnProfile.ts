export interface VpnProfileProps {
  id: string;
  name: string;
  serverAddress: string;
  preSharedKey: string;
  username: string;
  password: string;
  regionLabel: string;
  splitTunneling: boolean;
  dnsServer: string;
  notes: string;
  lastConnectedAt: number | null;
  totalConnections: number;
  createdAt: number;
  updatedAt: number;
}

export interface CreateVpnProfileInput {
  name: string;
  serverAddress: string;
  preSharedKey: string;
  username: string;
  password: string;
  regionLabel?: string;
  splitTunneling?: boolean;
  dnsServer?: string;
  notes?: string;
}

export interface UpdateVpnProfileInput {
  id: string;
  name?: string;
  serverAddress?: string;
  preSharedKey?: string;
  username?: string;
  password?: string;
  regionLabel?: string;
  splitTunneling?: boolean;
  dnsServer?: string;
  notes?: string;
}

export class DomainValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainValidationError';
  }
}

const HOST_REGEX = /^[a-zA-Z0-9.-]+$/;
const IPV4_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;

export function validateProfileFields(input: {
  name: string;
  serverAddress: string;
  preSharedKey: string;
  username: string;
  password: string;
  dnsServer?: string;
}): void {
  const name = input.name.trim();
  const server = input.serverAddress.trim();
  const psk = input.preSharedKey.trim();
  const username = input.username.trim();
  const password = input.password;

  if (!name || name.length < 2 || name.length > 48) {
    throw new DomainValidationError('Profile name must be between 2 and 48 characters.');
  }
  if (!server || !HOST_REGEX.test(server)) {
    throw new DomainValidationError('Server address must be a valid hostname or IPv4 address.');
  }
  if (!psk) {
    throw new DomainValidationError('Pre-Shared Key (IPsec PSK) is required for L2TP.');
  }
  if (!username) {
    throw new DomainValidationError('Username is required.');
  }
  if (!password) {
    throw new DomainValidationError('Password is required.');
  }
  if (input.dnsServer && input.dnsServer.trim().length > 0) {
    const dns = input.dnsServer.trim();
    if (!IPV4_REGEX.test(dns)) {
      throw new DomainValidationError('Custom DNS must be a valid IPv4 address (e.g., 1.1.1.1).');
    }
  }
}

export function buildWindowsConnectionName(profileId: string): string {
  const sanitized = profileId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  return `ML2TP_${sanitized}`;
}
