CREATE TABLE public.discount_codes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE,
 discount_percentage integer NOT NULL CHECK (discount_percentage BETWEEN 1 AND 100),
 whatsapp_number text,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 month')
);
GRANT SELECT ON public.discount_codes TO authenticated;
GRANT ALL ON public.discount_codes TO service_role;
ALTER TABLE public.discount_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read discount codes" ON public.discount_codes FOR SELECT TO authenticated USING ((select public.is_admin()));
CREATE INDEX discount_codes_created_id_idx ON public.discount_codes (created_at DESC, id DESC);
CREATE FUNCTION public.generate_discount_code(_percentage integer, _whatsapp text DEFAULT NULL)
RETURNS public.discount_codes LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE result public.discount_codes; phone text := nullif(btrim(_whatsapp), '');
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 IF _percentage IS NULL OR _percentage < 1 OR _percentage > 100 THEN RAISE EXCEPTION 'Discount must be a whole number from 1 to 100'; END IF;
 IF phone IS NOT NULL AND phone !~ '^[1-9][0-9]{7,14}$' THEN RAISE EXCEPTION 'Use an international WhatsApp number with country code'; END IF;
 LOOP
  BEGIN
   INSERT INTO public.discount_codes(code, discount_percentage, whatsapp_number)
   VALUES ('BCI-' || upper(replace(gen_random_uuid()::text, '-', '')), _percentage, phone) RETURNING * INTO result;
   RETURN result;
  EXCEPTION WHEN unique_violation THEN
  END;
 END LOOP;
END $$;
CREATE FUNCTION public.verify_discount_code(_code text)
RETURNS public.discount_codes LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE result public.discount_codes;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 SELECT * INTO result FROM public.discount_codes WHERE code = upper(btrim(_code));
 IF result.id IS NULL THEN RAISE EXCEPTION 'Code not found, already used, or deleted'; END IF;
 IF result.expires_at <= clock_timestamp() THEN RAISE EXCEPTION 'This code has expired'; END IF;
 RETURN result;
END $$;
CREATE FUNCTION public.redeem_discount_code(_code text)
RETURNS public.discount_codes LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE result public.discount_codes;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 DELETE FROM public.discount_codes WHERE code = upper(btrim(_code)) AND expires_at > clock_timestamp() RETURNING * INTO result;
 IF result.id IS NULL THEN RAISE EXCEPTION 'Code is expired, already used, deleted, or invalid'; END IF;
 RETURN result;
END $$;
CREATE FUNCTION public.delete_discount_code(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 DELETE FROM public.discount_codes WHERE id = _id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Code not found or already deleted'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.generate_discount_code(integer,text), public.verify_discount_code(text), public.redeem_discount_code(text), public.delete_discount_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_discount_code(integer,text), public.verify_discount_code(text), public.redeem_discount_code(text), public.delete_discount_code(uuid) TO authenticated, service_role;