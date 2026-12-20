export type {
  HemsCustomerRow,
  HemsDataReader,
  HemsDataset,
  HemsEmployeeRow,
  HemsJobRow,
  HemsSqlConfig,
  MasterDataSyncProvider,
  SyncChangeItem,
  SyncChangesReport,
  SyncFieldDiff,
  SyncGroupChanges,
  SyncOptions,
  SyncSummary,
} from './types.js';

export {
  EXCLUDED_SENSITIVE_COLUMNS,
  HEMS_SOURCE_NAME,
  buildEmployeeUsername,
  buildJobTypeCode,
  classifyHemsCustomerType,
  formatAddress,
  formatDisplayName,
  mapHemsCustomerRow,
  mapHemsEmployeeRow,
  mapHemsJobRow,
  type AddressFields,
  type MappedCustomerAndSite,
  type MappedEmployee,
  type MappedJobType,
} from './mappers.js';

export { HEMS_QUERIES, createMssqlHemsReader, testHemsConnection } from './hems-sql-reader.js';

export {
  HemsEconSyncProvider,
  createDrizzleSyncPersistence,
  type HemsEconSyncProviderDeps,
  type SyncPersistence,
} from './hems-econ-provider.js';

export {
  createEmptyChangesReport,
  diffCustomer,
  diffEmployee,
  diffJobType,
  diffSite,
  type ExistingSyncSnapshot,
} from './sync-diff.js';
