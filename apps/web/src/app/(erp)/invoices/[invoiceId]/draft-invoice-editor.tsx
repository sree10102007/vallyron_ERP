"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useEffect } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { createInvoiceSchema, type CreateInvoiceInput } from "@vallyron/shared";
import type { z } from "zod";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
type Invoice = any;

export function DraftInvoiceEditor({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const queryClient = useQueryClient();
  const form = useForm<z.input<typeof createInvoiceSchema>, unknown, CreateInvoiceInput>({
    resolver: zodResolver(createInvoiceSchema),
    defaultValues: { clientId: "", issueDate: new Date(), dueDate: new Date(), placeOfSupply: "29", discountPaise: 0, lines: [] },
  });
  const lines = useFieldArray({ control: form.control, name: "lines" });
  useEffect(() => {
    form.reset({
      clientId: invoice.clientId,
      issueDate: new Date(invoice.issueDate),
      dueDate: new Date(invoice.dueDate),
      placeOfSupply: invoice.placeOfSupply,
      // Stored line discounts already include the original distributed invoice discount.
      discountPaise: 0,
      lines: invoice.lines.map((line: any) => ({ description: line.description, quantity: line.quantityMilli / 1000, unitPricePaise: line.unitPricePaise, discountPaise: line.discountPaise, taxRateBps: line.taxRateBps })),
    });
  }, [form, invoice]);
  const save = useMutation({
    mutationFn: async (input: CreateInvoiceInput) => {
      const response = await fetch(`${api}/invoices/${invoice.id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      if (!response.ok) throw new Error("Draft could not be updated");
      return response.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["invoice", invoice.id] });
      await queryClient.invalidateQueries({ queryKey: ["invoices"] });
      onClose();
    },
  });
  return <div className="fixed inset-0 z-50 flex justify-end bg-black/30"><section className="h-full w-full max-w-[680px] overflow-y-auto bg-[var(--panel)] p-6 shadow-2xl"><div className="flex justify-between"><div><p className="text-xs" style={{ color: "var(--muted)" }}>Finance / Invoices</p><h2 className="mt-1 text-xl font-semibold">Edit draft</h2><p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>Only unpaid drafts can be changed.</p></div><button onClick={onClose}><X size={17}/></button></div><form onSubmit={form.handleSubmit((value) => save.mutate(value))} className="mt-6 space-y-4"><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium">Client<input value={invoice.clientName} disabled className="mt-2 h-10 w-full rounded-lg border bg-[var(--bg)] px-3 text-xs" style={{ borderColor: "var(--line)" }}/></label><label className="text-xs font-medium">Place of supply<input {...form.register("placeOfSupply")} maxLength={2} className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs" style={{ borderColor: "var(--line)" }}/></label><label className="text-xs font-medium">Issue date<input type="date" {...form.register("issueDate", { valueAsDate: true })} className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs" style={{ borderColor: "var(--line)" }}/></label><label className="text-xs font-medium">Due date<input type="date" {...form.register("dueDate", { valueAsDate: true })} className="mt-2 h-10 w-full rounded-lg border bg-transparent px-3 text-xs" style={{ borderColor: "var(--line)" }}/></label></div><div className="flex items-center justify-between"><h3 className="text-xs font-semibold">Line items</h3><button type="button" onClick={() => lines.append({ description: "", quantity: 1, unitPricePaise: 0, discountPaise: 0, taxRateBps: 1800 })} className="text-xs" style={{ color: "var(--accent)" }}>Add line</button></div>{lines.fields.map((field, index) => <div key={field.id} className="rounded-xl border p-3" style={{ borderColor: "var(--line)" }}><div className="flex gap-2"><input {...form.register(`lines.${index}.description`)} placeholder="Description" className="h-9 flex-1 rounded-md border px-2 text-xs" style={{ borderColor: "var(--line)" }}/><button type="button" disabled={lines.fields.length === 1} onClick={() => lines.remove(index)} className="text-rose-600 disabled:opacity-30"><X size={14}/></button></div><div className="mt-2 grid grid-cols-4 gap-2"><input aria-label="Quantity" type="number" min="0.001" step="0.001" {...form.register(`lines.${index}.quantity`, { valueAsNumber: true })} className="h-9 rounded-md border px-2 text-xs" style={{ borderColor: "var(--line)" }}/><input aria-label="Unit price" type="number" min="0" step="0.01" {...form.register(`lines.${index}.unitPricePaise`, { setValueAs: (value) => Math.round(Number(value) * 100) })} className="h-9 rounded-md border px-2 text-xs" style={{ borderColor: "var(--line)" }}/><input aria-label="Line discount" type="number" min="0" step="0.01" {...form.register(`lines.${index}.discountPaise`, { setValueAs: (value) => Math.round(Number(value) * 100) })} className="h-9 rounded-md border px-2 text-xs" style={{ borderColor: "var(--line)" }}/><select aria-label="GST rate" {...form.register(`lines.${index}.taxRateBps`, { setValueAs: (value) => Number(value) })} className="h-9 rounded-md border px-2 text-xs" style={{ borderColor: "var(--line)" }}><option value={0}>0% GST</option><option value={500}>5% GST</option><option value={1200}>12% GST</option><option value={1800}>18% GST</option><option value={2800}>28% GST</option></select></div></div>)}<label className="block text-xs font-medium">Additional invoice discount (₹)<input type="number" min="0" step="0.01" {...form.register("discountPaise", { setValueAs: (value) => Math.round(Number(value) * 100) })} className="mt-2 h-10 w-full rounded-lg border px-3 text-xs" style={{ borderColor: "var(--line)" }}/></label><p className="text-[11px]" style={{ color: "var(--muted)" }}>Existing discounts are preserved in line discounts. Use this only for a new additional invoice-level discount.</p>{save.isError && <p className="text-xs text-rose-600">Could not update this draft. Check all line items, amounts, and dates.</p>}<div className="flex justify-end gap-2 border-t pt-4" style={{ borderColor: "var(--line)" }}><button type="button" onClick={onClose} className="rounded-lg border px-4 py-2 text-xs" style={{ borderColor: "var(--line)" }}>Cancel</button><button disabled={save.isPending} className="rounded-lg px-4 py-2 text-xs text-white disabled:opacity-50" style={{ background: "var(--accent)" }}>{save.isPending ? "Saving…" : "Save changes"}</button></div></form></section></div>;
}
