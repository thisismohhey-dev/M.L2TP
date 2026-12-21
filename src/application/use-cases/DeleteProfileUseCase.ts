import type { IActivityLogRepository } from '../../domain/repositories/IActivityLogRepository';
import type { IVpnProfileRepository } from '../../domain/repositories/IVpnProfileRepository';
import type { IVpnDialer } from '../../domain/services/IVpnDialer';

export class DeleteProfileUseCase {
  constructor(
    private readonly profileRepo: IVpnProfileRepository,
    private readonly logRepo: IActivityLogRepository,
    private readonly vpnDialer: IVpnDialer,
  ) {}

  async execute(id: string): Promise<boolean> {
    const existing = await this.profileRepo.findById(id);
    if (!existing) return false;

    try {
      await this.vpnDialer.removeProfile(id);
    } catch {
      // OS profile might not have been provisioned yet; safe to ignore on delete.
    }

    const deleted = await this.profileRepo.delete(id);
    if (deleted) {
      await this.logRepo.append({
        level: 'warn',
        source: 'PROFILE',
        message: `Deleted profile "${existing.name}" (${existing.serverAddress})`,
      });
    }
    return deleted;
  }
}
