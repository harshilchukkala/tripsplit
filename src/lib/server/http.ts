import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "./db";
import { MoneyError } from "../money/split";

export type Ctx<P extends Record<string, string>> = { params: Promise<P> };

export const tokenOf = (req: NextRequest) => req.headers.get("x-member-token");

export function handle<P extends Record<string, string>>(fn: (req: NextRequest, params: P) => Promise<unknown>) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      const params = await ctx.params;
      const out = await fn(req, params);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message, data: e.data }, { status: e.status });
      if (e instanceof MoneyError) return NextResponse.json({ error: e.message }, { status: 400 });
      if (e instanceof ZodError) {
        const first = e.issues[0];
        return NextResponse.json({ error: `${first.path.join(".") || "input"}: ${first.message}` }, { status: 400 });
      }
      console.error(e);
      return NextResponse.json({ error: "Something went wrong on the server. Please try again." }, { status: 500 });
    }
  };
}

export async function body<T>(req: NextRequest, schema: { parse: (v: unknown) => T }): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
  return schema.parse(raw);
}
