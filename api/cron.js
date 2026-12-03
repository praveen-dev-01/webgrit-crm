import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (
    process.env.CRON_SECRET &&
    req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const oneSignalAppId = process.env.ONESIGNAL_APP_ID || process.env.VITE_ONESIGNAL_APP_ID;
  const oneSignalRestKey = process.env.ONESIGNAL_REST_API_KEY;

  if (!supabaseUrl || !supabaseKey || !oneSignalAppId || !oneSignalRestKey) {
    console.error('Missing required environment variables for cron.');
    return res.status(500).json({ error: 'Missing environment variables.' });
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseKey);
    const today = new Date().toISOString().split('T')[0];

    const { data: leads, error } = await supabase
      .from('leads')
      .select('id, name, follow_up_date, pipeline_stage, is_deleted')
      .or('is_deleted.is.null,is_deleted.eq.false')
      .lte('follow_up_date', today)
      .not('pipeline_stage', 'in', '("Won ✅","Lost ❌")');

    if (error) {
      throw error;
    }

    if (!leads || leads.length === 0) {
      return res.status(200).json({ message: 'No active follow-ups due today or overdue.' });
    }

    const dueTodayCount = leads.filter((l) => l.follow_up_date === today).length;
    const overdueCount = leads.filter((l) => l.follow_up_date < today).length;

    const parts = [];
    if (dueTodayCount > 0) parts.push(`${dueTodayCount} due today`);
    if (overdueCount > 0) parts.push(`${overdueCount} overdue`);

    const response = await fetch('https://onesignal.com/api/v1/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Authorization: `Basic ${oneSignalRestKey}`,
      },
      body: JSON.stringify({
        app_id: oneSignalAppId,
        included_segments: ['Subscribed Users'],
        headings: { en: 'CRM Follow-ups Reminder' },
        contents: {
          en: `You have ${parts.join(' and ')} follow-up(s). Open Webgrit CRM to take action.`,
        },
        url: process.env.CRM_APP_URL ? `${process.env.CRM_APP_URL}/follow-ups` : undefined,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      console.error('OneSignal Error:', result);
      return res.status(500).json({ error: 'Failed to send push notification', details: result });
    }

    return res.status(200).json({
      message: `Successfully sent notification for ${leads.length} lead(s).`,
      dueTodayCount,
      overdueCount,
      onesignal: result,
    });
  } catch (error) {
    console.error('Cron Error:', error);
    return res.status(500).json({ error: error.message });
  }
}
