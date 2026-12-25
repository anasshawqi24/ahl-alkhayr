-- ============================================================
-- التحديث 002:
-- 1. منح صلاحيات الجداول الأساسية (GRANT) لدور authenticated (المضبوط بـ RLS)
-- 2. إضافة صورة الملف الشخصي (avatar_url) وتحديث سياسات profiles
-- 3. مزامنة أي مستخدمين موجودين في auth.users وليس لهم سجل في profiles
-- 4. حجز المبادرة الثانية (نور الفجر)
-- 5. دالة آمنة لإنهاء إنشاء المستخدمين من لوحة المدير العام
-- 6. السماح للمكلَّف بالتحقق بعرض بيانات الأسرة المكلف بها
-- 7. إعداد bucket المرفقات بأمان
-- ============================================================

-- 0. منح صلاحيات الوصول الأساسية على schema public وجداولها لدور authenticated
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

-- 1. إضافة عمود الصورة الشخصية في profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- دالة مساعدة لجلب حالة تفعيل المستخدم الحالي دون تداخل RLS
CREATE OR REPLACE FUNCTION public.get_my_is_active()
RETURNS BOOLEAN AS $$
  SELECT is_active FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- السماح للمستخدمين المسجلين بقراءة ملفات الأعضاء (للمستلمين والمدير العام)
DROP POLICY IF EXISTS "profiles: قراءة محدودة للمستلمين والمدير العام" ON public.profiles;
CREATE POLICY "profiles: قراءة محدودة للمستلمين والمدير العام"
  ON public.profiles FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- السماح للمستخدم بتعديل بياناته الشخصية (الاسم والصورة) دون تغيير الدور أو التفعيل
DROP POLICY IF EXISTS "profiles: المستخدم يعدّل ملفه الشخصي" ON public.profiles;
CREATE POLICY "profiles: المستخدم يعدّل ملفه الشخصي"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = public.get_my_role()
    AND is_active = public.get_my_is_active()
  );

-- السماح بإنشاء profile عند الحاجة لنفس المستخدم كمشرف افتراضيًا
DROP POLICY IF EXISTS "profiles: المستخدم ينشئ ملفه" ON public.profiles;
CREATE POLICY "profiles: المستخدم ينشئ ملفه"
  ON public.profiles FOR INSERT
  WITH CHECK (id = auth.uid() AND role = 'supervisor');

-- 2. مزامنة أي مستخدم موجود في auth.users وليس له سجل في profiles
INSERT INTO public.profiles (id, full_name, phone, role, is_active)
SELECT
  u.id,
  COALESCE(NULLIF(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1), 'مستخدم'),
  NULLIF(split_part(u.email, '@', 1), ''),
  COALESCE(NULLIF(u.raw_user_meta_data->>'role', ''), 'supervisor'),
  TRUE
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
ON CONFLICT DO NOTHING;

-- 3. حجز المبادرة الثانية: نور الفجر
INSERT INTO public.initiatives (name, name_ar, description, type, is_active, settings)
VALUES (
  'noor_alfajr',
  'نور الفجر',
  'المبادرة الثانية — محجوزة وقيد التجهيز',
  'permanent',
  TRUE,
  '{"coming_soon": true}'
)
ON CONFLICT (name) DO NOTHING;

-- 4. تحديث سياسة قراءة الأسر ليرى المكلَّف بالتحقق الأسرة المكلف بها
DROP POLICY IF EXISTS "families: SELECT - المدير العام يرى الكل، الباقون المعتمدة فقط" ON public.families;
CREATE POLICY "families: SELECT - المدير العام يرى الكل، الباقون المعتمدة فقط"
  ON public.families FOR SELECT
  USING (
    get_my_role() = 'super_admin'
    OR submitted_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.family_cases fc
      WHERE fc.family_id = families.id AND fc.assigned_to = auth.uid()
    )
    OR (status = 'approved' AND EXISTS (
      SELECT 1 FROM public.family_initiative_access fia
      JOIN public.initiative_members im ON im.initiative_id = fia.initiative_id
      WHERE fia.family_id = families.id AND im.user_id = auth.uid() AND im.is_active = TRUE
    ))
  );

-- 5. دالة لإنهاء إنشاء المستخدم وتأكيده وتعيين دوره (للمدير العام فقط)
CREATE OR REPLACE FUNCTION public.admin_finalize_user(
  p_user_id UUID,
  p_full_name TEXT,
  p_phone TEXT,
  p_role TEXT
)
RETURNS void AS $$
BEGIN
  IF public.get_my_role() <> 'super_admin' THEN
    RAISE EXCEPTION 'غير مصرح: هذه العملية للمدير العام فقط';
  END IF;

  IF p_role NOT IN (
    'super_admin','finance_manager','operations',
    'initiative_director','initiative_deputy',
    'general_supervisor','supervisor'
  ) THEN
    RAISE EXCEPTION 'دور غير صالح';
  END IF;

  -- تأكيد البريد مباشرة في auth.users ليدخل المستخدم فورًا
  UPDATE auth.users
  SET email_confirmed_at = COALESCE(email_confirmed_at, NOW())
  WHERE id = p_user_id;

  -- إنشاء أو تحديث السجل في profiles
  INSERT INTO public.profiles (id, full_name, phone, role, is_active)
  VALUES (p_user_id, p_full_name, p_phone, p_role, TRUE)
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    role = EXCLUDED.role,
    is_active = TRUE,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- منح صلاحية تنفيذ الدوال للمستخدمين المسجلين
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_finance() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_is_active() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_finalize_user(UUID, TEXT, TEXT, TEXT) TO authenticated;

-- 6. التأكد من إنشاء bucket للمرفقات وسياسات التخزين دون التسبب بفشل السكربت إذا اختلفت الصلاحيات
DO $$
BEGIN
  INSERT INTO storage.buckets (id, name, public)
  VALUES ('attachments', 'attachments', TRUE)
  ON CONFLICT (id) DO UPDATE SET public = TRUE;

  DROP POLICY IF EXISTS "attachments: قراءة عامة" ON storage.objects;
  CREATE POLICY "attachments: قراءة عامة"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'attachments');

  DROP POLICY IF EXISTS "attachments: رفع للمستخدمين المسجلين" ON storage.objects;
  CREATE POLICY "attachments: رفع للمستخدمين المسجلين"
    ON storage.objects FOR INSERT
    WITH CHECK (bucket_id = 'attachments' AND auth.uid() IS NOT NULL);

  DROP POLICY IF EXISTS "attachments: حذف وتعديل للمستخدم" ON storage.objects;
  CREATE POLICY "attachments: حذف وتعديل للمستخدم"
    ON storage.objects FOR UPDATE
    USING (bucket_id = 'attachments' AND auth.uid() IS NOT NULL);
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Storage policies skipped due to permissions; configure via Storage UI if needed.';
END $$;
