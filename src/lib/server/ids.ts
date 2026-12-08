import { randomBytes, randomInt } from "node:crypto";

export const newId = (prefix = "") => prefix + randomBytes(9).toString("base64url");
export const newToken = () => randomBytes(24).toString("base64url");

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newJoinCode = () => Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");

const COLORS = ["#4f46e5", "#e11d48", "#0d9488", "#d97706", "#7c3aed", "#0284c7", "#65a30d", "#db2777", "#ea580c", "#475569"];
export const colorFor = (i: number) => COLORS[i % COLORS.length];
