import {
  validateProfileFields,
  type CreateVpnProfileInput,
  type VpnProfileProps,
} from '../../domain/entities/VpnProfile';
import type { IActivityLogRepository } from '../../domain/repositories/IActivityLogRepository';
import type { IVpnProfileRepository } from '../../domain/repositories/IVpnProfileRepository';

export class CreateProfileUseCase {
  constructor(
    private readonly profileRepo: IVpnProfileRepository,
    private readonly logRepo: IActivityLogRepository,
  ) {}

  async execute(input: CreateVpnProfileInput): Promise<VpnProfileProps> {
    validateProfileFields(input);

    const created = await this.profileRepo.create({
      ...input,
      name: input.name.trim(),
      serverAddress: input.serverAddress.trim(),
      preSharedKey: input.preSharedKey.trim(),
      username: input.username.trim(),
      regionLabel: (input.regionLabel ?? '').trim(),
      dnsServer: (input.dnsServer ?? '').trim(),
      notes: (input.notes ?? '').trim(),
      splitTunneling: Boolean(input.splitTunneling),
    });

    await this.logRepo.append({
      level: 'ok',
      source: 'PROFILE',
      message: `Added L2TP profile "${created.name}" (${created.serverAddress})`,
    });

    return created;
  }
}
