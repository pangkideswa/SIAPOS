"use client"

import * as React from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { PaginationControls } from "@/components/ui/pagination-controls"

export interface Column<T> {
  key: string
  header: React.ReactNode
  className?: string
  render?: (item: T, index: number) => React.ReactNode
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  loading?: boolean
  emptyMessage?: string
  onRowClick?: (item: T) => void
  page?: number
  perPage?: number
  total?: number
  onPageChange?: (page: number) => void
  mobileTitleKey?: string
}

export function DataTable<T extends object = Record<string, unknown>>({
  columns,
  data,
  loading = false,
  emptyMessage = "Tidak ada data",
  onRowClick,
  page,
  perPage,
  total,
  onPageChange,
  mobileTitleKey,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">Memuat data...</p>
        </div>
      </div>
    )
  }

  const hasPagination = page !== undefined && perPage !== undefined && total !== undefined && onPageChange;

  return (
    <div className="space-y-4">
      <div className="min-w-0 lg:overflow-hidden lg:rounded-lg lg:border lg:border-border lg:bg-card">
        <Table role="table" className="block lg:table">
          <TableHeader role="rowgroup" className={columns.some((column) => column.key === "select") ? "block lg:table-header-group" : "hidden lg:table-header-group"}>
            <TableRow role="row" className="block border-0 lg:table-row lg:border-b lg:bg-muted/50">
              {columns.map((col) => (
                <TableHead key={col.key} role="columnheader" className={`${col.className ?? ""} ${col.key === "select" ? "flex h-9 items-center gap-2 lg:table-cell lg:h-10" : "hidden lg:table-cell"}`}>
                  {col.header}
                  {col.key === "select" && <span className="text-xs text-muted-foreground lg:hidden">Pilih semua di halaman ini</span>}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody role="rowgroup" className="grid gap-3 sm:grid-cols-2 lg:table-row-group">
            {data.length === 0 ? (
              <TableRow role="row" className="block max-lg:card-accent rounded-lg border bg-card sm:col-span-2 lg:table-row lg:rounded-none lg:border-0">
                <TableCell
                  colSpan={columns.length}
                  role="cell"
                  className="flex h-24 items-center justify-center whitespace-normal text-center text-muted-foreground lg:table-cell"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              data.map((item, i) => (
                <TableRow role="row"
                  key={String((item as Record<string, unknown>).id ?? i)}
                  className={`relative max-lg:card-accent grid min-w-0 grid-cols-2 items-start gap-x-3 gap-y-2 rounded-lg border bg-card p-3 lg:table-row lg:rounded-none lg:border-x-0 lg:border-t-0 lg:bg-transparent lg:p-0 ${onRowClick ? "cursor-pointer hover:bg-muted/30" : ""}`}
                  onClick={() => onRowClick?.(item)}
                >
                  {columns.map((col) => {
                    const isTitle = col.key === mobileTitleKey
                    const isSelection = col.key === "select"
                    const isAction = col.key === "actions"
                    return (
                      <TableCell key={col.key} role="cell"
                        className={`block min-w-0 max-w-full whitespace-normal p-0 [overflow-wrap:anywhere] lg:table-cell lg:whitespace-nowrap lg:p-2 lg:[overflow-wrap:normal] ${col.className ?? ""} max-lg:w-auto
                          ${isTitle ? "max-lg:order-first max-lg:col-span-2 max-lg:min-h-6 max-lg:font-semibold" : ""}
                          ${isTitle && columns.some((column) => column.key === "select") ? "max-lg:pr-9" : ""}
                          ${isSelection ? mobileTitleKey ? "max-lg:absolute max-lg:right-3 max-lg:top-3" : "max-lg:col-span-2" : ""}
                          ${isAction ? "max-lg:col-span-2 max-lg:border-t max-lg:pt-2" : ""}`}>
                        {!isTitle && typeof col.header === "string" && col.header && (
                          <div className="mb-0.5 text-xs text-muted-foreground lg:hidden">{col.header}</div>
                        )}
                        <div className="min-w-0 max-w-full max-lg:[&>div]:flex-wrap max-lg:[&_button]:max-w-full max-lg:[&_button]:whitespace-normal">
                          {col.render
                            ? col.render(item, i)
                            : String((item as Record<string, unknown>)[col.key] ?? "-")}
                        </div>
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {hasPagination && (
        <PaginationControls
          page={page!}
          total={total!}
          perPage={perPage!}
          onPageChange={onPageChange!}
        />
      )}
    </div>
  )
}
