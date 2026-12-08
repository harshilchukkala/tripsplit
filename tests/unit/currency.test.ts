import { describe, expect, it } from "vitest";
import { convertMinor, formatMoney, fromMinor, minorDigits, toMinor } from "@/lib/money/currency";

describe("minorDigits", () => {
  it("knows the minor-unit precision of common currencies", () => {
    expect(minorDigits("INR")).toBe(2);
    expect(minorDigits("USD")).toBe(2);
    expect(minorDigits("JPY")).toBe(0);
    expect(minorDigits("KWD")).toBe(3);
  });

  it("is case-insensitive and defaults to 2 for codes Intl rejects", () => {
    expect(minorDigits("jpy")).toBe(0);
    expect(minorDigits("kwd")).toBe(3);
    expect(minorDigits("ZZ")).toBe(2);
  });
});

describe("toMinor", () => {
  it("rounds half up on the first dropped digit", () => {
    expect(toMinor("12.345", "INR")).toBe(1235);
    expect(toMinor("12.344", "INR")).toBe(1234);
    expect(toMinor("12.3449", "INR")).toBe(1234);
    expect(toMinor("0.995", "INR")).toBe(100);
  });

  it("respects the currency's precision", () => {
    expect(toMinor("499.5", "JPY")).toBe(500);
    expect(toMinor("499.4", "JPY")).toBe(499);
    expect(toMinor("1.2345", "KWD")).toBe(1235);
    expect(toMinor("1.2", "KWD")).toBe(1200);
  });

  it("accepts numbers, separators, spaces, signs and bare fractions", () => {
    expect(toMinor(12.5, "INR")).toBe(1250);
    expect(toMinor("1,00,000", "INR")).toBe(10000000);
    expect(toMinor(" 1 000 ", "INR")).toBe(100000);
    expect(toMinor(".5", "INR")).toBe(50);
    expect(toMinor("7.", "INR")).toBe(700);
    expect(toMinor("-5.5", "INR")).toBe(-550);
  });

  it.each(["", " ", ".", "-", "abc", "1.2.3", "12a", "1e3", "--5", "₹100"])("rejects %j", (input) => {
    expect(() => toMinor(input, "INR")).toThrow("Invalid amount");
  });
});

describe("fromMinor", () => {
  it("converts minor units back to a major-unit number", () => {
    expect(fromMinor(123456, "INR")).toBe(1234.56);
    expect(fromMinor(500, "JPY")).toBe(500);
    expect(fromMinor(1234, "KWD")).toBe(1.234);
  });
});

describe("convertMinor", () => {
  it("returns the same amount for the same currency regardless of rate", () => {
    expect(convertMinor(12345, "INR", "inr", 99)).toBe(12345);
  });

  it("scales between currencies with different minor digits", () => {
    expect(convertMinor(1000, "USD", "INR", 83.5)).toBe(83500); // $10.00 -> Rs 835.00
    expect(convertMinor(1000, "JPY", "INR", 0.56)).toBe(56000); // 1000 yen -> Rs 560.00
    expect(convertMinor(10000, "INR", "JPY", 1.8)).toBe(180); // Rs 100.00 -> 180 yen
    expect(convertMinor(1000, "KWD", "INR", 270)).toBe(27000); // 1.000 KWD -> Rs 270.00
  });

  it("rounds to the nearest minor unit", () => {
    expect(convertMinor(1001, "USD", "INR", 83.3333)).toBe(83417);
    expect(Number.isInteger(convertMinor(333, "EUR", "INR", 90.12345))).toBe(true);
  });
});

describe("formatMoney", () => {
  it("formats INR with Indian digit grouping and drops .00 on whole amounts", () => {
    expect(formatMoney(123456, "INR")).toBe("₹1,234.56");
    expect(formatMoney(10000000, "INR")).toBe("₹1,00,000");
    expect(formatMoney(5, "INR")).toBe("₹0.05");
  });

  it("formats other currencies with their own precision", () => {
    expect(formatMoney(1234, "USD")).toBe("$12.34");
    expect(formatMoney(500, "JPY")).toBe("¥500");
    expect(formatMoney(1234, "KWD")).toMatch(/1\.234/);
  });

  it("shows an explicit sign when asked, never on zero", () => {
    expect(formatMoney(500, "INR", { sign: true })).toBe("+₹5");
    expect(formatMoney(-500, "INR", { sign: true })).toBe("-₹5");
    expect(formatMoney(0, "INR", { sign: true })).toBe("₹0");
  });

  it("supports compact notation", () => {
    expect(formatMoney(15000000, "INR", { compact: true })).toBe("₹1.5L");
  });

  it("falls back to a plain code + number for an invalid currency", () => {
    expect(formatMoney(100, "ZZ")).toBe("ZZ 1.00");
  });
});
