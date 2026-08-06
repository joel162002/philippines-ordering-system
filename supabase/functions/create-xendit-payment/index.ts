import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { order_id } = await req.json();
    if (!order_id) {
      throw new Error('order_id is required');
    }

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: order, error } = await supabase
      .from('orders')
      .select('id, order_number, total, customer_name, mobile')
      .eq('id', order_id)
      .single();

    if (error || !order) {
      throw new Error('Order not found');
    }

    const xenditSecretKey = Deno.env.get('XENDIT_SECRET_KEY');
    if (!xenditSecretKey) {
      throw new Error('XENDIT_SECRET_KEY is not configured');
    }

    const response = await fetch('https://api.xendit.co/v2/invoices', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${xenditSecretKey}:`)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        external_id: order.order_number,
        amount: Number(order.total),
        currency: 'PHP',
        payer_email: `guest-${order.order_number.toLowerCase()}@example.invalid`,
        description: `Payment for ${order.order_number}`,
        payment_methods: ['GCASH'],
        success_redirect_url: `${Deno.env.get('PUBLIC_SITE_URL')}/?payment=success&order=${order.order_number}`,
        failure_redirect_url: `${Deno.env.get('PUBLIC_SITE_URL')}/?payment=failed&order=${order.order_number}`,
      }),
    });

    if (!response.ok) {
      const message = await response.text();
      throw new Error(`Xendit invoice failed: ${message}`);
    }

    const invoice = await response.json();
    await supabase
      .from('payments')
      .update({
        provider: 'xendit',
        provider_reference: invoice.id,
        checkout_url: invoice.invoice_url,
        status: 'awaiting_gateway',
      })
      .eq('order_id', order.id)
      .eq('method', 'gcash_online');

    return new Response(JSON.stringify({ checkout_url: invoice.invoice_url, provider_reference: invoice.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unexpected error' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
