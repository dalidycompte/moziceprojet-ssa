-- Normalise les références Chariow : l'API checkout attend prd_..., pas l'URL mychariow.link.
UPDATE public.subscription_plans
SET chariow_product_id = substring(chariow_product_id from '(prd_[A-Za-z0-9_-]+)')
WHERE chariow_product_id ~ 'https?://[^ ]*/prd_[A-Za-z0-9_-]+';
