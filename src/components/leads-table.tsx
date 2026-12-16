"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";
import { DataTable } from "@/components/data-table";
import { Pill } from "@/components/ui";

export type LeadRow = {
  id: string;
  name: string;
  company: string;
  email: string;
  stage: string;
  score: number;
  source: string;
  when: string;
};

export function LeadsTable({ rows }: { rows: LeadRow[] }) {
  const columns = useMemo<LegacyColumnDef<LeadRow, unknown>[]>(() => [
    {
      accessorKey: "name",
      header: "Name",
      cell: ({ row }) => <Link href={`/app/leads/${row.original.id}`}>{row.original.name}</Link>,
    },
    { accessorKey: "company", header: "Company" },
    { accessorKey: "email", header: "Email" },
    { accessorKey: "stage", header: "Stage", cell: ({ row }) => <Pill value={row.original.stage} /> },
    { accessorKey: "score", header: "Score" },
    { accessorKey: "source", header: "Source" },
    { accessorKey: "when", header: "Added" },
  ], []);
  return <DataTable columns={columns} data={rows} empty="No leads in this view." />;
}
