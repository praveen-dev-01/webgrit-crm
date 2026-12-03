import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")
const NOTIFICATION_EMAIL = Deno.env.get("NOTIFICATION_EMAIL") || ""
const WEBHOOK_SECRET = Deno.env.get("SUPABASE_WEBHOOK_SECRET") || ""

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

serve(async (req) => {
  try {
    if (WEBHOOK_SECRET) {
      const auth = req.headers.get("authorization")
      if (auth !== `Bearer ${WEBHOOK_SECRET}`) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          headers: { "Content-Type": "application/json" },
          status: 401,
        })
      }
    }

    const payload = await req.json()

    // Mode 1: Direct outbound email request from authenticated CRM client
    if (payload.mode === "direct_email") {
      if (!RESEND_API_KEY) {
        return new Response(JSON.stringify({ error: "RESEND_API_KEY not configured" }), {
          headers: { "Content-Type": "application/json" },
          status: 500,
        })
      }
      const { to, subject, body } = payload
      if (!to || !subject || !body) {
        return new Response(JSON.stringify({ error: "Missing to, subject, or body" }), {
          headers: { "Content-Type": "application/json" },
          status: 400,
        })
      }

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: Deno.env.get("RESEND_FROM_EMAIL") || "Webgrit CRM <onboarding@resend.dev>",
          to: [to],
          subject,
          html: `<div style="font-family: sans-serif; line-height: 1.6;">${escapeHtml(body).replaceAll("\n", "<br/>")}</div>`,
        }),
      })

      const data = await res.json()
      return new Response(JSON.stringify(data), {
        headers: { "Content-Type": "application/json" },
        status: res.ok ? 200 : 502,
      })
    }

    // Mode 2: Supabase Database Webhook on leads UPDATE
    const record = payload.record
    const oldRecord = payload.old_record

    if (!record) {
      return new Response(JSON.stringify({ message: "Missing record payload." }), {
        headers: { "Content-Type": "application/json" },
        status: 400,
      })
    }

    if (oldRecord && record.pipeline_stage === oldRecord.pipeline_stage) {
      return new Response(JSON.stringify({ message: "No stage change, ignoring." }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      })
    }

    if (!RESEND_API_KEY || !NOTIFICATION_EMAIL) {
      return new Response(JSON.stringify({ message: "Email notification skipped (missing RESEND_API_KEY or NOTIFICATION_EMAIL)." }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      })
    }

    const safeName = escapeHtml(record.name)
    const safeStage = escapeHtml(record.pipeline_stage)
    const safeValue = escapeHtml(record.deal_value || 0)

    const htmlContent = `
      <h2>Lead Stage Updated!</h2>
      <p><strong>Lead:</strong> ${safeName}</p>
      <p><strong>New Stage:</strong> ${safeStage}</p>
      <p><strong>Value:</strong> ₹${safeValue}</p>
      <br />
      <p>Login to your CRM to take action.</p>
    `

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: Deno.env.get("RESEND_FROM_EMAIL") || "CRM Notifications <onboarding@resend.dev>",
        to: [NOTIFICATION_EMAIL],
        subject: `Lead Update: ${record.name} is now in ${record.pipeline_stage}`,
        html: htmlContent,
      }),
    })

    const data = await res.json()

    return new Response(JSON.stringify(data), {
      headers: { "Content-Type": "application/json" },
      status: res.ok ? 200 : 502,
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      headers: { "Content-Type": "application/json" },
      status: 400,
    })
  }
})
