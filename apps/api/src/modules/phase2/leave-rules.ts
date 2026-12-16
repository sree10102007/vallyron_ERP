import { z } from "zod";

export const leaveDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    if (value.startsWith("0000")) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Enter a valid calendar date");

export const leaveDateRangeSchema = z.object({ startDate: leaveDateSchema, endDate: leaveDateSchema })
  .refine((range) => range.startDate <= range.endDate, "End date must be on or after start date");

export function businessDaysInclusive(start: string, end: string): number {
  if (start > end) return 0;
  const current = new Date(`${start}T00:00:00.000Z`);
  const last = new Date(`${end}T00:00:00.000Z`);
  let weekdays = 0;
  while (current <= last) {
    const day = current.getUTCDay();
    if (day !== 0 && day !== 6) weekdays += 1;
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return weekdays;
}
