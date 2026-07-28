import type { RoleCode } from '@/types/api'

const ROLE_PERMISSIONS: Record<RoleCode, string[]> = {
  ORGANIZATION_ADMIN: ['*'],
  ACCOUNTANT: [
    'sales:read',
    'sales:write',
    'purchases:read',
    'purchases:write',
    'payments:read',
    'payments:write',
    'reports:read',
    'accounting:read',
    'accounting:write',
    'customers:read',
    'customers:write',
    'suppliers:read',
    'products:read',
    'products:write',
    'inventory:read',
    'transport:read',
    'retail:read',
    'AI_CHAT',
    'AI_RECOMMENDATION',
    'MIGRATION_READ',
    'MIGRATION_WRITE',
    'MIGRATION_EXPORT',
  ],
  SALES_MANAGER: [
    'sales:read',
    'sales:write',
    'customers:read',
    'customers:write',
    'products:read',
    'payments:read',
    'payments:write',
    'retail:read',
    'retail:write',
    'AI_CHAT',
    'MIGRATION_READ',
    'MIGRATION_EXPORT',
  ],
  PURCHASE_MANAGER: [
    'purchases:read',
    'purchases:write',
    'suppliers:read',
    'suppliers:write',
    'products:read',
    'payments:read',
    'payments:write',
    'AI_CHAT',
    'MIGRATION_READ',
    'MIGRATION_EXPORT',
  ],
  INVENTORY_MANAGER: [
    'inventory:read',
    'inventory:write',
    'products:read',
    'products:write',
    'warehouses:read',
    'warehouses:write',
    'categories:read',
    'categories:write',
    'transport:read',
    'retail:read',
    'AI_CHAT',
    'AI_RECOMMENDATION',
    'MIGRATION_READ',
    'MIGRATION_EXPORT',
  ],
  VIEWER: [
    'sales:read',
    'purchases:read',
    'inventory:read',
    'customers:read',
    'suppliers:read',
    'products:read',
    'reports:read',
    'payments:read',
    'AI_CHAT',
  ],
  RETAIL_CASHIER: ['retail:read', 'retail:write', 'products:read', 'customers:read', 'sales:read', 'AI_CHAT'],
  RETAIL_STORE_MANAGER: [
    'retail:read',
    'retail:write',
    'products:read',
    'products:write',
    'customers:read',
    'sales:read',
    'sales:write',
    'inventory:read',
    'payments:read',
    'reports:read',
    'commerce:read',
    'AI_CHAT',
  ],
  RETAIL_ADMIN: [
    'retail:read',
    'retail:write',
    'products:read',
    'products:write',
    'customers:read',
    'sales:read',
    'sales:write',
    'inventory:read',
    'payments:read',
    'reports:read',
    'commerce:read',
    'AI_CHAT',
  ],
  RETAIL_REGIONAL_MANAGER: ['retail:read', 'reports:read', 'sales:read', 'AI_CHAT'],
  BRANCH_MANAGER: ['sales:read', 'purchases:read', 'inventory:read', 'reports:read', 'retail:read'],
  WAREHOUSE_MANAGER: ['inventory:read', 'inventory:write', 'warehouses:read', 'warehouses:write', 'products:read'],
  REGIONAL_MANAGER: ['retail:read', 'reports:read', 'sales:read', 'inventory:read', 'AI_CHAT'],
  COMMERCE_ADMIN: [
    'commerce:read',
    'commerce:write',
    'retail:read',
    'products:read',
    'inventory:read',
    'sales:read',
    'reports:read',
    'AI_CHAT',
  ],
  COMMERCE_STORE_MANAGER: [
    'commerce:read',
    'retail:read',
    'products:read',
    'inventory:read',
    'sales:read',
    'AI_CHAT',
  ],
}

export function hasRole(roles: RoleCode[] | undefined, role: RoleCode): boolean {
  return roles?.includes(role) ?? false
}

export function hasAnyRole(roles: RoleCode[] | undefined, required: RoleCode[]): boolean {
  return required.some((role) => hasRole(roles, role))
}

export function canAccess(roles: RoleCode[] | undefined, permission: string): boolean {
  if (!roles?.length) return false
  return roles.some((role) => {
    const permissions = ROLE_PERMISSIONS[role] ?? []
    return permissions.includes('*') || permissions.includes(permission)
  })
}

export function canManageUsers(roles: RoleCode[] | undefined): boolean {
  return hasRole(roles, 'ORGANIZATION_ADMIN')
}

export function canManageOrganization(roles: RoleCode[] | undefined): boolean {
  return hasRole(roles, 'ORGANIZATION_ADMIN')
}

export function canManageBranches(roles: RoleCode[] | undefined): boolean {
  return hasAnyRole(roles, ['ORGANIZATION_ADMIN', 'BRANCH_MANAGER', 'REGIONAL_MANAGER'])
}

export function canManageWarehouses(roles: RoleCode[] | undefined): boolean {
  if (hasRole(roles, 'ORGANIZATION_ADMIN')) return true
  return hasAnyRole(roles, ['INVENTORY_MANAGER', 'WAREHOUSE_MANAGER'])
}

/** Matches backend store/branch admin APIs. */
export function canManageBranchesNav(roles: RoleCode[] | undefined): boolean {
  return canManageOrganization(roles) || canManageBranches(roles)
}

/** Matches backend @PreAuthorize('RETAIL_STORE_MANAGE') — stores, counters, cashiers, catalog config. */
export function canManageRetailStores(roles: RoleCode[] | undefined): boolean {
  if (hasRole(roles, 'ORGANIZATION_ADMIN')) return true
  return hasAnyRole(roles, ['RETAIL_STORE_MANAGER', 'RETAIL_ADMIN'])
}

/** Matches backend @PreAuthorize('RETAIL_SHIFT') — open/close shifts (cashiers included). */
export function canManageRetailShifts(roles: RoleCode[] | undefined): boolean {
  if (hasRole(roles, 'ORGANIZATION_ADMIN')) return true
  return hasAnyRole(roles, ['RETAIL_CASHIER', 'RETAIL_STORE_MANAGER', 'RETAIL_ADMIN'])
}

/** Matches backend migration write APIs — org admin, accountant, or MIGRATION_WRITE. */
export function canManageMigration(roles: RoleCode[] | undefined): boolean {
  if (hasAnyRole(roles, ['ORGANIZATION_ADMIN', 'ACCOUNTANT'])) return true
  return canAccess(roles, 'MIGRATION_WRITE')
}

/** View migration center, history, and exports. */
export function canViewMigration(roles: RoleCode[] | undefined): boolean {
  if (canManageMigration(roles)) return true
  return canAccess(roles, 'MIGRATION_READ')
}

export const MODULE_PERMISSIONS = {
  dashboard: 'sales:read',
  customers: 'customers:read',
  suppliers: 'suppliers:read',
  products: 'products:read',
  categories: 'products:read',
  warehouses: 'warehouses:read',
  inventory: 'inventory:read',
  sales: 'sales:read',
  purchases: 'purchases:read',
  leads: 'sales:read',
  marketing: 'sales:read',
  payments: 'payments:read',
  reports: 'reports:read',
  accounting: 'accounting:read',
  transport: 'transport:read',
  retail: 'retail:read',
  commerce: 'commerce:read',
  templates: 'sales:read',
  settings: 'org:read',
  billing: 'org:read',
  users: 'users:read',
  audit: 'reports:read',
  ai: 'AI_CHAT',
  aiRecommendations: 'AI_RECOMMENDATION',
  aiWorkflow: 'AI_WORKFLOW',
  migration: 'MIGRATION_READ',
} as const

export function canAccessModule(roles: RoleCode[] | undefined, module: keyof typeof MODULE_PERMISSIONS): boolean {
  if (hasRole(roles, 'ORGANIZATION_ADMIN')) return true
  const permission = MODULE_PERMISSIONS[module]
  if (permission === 'org:read' || permission === 'users:read') return hasRole(roles, 'ORGANIZATION_ADMIN')
  return canAccess(roles, permission)
}

/** RBAC permission check combined with platform module entitlement (caller supplies module flag). */
export function canAccessCapability(
  roles: RoleCode[] | undefined,
  module: keyof typeof MODULE_PERMISSIONS,
  moduleEnabled: boolean,
): boolean {
  return moduleEnabled && canAccessModule(roles, module)
}
