import {
  DomainValidationError,
  validateProfileFields,
  type UpdateVpnProfileInput,
  type VpnProfileProps,
} from '../../domain/entities/VpnProfile';
import type { IActivityLogRepository } from '../../domain/repositories/IActivityLogRepository';
import type { IVpnProfileRepository } from '../../domain/repositories/IVpnProfileRepository';

export class UpdateProfileUseCase {
  constructor(
    private readonly profileRepo: IVpnProfileRepository,
    private readonly logRepo: IActivityLogRepository,
  ) {}

  async execute(input: UpdateVpnProfileInput): Promise<VpnProfileProps> {
    const existing = await this.profileRepo.findById(input.id);
    if (!existing) {
      throw new DomainValidationError(`Profile not found: ${input.id}`);
    }

    const merged = {
      name: (input.name ?? existing.name).trim(),
      serverAddress: (input.serverAddress ?? existing.serverAddress).trim(),
      preSharedKey: (input.preSharedKey ?? existing.preSharedKey).trim(),
      username: (input.username ?? existing.username).trim(),
      password: input.password ?? existing.password,
      regionLabel: (input.regionLabel ?? existing.regionLabel).trim(),
      dnsServer: (input.dnsServer ?? existing.dnsServer).trim(),
      notes: (input.notes ?? existing.notes).trim(),
      splitTunneling: input.splitTunneling ?? existing.splitTunneling,
    };

    validateProfileFields(merged);

    const updated = await this.profileRepo.update({
      id: input.id,
      ...merged,
    });

    await this.logRepo.append({
      level: 'info',
      source: 'PROFILE',
      message: `Updated profile "${updated.name}" (${updated.serverAddress})`,
    });

    return updated;
  }
}
