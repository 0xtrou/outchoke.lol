-- Webhook security: charge provenance + receipt wallet enrichment
-- Extends power_ledger_row with on-chain fields

CREATE OR REPLACE FUNCTION public.verify_charge_exists(
  p_charge_id text
) RETURNS text
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT page_url FROM charge_urls WHERE charge_id = p_charge_id LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.enrich_pack_receipt(
  p_rid bigint,
  p_sender_pk text DEFAULT '',
  p_tx_sig text DEFAULT '',
  p_from_token text DEFAULT '',
  p_from_amount text DEFAULT '',
  p_to_token text DEFAULT '',
  p_to_amount text DEFAULT ''
) RETURNS void
LANGUAGE sql VOLATILE SET search_path = public AS $$
  UPDATE receipts
  SET payload = payload || jsonb_build_object(
    'senderPK', p_sender_pk,
    'txSig', p_tx_sig,
    'fromToken', p_from_token,
    'fromAmount', p_from_amount,
    'toToken', p_to_token,
    'toAmount', p_to_amount
  )
  WHERE seq = p_rid
    AND kind = 'pack'
    AND payload->>'senderPK' IS NULL;
$$;

REVOKE EXECUTE ON FUNCTION public.verify_charge_exists FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enrich_pack_receipt FROM anon, authenticated;
