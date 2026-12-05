import {
  ClientPackageRow,
  PackageRow,
  SERVICE_TYPES,
  ServiceType,
} from '@/utils/gym-logic';

export function unwrapRelation<T>(relation: T | T[] | null | undefined): T | null {
  if (Array.isArray(relation)) return relation[0] ?? null;
  return relation ?? null;
}

export type RawPackageRow = {
  id: number;
  name: string;
  price?: number | null;
  total_classes: number | null;
  expires_in_weeks: number | null;
  service_type: string;
  is_unlimited: boolean;
  package_kind?: string;
};

export type RawClientPackageRow = {
  id: number;
  client_id?: number;
  package_id: number;
  classes_remaining: number | null;
  start_date: string | null;
  expiration_date: string | null;
  payment_status: string;
  packages: RawPackageRow | RawPackageRow[] | null;
};

function toServiceType(value: string): ServiceType {
  return value === SERVICE_TYPES.PERSONAL_TRAINING
    ? SERVICE_TYPES.PERSONAL_TRAINING
    : SERVICE_TYPES.GROUP;
}

function toPackageKind(value: string | undefined): PackageRow['package_kind'] {
  if (
    value === 'membership'
    || value === 'class_pack'
    || value === 'drop_in'
    || value === 'promotion'
  ) {
    return value;
  }

  return undefined;
}

export function normalizePackageRow(row: RawPackageRow): PackageRow {
  return {
    id: row.id,
    name: row.name,
    price: row.price,
    total_classes: row.total_classes,
    expires_in_weeks: row.expires_in_weeks,
    service_type: toServiceType(row.service_type),
    is_unlimited: row.is_unlimited,
    package_kind: toPackageKind(row.package_kind),
  };
}

export function normalizeClientPackageRow(row: RawClientPackageRow): ClientPackageRow {
  const pkg = unwrapRelation(row.packages);

  return {
    id: row.id,
    client_id: row.client_id,
    package_id: row.package_id,
    classes_remaining: row.classes_remaining,
    start_date: row.start_date,
    expiration_date: row.expiration_date,
    payment_status: row.payment_status,
    packages: pkg ? normalizePackageRow(pkg) : null,
  };
}
