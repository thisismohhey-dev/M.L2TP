import type {
  CreateVpnProfileInput,
  UpdateVpnProfileInput,
  VpnProfileProps,
} from '../entities/VpnProfile';

export interface IVpnProfileRepository {
  findAll(): Promise<VpnProfileProps[]>;
  findById(id: string): Promise<VpnProfileProps | null>;
  create(input: CreateVpnProfileInput): Promise<VpnProfileProps>;
  update(input: UpdateVpnProfileInput): Promise<VpnProfileProps>;
  delete(id: string): Promise<boolean>;
  recordConnection(id: string, connectedAt: number): Promise<void>;
}
