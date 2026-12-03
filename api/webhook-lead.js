import { createClient } from '@supabase/supabase-js';

const VALID_STAGES = new Set([
  'New Lead',
  'Contacted',
  'Discovery Done',
  'Proposal Sent',
  'Won ✅',
  'Lost ❌',
]);

function normalizeStage(stage) {
  if (!stage || stage === 'New') return 'New Lead';
  return VALID_STAGES.has(stage) ? stage : 'New Lead';
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const authHeader = req.headers.authorization;
  const expectedToken = process.env.WEBHOOK_SECRET;

  if (!expectedToken || authHeader !== `Bearer ${expectedToken}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const leadData = req.body;
  if (!leadData || !String(leadData.name || '').trim()) {
    return res.status(400).json({ error: 'Bad Request: Missing lead name' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error('Missing Supabase environment variables for webhook.');
    return res.status(500).json({ error: 'Server configuration error.' });
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey);
    const phoneRaw = String(leadData.phone_number || '').trim();
    const phoneNorm = normalizePhone(phoneRaw);

    // Check for duplicate active lead by normalized phone or email
    if (phoneNorm || leadData.email) {
      const { data: existingLeads } = await supabase
        .from('leads')
        .select('id, name, phone_number, email, notes, is_deleted')
        .or('is_deleted.is.null,is_deleted.eq.false')
        .limit(500);

      const match = (existingLeads || []).find((item) => {
        const itemPhone = normalizePhone(item.phone_number);
        const phoneMatch = phoneNorm && itemPhone && itemPhone === phoneNorm;
        const emailMatch =
          leadData.email &&
          item.email &&
          item.email.toLowerCase() === String(leadData.email).trim().toLowerCase();
        return phoneMatch || emailMatch;
      });

      if (match && !leadData.allow_duplicate) {
        const noteAppend = leadData.notes
          ? `${match.notes ? `${match.notes}\n\n` : ''}[Webhook ${new Date().toISOString().split('T')[0]}] ${leadData.notes}`
          : match.notes;

        const { data: updated } = await supabase
          .from('leads')
          .update({ notes: noteAppend })
          .eq('id', match.id)
          .select();

        return res.status(200).json({
          success: true,
          deduplicated: true,
          message: 'Existing active lead matched and updated',
          lead: updated?.[0] || match,
        });
      }
    }

    const baseLead = {
      name: String(leadData.name).trim(),
      phone_number: phoneRaw,
      service_needed: leadData.service_needed || 'Other',
      deal_value: Number(leadData.deal_value) || 0,
      pipeline_stage: normalizeStage(leadData.pipeline_stage),
      follow_up_date: leadData.follow_up_date || new Date().toISOString().split('T')[0],
      notes: leadData.notes || 'Imported via Webhook',
    };

    const extendedLead = {
      ...baseLead,
      email: leadData.email ? String(leadData.email).trim() : null,
      company_name: leadData.company_name ? String(leadData.company_name).trim() : null,
      website_url: leadData.website_url ? String(leadData.website_url).trim() : null,
      lead_source: leadData.lead_source || 'Website Form',
      priority: ['low', 'medium', 'high'].includes(leadData.priority) ? leadData.priority : 'medium',
      phone_normalized: phoneNorm || null,
    };

    let { data, error } = await supabase.from('leads').insert([extendedLead]).select();

    // Fallback to core columns if extended migration columns are not created yet
    if (error && (error.code === 'PGRST204' || error.message?.includes('column'))) {
      const retry = await supabase.from('leads').insert([baseLead]).select();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      throw error;
    }

    // Best-effort activity log entry if lead_activities table exists
    if (data?.[0]?.id) {
      await supabase.from('lead_activities').insert([
        {
          lead_id: data[0].id,
          type: 'system',
          summary: `Lead captured via Webhook (${extendedLead.lead_source})`,
        },
      ]);
    }

    return res.status(200).json({
      success: true,
      message: 'Lead added successfully',
      lead: data[0],
    });
  } catch (error) {
    console.error('Webhook Error:', error);
    return res.status(500).json({ error: error.message });
  }
}
