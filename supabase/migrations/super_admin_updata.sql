-- تحديث بيانات المدير العام (ميسرة معطاس) والدعم الفني (أنس شوقي)
UPDATE public.profiles
SET
  role = 'super_admin',
  full_name = 'ميسرة معطاس',
  phone = '781549922',
  is_active = TRUE
WHERE id = (
  SELECT id FROM auth.users WHERE email = '781549922@ahl-alkhayr.app'
);

UPDATE public.profiles
SET
  role = 'tech_support',
  full_name = 'أنس شوقي',
  phone = '737494999',
  is_active = TRUE
WHERE id = (
  SELECT id FROM auth.users WHERE email = '737494999@ahl-alkhayr.app'
);
