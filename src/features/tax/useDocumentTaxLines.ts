import { useEffect, useMemo, useState } from 'react'
import { taxApi, type LegacyTaxCalculateResult, type SplitStrategy, type TaxType } from '@/services/api'

export type TaxLineInput = {
  id: number
  quantity: number
  rate: number
  discountPercent: number
  taxRate: number
  taxType?: TaxType
  splitStrategy?: SplitStrategy
  cgstSharePercent?: number
  sgstSharePercent?: number
}

const emptyResult: LegacyTaxCalculateResult = {
  taxable: 0,
  cgst: 0,
  sgst: 0,
  igst: 0,
  otherTax: 0,
  lineTotal: 0,
}

export function useDocumentTaxLines(
  lines: TaxLineInput[],
  organizationStateCode: string,
  placeOfSupplyStateCode: string,
  taxInclusive = false,
) {
  const [results, setResults] = useState<Record<number, LegacyTaxCalculateResult>>({})
  const signature = useMemo(
    () =>
      JSON.stringify({
        organizationStateCode,
        placeOfSupplyStateCode,
        taxInclusive,
        lines: lines.map((line) => ({
          id: line.id,
          quantity: line.quantity,
          rate: line.rate,
          discountPercent: line.discountPercent,
          taxRate: line.taxRate,
          taxType: line.taxType,
          splitStrategy: line.splitStrategy,
          cgstSharePercent: line.cgstSharePercent,
          sgstSharePercent: line.sgstSharePercent,
        })),
      }),
    [lines, organizationStateCode, placeOfSupplyStateCode, taxInclusive],
  )

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(async () => {
      const next: Record<number, LegacyTaxCalculateResult> = {}
      await Promise.all(
        lines.map(async (line) => {
          const discount = (line.quantity * line.rate * (line.discountPercent || 0)) / 100
          try {
            const result = await taxApi.calculate({
              organizationStateCode: organizationStateCode || '00',
              placeOfSupplyStateCode: placeOfSupplyStateCode || organizationStateCode || '00',
              taxRate: line.taxRate || 0,
              taxInclusive,
              quantity: line.quantity,
              rate: line.rate,
              discount,
              taxType: line.taxType,
              splitStrategy: line.splitStrategy,
              cgstSharePercent: line.cgstSharePercent,
              sgstSharePercent: line.sgstSharePercent,
            })
            next[line.id] = result
          } catch {
            next[line.id] = emptyResult
          }
        }),
      )
      if (!cancelled) setResults(next)
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [signature, lines, organizationStateCode, placeOfSupplyStateCode, taxInclusive])

  const lineTaxable = (lineId: number) => results[lineId]?.taxable ?? 0
  const lineTaxAmount = (lineId: number) => {
    const result = results[lineId]
    if (!result) return 0
    return result.cgst + result.sgst + result.igst + result.otherTax
  }
  const lineAmount = (lineId: number) => results[lineId]?.lineTotal ?? 0
  const documentTotals = useMemo(() => {
    return lines.reduce(
      (acc, line) => {
        const result = results[line.id] ?? emptyResult
        acc.subtotal += line.quantity * line.rate
        acc.discount += (line.quantity * line.rate * (line.discountPercent || 0)) / 100
        acc.taxable += result.taxable
        acc.tax += result.cgst + result.sgst + result.igst + result.otherTax
        acc.grand += result.lineTotal
        return acc
      },
      { subtotal: 0, discount: 0, taxable: 0, tax: 0, grand: 0 },
    )
  }, [lines, results])

  return {
    results,
    lineTaxable,
    lineTaxAmount,
    lineAmount,
    documentTotals,
    ready: Object.keys(results).length === lines.length,
  }
}
