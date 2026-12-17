import { GpsProtocol, NormalizedLocationEvent } from '@municipal/shared';
import { IGPSDevice } from '../models';

export interface IGpsVendorAdapter {
  readonly vendorName: string;
  readonly protocol: GpsProtocol;
  parse(rawPayload: unknown, device: IGPSDevice): NormalizedLocationEvent;
}

