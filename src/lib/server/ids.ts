import { createHash, randomBytes, randomInt } from "node:crypto";

/** Random bytes behind a row id: 9 bytes = 12 base64url characters, about 72 bits. */
const ID_BYTES = 9;
/** Random bytes behind a member token: 24 bytes = 192 bits, unguessable. */
const TOKEN_BYTES = 24;
const JOIN_CODE_LENGTH = 6;
/** Join code alphabet without look-alikes (no 0/O, 1/I). */
const JOIN_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Shape of every id we generate: a one or two letter prefix, underscore, base64url body. */
export const ID_PATTERN = /^[a-z]{1,2}_[A-Za-z0-9_-]{6,32}$/;
/** Join codes are case-insensitive; we accept a little slack in length for older codes. */
export const JOIN_CODE_PATTERN = /^[A-Za-z0-9]{4,12}$/;

/** New random row id such as `t_Ab3dE...` (prefix identifies the table). */
export const newId = (prefix = ""): string => prefix + randomBytes(ID_BYTES).toString("base64url");

/** New secret member token. Only its hash is stored; the raw value goes to the client once. */
export const newToken = (): string => randomBytes(TOKEN_BYTES).toString("base64url");

/** SHA-256 hex digest of a member token, the only form we keep at rest and look up by. */
export const hashToken = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");

/** New human-friendly invite code, e.g. `K7PQ2M`. */
export const newJoinCode = (): string =>
  Array.from({ length: JOIN_CODE_LENGTH }, () => JOIN_CODE_CHARS[randomInt(JOIN_CODE_CHARS.length)]).join("");

/** Stored avatar colours (legacy field; the UI now derives avatar tone from member order). */
const COLORS = ["#4f46e5", "#e11d48", "#0d9488", "#d97706", "#7c3aed", "#0284c7", "#65a30d", "#db2777", "#ea580c", "#475569"];

/** Colour for the i-th member of a trip. */
export const colorFor = (i: number): string => COLORS[i % COLORS.length];
