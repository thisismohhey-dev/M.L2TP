import type { VpnProfileProps } from '../../domain/entities/VpnProfile';
import type { IVpnProfileRepository } from '../../domain/repositories/IVpnProfileRepository';

export class ListProfilesUseCase {
  constructor(private readonly profileRepo: IVpnProfileRepository) {}

  async execute(): Promise<VpnProfileProps[]> {
    return this.profileRepo.findAll();
  }
}
