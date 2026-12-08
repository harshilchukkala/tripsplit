import { computeShares } from "../money/split";
import { addDays, todayIn, zonedTime } from "../time";
import type { Category, SplitType, TravelMode } from "../types";
import { tx } from "./db";
import { colorFor, newId, newJoinCode, newToken } from "./ids";

const TZ = "Asia/Kolkata";

/** Creates a fresh copy of the sample "Rajasthan Trip" from the problem statement. Day 6 (the last day) is today, ready to be closed. */
export async function createDemoTrip() {
  const start = addDays(todayIn(TZ), -5);
  const at = (day: number, time: string) => zonedTime(addDays(start, day - 1), time, TZ);
  return tx(async (c) => {
    const tripId = newId("t_");
    await c.query(
      `INSERT INTO trips (id, name, description, start_date, end_date, currency, timezone, join_code, budget, is_demo, created_at)
       VALUES ($1,$2,$3,$4,$5,'INR',$6,$7,$8,TRUE,$9)`,
      [tripId, "Rajasthan Trip", "Forts, lakes and desert with the college gang.", start, addDays(start, 5), TZ, newJoinCode(), 5000000, at(1, "06:00")],
    );
    const people = [
      { key: "aman", name: "Aman", role: "admin", joined: at(1, "00:00") },
      { key: "riya", name: "Riya", role: "member", joined: at(1, "00:00") },
      { key: "karan", name: "Karan", role: "member", joined: at(1, "00:00") },
      { key: "neha", name: "Neha", role: "member", joined: at(4, "09:00") },
    ];
    const ids: Record<string, string> = {};
    const tokens: { memberId: string; name: string; token: string; role: string }[] = [];
    for (const [i, p] of people.entries()) {
      const id = newId("m_");
      const token = newToken();
      ids[p.key] = id;
      tokens.push({ memberId: id, name: p.name, token, role: p.role });
      await c.query(
        "INSERT INTO members (id, trip_id, name, role, token, claimed, joined_at, color, created_at) VALUES ($1,$2,$3,$4,$5,TRUE,$6,$7,$8)",
        [id, tripId, p.name, p.role, token, p.joined, colorFor(i), new Date(Date.parse(p.joined) + i * 1000).toISOString()],
      );
    }
    const stops: [string, string, number, number, string | null, string | null, string][] = [
      ["delhi", "Delhi", 28.6139, 77.209, null, at(1, "06:00"), "Meet at New Delhi station, platform 1"],
      ["jaipur", "Jaipur", 26.9124, 75.7873, at(1, "10:30"), at(3, "09:00"), "Hotel near Hawa Mahal"],
      ["ajmer", "Ajmer", 26.4499, 74.6399, at(3, "11:30"), at(3, "16:00"), "Added on Day 3 for the Dargah visit"],
      ["pushkar", "Pushkar", 26.4897, 74.5511, at(3, "16:45"), at(4, "21:00"), "Neha joins here"],
      ["udaipur", "Udaipur", 24.5854, 73.7125, at(5, "06:00"), at(6, "18:00"), "Lake-view hotel"],
    ];
    const sid: Record<string, string> = {};
    for (const [i, s] of stops.entries()) {
      sid[s[0]] = newId("s_");
      const stay = s[4] && s[5] ? Math.round((Date.parse(s[5]) - Date.parse(s[4])) / 60000) : null;
      await c.query(
        "INSERT INTO stops (id, trip_id, name, position, lat, lng, arrive_at, depart_at, stay_minutes, notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [sid[s[0]], tripId, s[1], (i + 1) * 1024, s[2], s[3], s[4], s[5], stay, s[6]],
      );
    }
    const legs: [string, string, TravelMode][] = [
      ["delhi", "jaipur", "train"], ["jaipur", "ajmer", "car"], ["ajmer", "pushkar", "car"], ["pushkar", "udaipur", "bus"], ["jaipur", "pushkar", "car"],
    ];
    for (const [a, b, m] of legs)
      await c.query("INSERT INTO legs (trip_id, from_stop_id, to_stop_id, mode) VALUES ($1,$2,$3,$4)", [tripId, sid[a], sid[b], m]);

    const all3 = ["aman", "riya", "karan"];
    const all4 = [...all3, "neha"];
    const expenses: { t: string; amt: number; cat: Category; when: string; by: string; who: string[]; type?: SplitType; w?: number[]; fixed?: boolean; stop: string }[] = [
      { t: "Train tickets Delhi to Jaipur", amt: 225000, cat: "transport", when: at(1, "05:45"), by: "aman", who: all3, fixed: true, stop: "delhi" },
      { t: "Jaipur hotel booking (2 nights)", amt: 900000, cat: "stay", when: at(1, "12:00"), by: "aman", who: all3, fixed: true, stop: "jaipur" },
      { t: "Amber Fort tickets and guide", amt: 180000, cat: "activities", when: at(2, "10:00"), by: "karan", who: all3, stop: "jaipur" },
      { t: "Dinner at Chokhi Dhani", amt: 240000, cat: "food", when: at(2, "20:30"), by: "riya", who: all3, stop: "jaipur" },
      { t: "Cab Jaipur to Ajmer to Pushkar", amt: 350000, cat: "transport", when: at(3, "09:00"), by: "karan", who: all3, stop: "ajmer" },
      { t: "Lunch near the Dargah", amt: 100000, cat: "food", when: at(3, "13:00"), by: "riya", who: all3, stop: "ajmer" },
      { t: "Scooter rental", amt: 120000, cat: "transport", when: at(4, "11:00"), by: "karan", who: all4, stop: "pushkar" },
      { t: "Camel safari at sunset", amt: 200000, cat: "activities", when: at(4, "17:00"), by: "neha", who: all4, stop: "pushkar" },
      { t: "Sleeper bus to Udaipur", amt: 260000, cat: "transport", when: at(4, "20:45"), by: "aman", who: all4, fixed: true, stop: "pushkar" },
      { t: "Udaipur lake-view hotel", amt: 720000, cat: "stay", when: at(5, "07:00"), by: "neha", who: all4, fixed: true, stop: "udaipur" },
      { t: "Lake Pichola boat ride", amt: 160000, cat: "activities", when: at(5, "17:30"), by: "riya", who: all4, stop: "udaipur" },
      { t: "Bandhani dupattas at Hathi Pol", amt: 150000, cat: "shopping", when: at(5, "19:30"), by: "riya", who: ["riya", "neha"], type: "exact", w: [100000, 50000], stop: "udaipur" },
    ];
    for (const e of expenses) {
      const id = newId("e_");
      const type = e.type ?? "equal";
      const shares = computeShares(type, e.amt, e.amt, e.who.map((k, i) => ({ memberId: ids[k], weight: e.w?.[i] ?? 1 })));
      await c.query(
        `INSERT INTO expenses (id, trip_id, title, amount, currency, fx_rate, base_amount, category, occurred_at, paid_by, split_type, is_fixed, stop_id, created_by, created_at)
         VALUES ($1,$2,$3,$4,'INR',1,$4,$5,$6,$7,$8,$9,$10,$7,$6)`,
        [id, tripId, e.t, e.amt, e.cat, e.when, ids[e.by], type, !!e.fixed, sid[e.stop]],
      );
      for (const s of shares) await c.query("INSERT INTO expense_splits (expense_id, member_id, weight, share) VALUES ($1,$2,$3,$4)", [id, s.memberId, s.weight, s.share]);
    }
    const feed: [string, string, string][] = [
      ["aman", at(1, "05:00"), 'created the trip "Rajasthan Trip"'],
      ["aman", at(1, "05:05"), "set Delhi to Jaipur as train"],
      ["riya", at(1, "05:20"), "joined from the invite link"],
      ["karan", at(1, "05:25"), "joined from the invite link"],
      ["aman", at(3, "08:30"), "added stop Ajmer between Jaipur and Pushkar"],
      ["neha", at(4, "09:00"), "joined the trip"],
      ["riya", at(5, "19:35"), 'added "Bandhani dupattas at Hathi Pol" paid by Riya'],
    ];
    for (const [k, when, msg] of feed) await c.query("INSERT INTO activity (trip_id, member_id, message, created_at) VALUES ($1,$2,$3,$4)", [tripId, ids[k], msg, when]);
    return { tripId, members: tokens };
  });
}
