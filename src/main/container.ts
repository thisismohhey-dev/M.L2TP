import { CreateProfileUseCase } from '../application/use-cases/CreateProfileUseCase';
import { DeleteProfileUseCase } from '../application/use-cases/DeleteProfileUseCase';
import { ListProfilesUseCase } from '../application/use-cases/ListProfilesUseCase';
import { UpdateProfileUseCase } from '../application/use-cases/UpdateProfileUseCase';
import { VpnSessionCoordinator } from '../application/use-cases/VpnSessionCoordinator';
import { createDatabase, type DatabaseContext } from '../infrastructure/database/connection';
import { DrizzleActivityLogRepository } from '../infrastructure/database/DrizzleActivityLogRepository';
import { DrizzleVpnProfileRepository } from '../infrastructure/database/DrizzleVpnProfileRepository';
import { WindowsNetworkMonitor } from '../infrastructure/network/WindowsNetworkMonitor';
import { WindowsL2tpDialer } from '../infrastructure/vpn/WindowsL2tpDialer';

export interface AppContainer {
  dbContext: DatabaseContext;
  listProfiles: ListProfilesUseCase;
  createProfile: CreateProfileUseCase;
  updateProfile: UpdateProfileUseCase;
  deleteProfile: DeleteProfileUseCase;
  session: VpnSessionCoordinator;
  dispose: () => void;
}

export async function createAppContainer(
  dbPath: string,
  wasmDir: string,
): Promise<AppContainer> {
  const dbContext = await createDatabase(dbPath, wasmDir);

  const profileRepo = new DrizzleVpnProfileRepository(dbContext);
  const logRepo = new DrizzleActivityLogRepository(dbContext);
  const vpnDialer = new WindowsL2tpDialer();
  const networkMonitor = new WindowsNetworkMonitor();

  const listProfiles = new ListProfilesUseCase(profileRepo);
  const createProfile = new CreateProfileUseCase(profileRepo, logRepo);
  const updateProfile = new UpdateProfileUseCase(profileRepo, logRepo);
  const deleteProfile = new DeleteProfileUseCase(profileRepo, logRepo, vpnDialer);
  const session = new VpnSessionCoordinator(
    profileRepo,
    logRepo,
    vpnDialer,
    networkMonitor,
  );

  return {
    dbContext,
    listProfiles,
    createProfile,
    updateProfile,
    deleteProfile,
    session,
    dispose: () => {
      dbContext.close();
    },
  };
}
