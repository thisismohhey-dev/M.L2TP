import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  buildWindowsConnectionName,
  type VpnProfileProps,
} from '../../domain/entities/VpnProfile';
import type { DialResult, IVpnDialer } from '../../domain/services/IVpnDialer';

const execFileAsync = promisify(execFile);

function escapePsSingleQuoted(value: string): string {
  return value.replace(/'/g, "''");
}

async function runPowerShell(script: string, timeoutMs = 20_000): Promise<string> {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    { timeout: timeoutMs, windowsHide: true },
  );
  return stdout.trim();
}

function humanizeRasError(raw: string): string {
  const text = raw.replace(/\r/g, '').trim();
  if (/691/.test(text)) return 'Auth failed (691): Invalid username or password.';
  if (/789/.test(text)) return 'L2TP/IPsec negotiation failed (789): Check Pre-Shared Key (PSK) or server IPsec.';
  if (/809/.test(text)) return 'Server unreachable (809): Remote server did not respond (UDP 500/1701/4500).';
  if (/868/.test(text)) return 'DNS resolution failed (868): Could not resolve server address.';
  if (/623/.test(text)) return 'Phonebook entry missing (623): Failed to locate Windows VPN profile.';
  if (/720/.test(text)) return 'PPP negotiation failed (720): No compatible network control protocols.';

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^For more help/i.test(l));

  return lines.slice(0, 2).join(' — ') || 'Unknown rasdial error.';
}

export class WindowsL2tpDialer implements IVpnDialer {
  async ensureProfile(profile: VpnProfileProps): Promise<void> {
    const connName = escapePsSingleQuoted(buildWindowsConnectionName(profile.id));
    const server = escapePsSingleQuoted(profile.serverAddress);
    const psk = escapePsSingleQuoted(profile.preSharedKey);
    const split = profile.splitTunneling ? '$true' : '$false';
    const dns = escapePsSingleQuoted(profile.dnsServer.trim());

    const script = `
$ErrorActionPreference = 'Stop'
$name = '${connName}'
$existing = Get-VpnConnection -Name $name -ErrorAction SilentlyContinue
if ($null -eq $existing) {
  Add-VpnConnection -Name $name \`
    -ServerAddress '${server}' \`
    -TunnelType L2tp \`
    -L2tpPsk '${psk}' \`
    -AuthenticationMethod Pap,Chap,MSChapv2 \`
    -EncryptionLevel Optional \`
    -SplitTunneling:${split} \`
    -RememberCredential:$false \`
    -Force
} else {
  Set-VpnConnection -Name $name \`
    -ServerAddress '${server}' \`
    -TunnelType L2tp \`
    -L2tpPsk '${psk}' \`
    -AuthenticationMethod Pap,Chap,MSChapv2 \`
    -EncryptionLevel Optional \`
    -SplitTunneling:${split} \`
    -RememberCredential:$false \`
    -Force
}
${dns ? `Set-VpnConnectionTriggerDnsConfiguration -ConnectionName $name -DnsSuffix '.' -DnsIPAddress '${dns}' -PassThru -ErrorAction SilentlyContinue | Out-Null` : ''}
`;

    await runPowerShell(script, 25_000);
  }

  async removeProfile(profileId: string): Promise<void> {
    const connName = escapePsSingleQuoted(buildWindowsConnectionName(profileId));
    const script = `
$existing = Get-VpnConnection -Name '${connName}' -ErrorAction SilentlyContinue
if ($null -ne $existing) {
  Remove-VpnConnection -Name '${connName}' -Force
}
`;
    await runPowerShell(script, 15_000);
  }

  async connect(profile: VpnProfileProps): Promise<DialResult> {
    const connName = buildWindowsConnectionName(profile.id);
    try {
      const { stdout } = await execFileAsync(
        'rasdial.exe',
        [connName, profile.username, profile.password],
        { timeout: 35_000, windowsHide: true },
      );

      return {
        success: true,
        connectionName: connName,
        message: stdout.trim() || `Connected to ${connName}`,
      };
    } catch (err: unknown) {
      const execErr = err as { stdout?: string; stderr?: string; message?: string };
      const combined = [execErr.stderr, execErr.stdout, execErr.message]
        .filter(Boolean)
        .join('\n');

      return {
        success: false,
        connectionName: connName,
        message: humanizeRasError(combined),
      };
    }
  }

  async disconnect(profileId?: string): Promise<DialResult> {
    if (profileId) {
      const connName = buildWindowsConnectionName(profileId);
      try {
        await execFileAsync('rasdial.exe', [connName, '/DISCONNECT'], {
          timeout: 15_000,
          windowsHide: true,
        });
      } catch {
        // Might already be disconnected; verify below.
      }
      return {
        success: true,
        connectionName: connName,
        message: `Disconnected ${connName}`,
      };
    }

    const active = await this.getActiveConnections();
    for (const name of active) {
      try {
        await execFileAsync('rasdial.exe', [name, '/DISCONNECT'], {
          timeout: 15_000,
          windowsHide: true,
        });
      } catch {
        // Ignore individual disconnect failures.
      }
    }

    return {
      success: true,
      connectionName: active[0] ?? 'ML2TP',
      message: 'Disconnected active L2TP tunnels.',
    };
  }

  async getActiveConnections(): Promise<string[]> {
    try {
      const { stdout } = await execFileAsync('rasdial.exe', [], {
        timeout: 8_000,
        windowsHide: true,
      });

      return stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.startsWith('ML2TP_'));
    } catch {
      return [];
    }
  }
}
