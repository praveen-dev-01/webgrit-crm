import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateLeadScore,
  formatWhatsAppUrl,
  getNextMondayIso,
  getRecommendedWhatsappTemplate,
  interpolateTemplate,
  isClosedStage,
  normalizePhone,
  resolveDatePreset,
  resolveMonthRange,
  sanitizeCsvCell,
} from "./utils.js";

test("normalizePhone strips formatting and retains last 10 digits", () => {
  assert.equal(normalizePhone("+91 98765-43210"), "9876543210");
  assert.equal(normalizePhone("09876543210"), "9876543210");
  assert.equal(normalizePhone(""), "");
});

test("formatWhatsAppUrl prepends 91 for 10-digit numbers and encodes text", () => {
  const url = formatWhatsAppUrl("9876543210", "Hi Acme!");
  assert.equal(url, "https://wa.me/919876543210?text=Hi%20Acme!");
  assert.equal(formatWhatsAppUrl(""), "#");
});

test("interpolateTemplate substitutes lead fields safely", () => {
  const result = interpolateTemplate("Hi {{name}} about {{service_needed}}", {
    name: "Riya",
    service_needed: "E-commerce Store",
  });
  assert.equal(result, "Hi Riya about E-commerce Store");
});

test("sanitizeCsvCell neutralizes spreadsheet formula injection", () => {
  assert.equal(sanitizeCsvCell("=CMD()"), `"'=CMD()"`);
  assert.equal(sanitizeCsvCell("+123"), `"'+123"`);
  assert.equal(sanitizeCsvCell('Say "Hi"'), `"Say ""Hi"""`);
});

test("isClosedStage detects Won and Lost accurately", () => {
  assert.equal(isClosedStage("Won ✅"), true);
  assert.equal(isClosedStage("Lost ❌"), true);
  assert.equal(isClosedStage("Proposal Sent"), false);
});

test("calculateLeadScore respects closed stages and caps active deals at 99", () => {
  assert.equal(calculateLeadScore({ pipeline_stage: "Lost ❌", deal_value: 200000 }), 0);
  assert.equal(calculateLeadScore({ pipeline_stage: "Won ✅", deal_value: 5000 }), 100);
  assert.equal(
    calculateLeadScore({
      pipeline_stage: "Proposal Sent",
      deal_value: 150000,
      priority: "high",
      email: "a@b.com",
    }),
    99
  );
});

test("getRecommendedWhatsappTemplate picks stage-appropriate template", () => {
  assert.equal(getRecommendedWhatsappTemplate({ pipeline_stage: "New Lead" }).id, "intro");
  assert.equal(getRecommendedWhatsappTemplate({ pipeline_stage: "Discovery Done" }).id, "discovery");
  assert.equal(getRecommendedWhatsappTemplate({ pipeline_stage: "Proposal Sent" }).id, "proposal");
});

test("getNextMondayIso always returns a Monday date in YYYY-MM-DD", () => {
  // 2026-12-02 is a Wednesday -> next Monday is 2026-12-07
  assert.equal(getNextMondayIso(new Date("2026-12-02T10:00:00Z")), "2026-12-07");
});

test("resolveDatePreset computes month and last_month boundaries", () => {
  const ref = new Date(2026, 11, 3); // Dec 3, 2026
  assert.deepEqual(resolveDatePreset("month", ref), {
    startDate: "2026-12-01",
    endDate: "2026-12-31",
  });
  assert.deepEqual(resolveDatePreset("last_month", ref), {
    startDate: "2026-11-01",
    endDate: "2026-11-30",
  });
});

test("resolveMonthRange returns first and last day of given YYYY-MM", () => {
  assert.deepEqual(resolveMonthRange("2026-07"), {
    startDate: "2026-07-01",
    endDate: "2026-07-31",
  });
});
