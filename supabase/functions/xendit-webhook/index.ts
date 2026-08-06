import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const callbackToken = req.headers.get('x-callback-token');
  if (!callbackToken || callbackToken !== Deno.env.get('XENDIT_WEBHOOK_TOKEN')) {
    return new Response('Invalid webhook token', { status: 401 });
  }

  const event = await req.json();
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  if (event.status !== 'PAID') {
    await supabase.from('audit_logs').insert({
      action: 'xendit_webhook_ignored',
      table_name: 'payments',
      metadata: { external_id: event.external_id, status: event.status },
    });
    return new Response(JSON.stringify({ received: true, paid: false }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { data: order } = await supabase
    .from('orders')
    .select('id, total')
    .eq('order_number', event.external_id)
    .single();

  if (!order || Number(order.total) !== Number(event.amount)) {
    await supabase.from('audit_logs').insert({
      action: 'xendit_webhook_amount_mismatch',
      table_name: 'orders',
      metadata: { external_id: event.external_id, amount: event.amount },
    });
    return new Response('Order mismatch', { status: 409 });
  }

  await supabase
    .from('payments')
    .update({
      status: 'paid',
      paid_at: new Date().toISOString(),
      provider: 'xendit',
      provider_reference: event.id,
    })
    .eq('order_id', order.id)
    .eq('method', 'gcash_online')
    .eq('status', 'awaiting_gateway');

  await supabase
    .from('orders')
    .update({ status: 'Confirmed' })
    .eq('id', order.id)
    .eq('status', 'Awaiting Payment');

  await supabase.from('order_status_history').insert({
    order_id: order.id,
    from_status: 'Awaiting Payment',
    to_status: 'Confirmed',
    reason: 'Verified Xendit webhook',
  });

  await supabase.from('audit_logs').insert({
    action: 'xendit_webhook_paid',
    table_name: 'orders',
    row_id: order.id,
    metadata: { external_id: event.external_id, xendit_id: event.id },
  });

  return new Response(JSON.stringify({ received: true, paid: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
