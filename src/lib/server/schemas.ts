import { z } from "zod";
import { CATEGORIES, SPLIT_TYPES, TRAVEL_MODES } from "../types";
import { ID_PATTERN } from "./ids";

/** Request body schemas for every API write. Limits are generous for real use and tight for abuse. */

const MAX_NAME = 80;
const MAX_DESCRIPTION = 500;
const MAX_STOP_NOTES = 2000;
const MAX_EXPENSE_TITLE = 120;
const MAX_EXPENSE_NOTES = 1000;
const MAX_PAYMENT_NOTE = 200;
/** Most people one expense can be split between. */
export const MAX_SPLITS = 100;
/** 90 days, the longest stay a stop can record. */
const MAX_STAY_MINUTES = 60 * 24 * 90;
/** Upper bound on an amount in minor units (100 billion major units). */
const MAX_AMOUNT_MINOR = 1e13;
const MAX_FX_RATE = 1e7;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date (YYYY-MM-DD)");
const instant = z
  .string()
  .max(40)
  .refine((s) => !Number.isNaN(Date.parse(s)), "must be a valid date/time");
const name = z.string().trim().min(1, "is required").max(MAX_NAME);
const currency = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "must be a 3-letter currency code");
const timezone = z
  .string()
  .max(64)
  .refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "is not a valid time zone");
/** A row id we generated (see ids.ts). */
const id = z.string().regex(ID_PATTERN, "is not a valid id");
const budget = z.number().int().positive().max(MAX_AMOUNT_MINOR).nullable().optional();

export const createTripSchema = z
  .object({
    name,
    description: z.string().max(MAX_DESCRIPTION).default(""),
    origin: name,
    destination: name,
    startDate: date,
    endDate: date,
    currency: currency.default("INR"),
    timezone: timezone.default("Asia/Kolkata"),
    budget,
    creatorName: name,
    mode: z.enum(TRAVEL_MODES).default("car"),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "End date must be on or after the start date", path: ["endDate"] });

export const updateTripSchema = z.object({
  name: name.optional(),
  description: z.string().max(MAX_DESCRIPTION).optional(),
  startDate: date.optional(),
  endDate: date.optional(),
  currency: currency.optional(),
  timezone: timezone.optional(),
  budget,
  status: z.enum(["active", "closed"]).optional(),
});

export const joinSchema = z.union([z.object({ name }), z.object({ claimMemberId: id })]);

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
  stayMinutes: z.number().int().min(0).max(MAX_STAY_MINUTES).nullable().optional(),
  notes: z.string().max(MAX_STOP_NOTES).optional(),
};
export const createStopSchema = z.object({ ...stopFields, name, afterStopId: id.nullable().optional() });
export const updateStopSchema = z.object({ ...stopFields, version: z.number().int().optional(), moveAfter: id.nullable().optional() });

export const legSchema = z.object({
  fromStopId: id,
  toStopId: id,
  mode: z.enum(TRAVEL_MODES),
  notes: z.string().max(MAX_DESCRIPTION).optional(),
});

export const expenseSchema = z.object({
  title: z.string().trim().min(1, "is required").max(MAX_EXPENSE_TITLE),
  amount: z.number().int().positive("must be greater than zero").max(MAX_AMOUNT_MINOR),
  currency: currency.optional(),
  fxRate: z.number().positive().max(MAX_FX_RATE).optional(),
  category: z.enum(CATEGORIES),
  occurredAt: instant,
  paidBy: id,
  splitType: z.enum(SPLIT_TYPES),
  isFixed: z.boolean().default(false),
  /** Unknown or empty stop ids are treated as "no stop" by the service. */
  stopId: z.string().max(64).nullable().optional(),
  notes: z.string().max(MAX_EXPENSE_NOTES).default(""),
  splits: z
    .array(z.object({ memberId: id, weight: z.number().min(0).max(MAX_AMOUNT_MINOR) }))
    .min(1, "pick at least one person")
    .max(MAX_SPLITS, `can include at most ${MAX_SPLITS} people`),
  version: z.number().int().optional(),
});

export const paymentSchema = z.object({
  fromId: id,
  toId: id,
  amount: z.number().int().positive().max(MAX_AMOUNT_MINOR),
  paidAt: instant.optional(),
  note: z.string().max(MAX_PAYMENT_NOTE).default(""),
});

export const suggestSchema = z.object({ stopId: id, refresh: z.boolean().optional() });

/** Validated input types. */
export type CreateTripInput = z.infer<typeof createTripSchema>;
export type UpdateTripInput = z.infer<typeof updateTripSchema>;
export type JoinInput = z.infer<typeof joinSchema>;
export type AddMemberInput = z.infer<typeof addMemberSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type CreateStopInput = z.infer<typeof createStopSchema>;
export type UpdateStopInput = z.infer<typeof updateStopSchema>;
export type LegInput = z.infer<typeof legSchema>;
export type ExpenseInput = z.infer<typeof expenseSchema>;
export type PaymentInput = z.infer<typeof paymentSchema>;
