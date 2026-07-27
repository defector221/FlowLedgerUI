import type { ImportModuleCode } from '@/types/api'

export const IMPORT_WIZARD_STEPS = [
  { id: 1, key: 'source', label: 'Source' },
  { id: 2, key: 'module', label: 'Module' },
  { id: 3, key: 'upload', label: 'Upload' },
  { id: 4, key: 'mapping', label: 'Mapping' },
  { id: 5, key: 'validate', label: 'Validate' },
  { id: 6, key: 'preview', label: 'Preview' },
  { id: 7, key: 'import', label: 'Import' },
  { id: 8, key: 'results', label: 'Results' },
] as const

export type ImportWizardStepKey = (typeof IMPORT_WIZARD_STEPS)[number]['key']

export const MIGRATION_MODULES: ImportModuleCode[] = [
  'BRANCH',
  'STORE',
  'WAREHOUSE',
  'CUSTOMER',
  'SUPPLIER',
  'PRODUCT',
  'BARCODE',
  'COA',
  'OPENING_STOCK',
  'OPENING_BALANCE',
  'SALES_INVOICE',
  'PURCHASE_INVOICE',
  'POS_SALE',
  'JOURNAL_ENTRY',
  'PAYMENT',
  'RECEIPT',
]

export const MODULE_LABELS: Record<ImportModuleCode, string> = {
  BRANCH: 'Branches',
  STORE: 'Stores',
  WAREHOUSE: 'Warehouses',
  CUSTOMER: 'Customers',
  SUPPLIER: 'Suppliers',
  PRODUCT: 'Products',
  BARCODE: 'Barcodes',
  COA: 'Chart of Accounts',
  OPENING_STOCK: 'Opening Stock',
  OPENING_BALANCE: 'Opening Balances',
  SALES_INVOICE: 'Sales Invoices',
  PURCHASE_INVOICE: 'Purchase Invoices',
  POS_SALE: 'POS Sales',
  JOURNAL_ENTRY: 'Journal Entries',
  PAYMENT: 'Payments',
  RECEIPT: 'Receipts',
}

/** Recommended migration order for the playbook checklist. */
export const MIGRATION_PLAYBOOK: { label: string; modules: ImportModuleCode[] }[] = [
  { label: 'Locations', modules: ['BRANCH', 'STORE', 'WAREHOUSE'] },
  { label: 'Finance setup', modules: ['COA'] },
  { label: 'Masters', modules: ['CUSTOMER', 'SUPPLIER', 'PRODUCT', 'BARCODE'] },
  { label: 'Opening balances', modules: ['OPENING_STOCK', 'OPENING_BALANCE'] },
  { label: 'Transactions', modules: ['SALES_INVOICE', 'PURCHASE_INVOICE', 'POS_SALE'] },
  { label: 'Cash & journals', modules: ['PAYMENT', 'RECEIPT', 'JOURNAL_ENTRY'] },
]

export const EXPORT_FORMATS = ['CSV', 'XLSX', 'JSON'] as const
