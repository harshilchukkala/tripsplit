import { z } from "zod";
import { CATEGORIES, SPLIT_TYPES, TRAVEL_MODES } from "../types";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date (YYYY-MM-DD)");
const instant = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "must be a valid date/time");
const name = z.string().trim().min(1, "is required").max(80);
const currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "must be a 3-letter currency code");
const timezone = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, "is not a valid time zone");

export const createTripSchema = z
  .object({
    name,
    description: z.string().max(500).default(""),
    origin: name,
    destination: name,
    startDate: date,
    endDate: date,
    currency: currency.default("INR"),
    timezone: timezone.default("Asia/Kolkata"),
    budget: z.number().int().positive().nullable().optional(),
    creatorName: name,
    mode: z.enum(TRAVEL_MODES).default("car"),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "End date must be on or after the start date", path: ["endDate"] });

export const updateTripSchema = z.object({
  name: name.optional(),
  description: z.string().max(500).optional(),
  startDate: date.optional(),
  endDate: date.optional(),
  currency: currency.optional(),
  timezone: timezone.optional(),
  budget: z.number().int().positive().nullable().optional(),
  status: z.enum(["active", "closed"]).optional(),
});

export const joinSchema = z.union([z.object({ name }), z.object({ claimMemberId: z.string().min(1) })]);

export const addMemberSchema = z.object({ name, joinedAt: instant.optional(), leftAt: instant.nullable().optional() });

export const updateMemberSchema = z.object({
  name: name.optional(),
  role: z.enum(["admin", "member"]).optional(),
  joinedAt: instant.optional(),
  leftAt: instant.nullable().optional(),
});

const coord = z.number().finite().nullable().optional();
export const stopFields = {
  name: name.optional(),
  lat: coord,
  lng: coord,
  arriveAt: instant.nullable().optional(),
  departAt: instant.nullable().optional(),
  stayMinutes: z.number().int().min(0).max(60 * 24 * 90).nullable().optional(),
  notes: z.string().max(2000).optional(),
};
export const createStopSchema = z.object({ ...stopFields, name, afterStopId: z.string().nullable().optional() });
export const updateStopSchema = z.object({ ...stopFields, version: z.number().int().optional(), moveAfter: z.string().nullable().optional() });

export const legSchema = z.object({
  fromStopId: z.string().min(1),
  toStopId: z.string().min(1),
  mode: z.enum(TRAVEL_MODES),
  notes: z.string().max(500).optional(),
});

export const expenseSchema = z.object({
  title: z.string().trim().min(1, "is required").max(120),
  amount: z.number().int().positive("must be greater than zero").max(1e13),
  currency: currency.optional(),
  fxRate: z.number().positive().max(1e7).optional(),
  category: z.enum(CATEGORIES),
  occurredAt: instant,
  paidBy: z.string().min(1),
  splitType: z.enum(SPLIT_TYPES),
  isFixed: z.boolean().default(false),
  stopId: z.string().nullable().optional(),
  notes: z.string().max(1000).default(""),
  splits: z.array(z.object({ memberId: z.string().min(1), weight: z.number().min(0) })).min(1, "pick at least one person"),
  version: z.number().int().optional(),
});

export const paymentSchema = z.object({
  fromId: z.string().min(1),
  toId: z.string().min(1),
  amount: z.number().int().positive(),
  paidAt: instant.optional(),
  note: z.string().max(200).default(""),
});
