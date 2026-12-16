"use client";

import { useState } from "react";
import { flexRender } from "@tanstack/react-table/flex-render";
import { getCoreRowModel, getSortedRowModel, useLegacyTable, type LegacyColumnDef } from "@tanstack/react-table/legacy";

type Sort = { id: string; desc: boolean };

export function DataTable<T extends Record<string, unknown>>({ columns, data, empty }: { columns: LegacyColumnDef<T, unknown>[]; data: T[]; empty: string }) {
  const [sorting, setSorting] = useState<Sort[]>([]);
  const table = useLegacyTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (data.length === 0) return <div className="empty">{empty}</div>;

  return (
    <div style={{ overflowX: "auto" }}>
      <table className="data">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th key={header.id}>
                  {header.isPlaceholder ? null : (
                    <button
                      type="button"
                      className="btn-quiet"
                      onClick={header.column.getToggleSortingHandler()}
                      style={{ padding: 0, fontWeight: 600 }}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getIsSorted() === "asc" ? " ↑" : header.column.getIsSorted() === "desc" ? " ↓" : ""}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
