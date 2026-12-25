-- ============================================================
-- التحديث 005:
-- 1. تمكين المدير العام من حذف أي مبادرة بأمان (مع حذف التبرعات والبيانات المرتبطة بها)
-- 2. تمكين المدير العام من حذف أي عضو/مستخدم من النظام بأمان دون أخطاء مفاتيح أجنبية
-- 3. تمكين الدعم الفني من تحديث بيانات المدير العام (الاسم، الجوال، وإعادة تعيين كلمة المرور) مع حماية منصبه وحالته
-- ============================================================

-- 1. تحديث قيد المفتاح الأجنبي في donations.initiative_id ليدعم الحذف المتتالي
DO $$
DECLARE
  v_fk_name TEXT;
BEGIN
  SELECT tc.constraint_name INTO v_fk_name
  FROM information_schema.table_constraints tc
  JOIN information_schema.key_column_usage kcu
    ON tc.constraint_name = kcu.constraint_name
   AND tc.table_schema = kcu.table_schema
  WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_schema = 'public'
    AND tc.table_name = 'donations'
    AND kcu.column_name = 'initiative_id'
  LIMIT 1;

  IF v_fk_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.donations DROP CONSTRAINT %I', v_fk_name);
  END IF;

  ALTER TABLE public.donations
    ADD CONSTRAINT donations_initiative_id_fkey
    FOREIGN KEY (initiative_id) REFERENCES public.initiatives(id) ON DELETE CASCADE;
END $$;

-- 2. دوال مساعدة آمنة لقراءة دور وحالة مستخدم محدد دون تداخل RLS
CREATE OR REPLACE FUNCTION public.get_profile_role(p_user_id UUID)
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = p_user_id;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_profile_is_active(p_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT is_active FROM public.profiles WHERE id = p_user_id;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- 3. تحديث سياسة RLS لـ profiles: السماح للدعم الفني بتعديل بيانات المدير العام الأساسية مع حماية الدور وحالة التفعيل
DROP POLICY IF EXISTS "profiles: المدير العام والدعم الفني يعدّلان" ON public.profiles;
CREATE POLICY "profiles: المدير العام والدعم الفني يعدّلان"
  ON public.profiles FOR UPDATE
  USING (
    public.get_my_role() = 'super_admin'
    OR public.get_my_role() = 'tech_support'
  )
  WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (
      public.get_my_role() = 'tech_support'
      AND (
        (public.get_profile_role(id) <> 'super_admin' AND role <> 'super_admin')
        OR (
          public.get_profile_role(id) = 'super_admin'
          AND role = 'super_admin'
          AND is_active = public.get_profile_is_active(id)
        )
      )
    )
  );

-- 4. تحديث دالة admin_update_user للسماح للدعم الفني بتحديث بيانات المدير العام (الاسم والجوال)
CREATE OR REPLACE FUNCTION public.admin_update_user(
  p_user_id UUID,
  p_full_name TEXT,
  p_phone TEXT,
  p_role TEXT,
  p_is_active BOOLEAN
)
RETURNS void AS $$
DECLARE
  v_caller_role TEXT;
  v_target_role TEXT;
  v_clean_phone TEXT;
  v_email TEXT;
BEGIN
  v_caller_role := public.get_my_role();
  IF v_caller_role NOT IN ('super_admin', 'tech_support') THEN
    RAISE EXCEPTION 'غير مصرح: هذه العملية للمدير العام أو الدعم الفني فقط';
  END IF;

  SELECT role INTO v_target_role FROM public.profiles WHERE id = p_user_id;
  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'المستخدم غير موجود';
  END IF;

  IF p_role NOT IN (
    'super_admin', 'tech_support', 'finance_manager', 'operations',
    'initiative_director', 'initiative_deputy',
    'general_supervisor', 'supervisor'
  ) THEN
    RAISE EXCEPTION 'دور غير صالح';
  END IF;

  IF v_caller_role = 'tech_support' THEN
    IF v_target_role <> 'super_admin' AND p_role = 'super_admin' THEN
      RAISE EXCEPTION 'غير مصرح للدعم الفني بترقية مستخدم إلى مدير عام';
    END IF;
    IF v_target_role = 'super_admin' AND p_role <> 'super_admin' THEN
      RAISE EXCEPTION 'غير مصرح للدعم الفني بتغيير منصب المدير العام';
    END IF;
    IF v_target_role = 'super_admin' AND p_is_active = FALSE THEN
      RAISE EXCEPTION 'غير مصرح للدعم الفني بتعطيل حساب المدير العام';
    END IF;
  END IF;

  v_clean_phone := NULLIF(regexp_replace(COALESCE(p_phone, ''), '\s+', '', 'g'), '');
  IF v_clean_phone IS NOT NULL AND length(v_clean_phone) < 9 THEN
    RAISE EXCEPTION 'رقم الجوال يجب أن يكون 9 أرقام فأكثر';
  END IF;

  IF v_clean_phone IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles WHERE phone = v_clean_phone AND id <> p_user_id
  ) THEN
    RAISE EXCEPTION 'رقم الجوال مسجل لحساب آخر بالفعل';
  END IF;

  UPDATE public.profiles
  SET full_name = trim(p_full_name),
      phone = v_clean_phone,
      role = p_role,
      is_active = p_is_active,
      updated_at = NOW()
  WHERE id = p_user_id;

  IF v_clean_phone IS NOT NULL THEN
    v_email := v_clean_phone || '@ahl-alkhayr.app';
    UPDATE auth.users
    SET email = v_email,
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) ||
          jsonb_build_object('full_name', trim(p_full_name), 'phone', v_clean_phone, 'role', p_role),
        updated_at = NOW()
    WHERE id = p_user_id;

    UPDATE auth.identities
    SET identity_data = COALESCE(identity_data, '{}'::jsonb) || jsonb_build_object('email', v_email),
        updated_at = NOW()
    WHERE user_id = p_user_id AND provider = 'email';
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, extensions;

-- 5. تحديث دالة admin_reset_user_password للسماح للدعم الفني بإعادة تعيين كلمة مرور أي مستخدم عند الطلب
CREATE OR REPLACE FUNCTION public.admin_reset_user_password(
  p_user_id UUID,
  p_new_password TEXT DEFAULT NULL
)
RETURNS void AS $$
DECLARE
  v_caller_role TEXT;
  v_target_role TEXT;
  v_phone TEXT;
  v_pass TEXT;
BEGIN
  v_caller_role := public.get_my_role();
  IF v_caller_role NOT IN ('super_admin', 'tech_support') THEN
    RAISE EXCEPTION 'غير مصرح: هذه العملية للمدير العام أو الدعم الفني فقط';
  END IF;

  SELECT role, phone INTO v_target_role, v_phone
  FROM public.profiles
  WHERE id = p_user_id;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'المستخدم غير موجود';
  END IF;

  v_pass := COALESCE(NULLIF(trim(p_new_password), ''), v_phone);
  IF v_pass IS NULL OR length(v_pass) < 6 THEN
    RAISE EXCEPTION 'كلمة المرور (أو رقم الجوال) يجب أن تكون 6 أحرف/أرقام على الأقل';
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(v_pass, extensions.gen_salt('bf')),
      email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
      updated_at = NOW()
  WHERE id = p_user_id;

  UPDATE public.profiles
  SET must_change_password = TRUE,
      updated_at = NOW()
  WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, extensions;

-- 6. دالة حذف مبادرة بالكامل (للمدير العام فقط)
CREATE OR REPLACE FUNCTION public.admin_delete_initiative(p_initiative_id UUID)
RETURNS void AS $$
DECLARE
  v_caller_role TEXT;
BEGIN
  v_caller_role := public.get_my_role();
  IF v_caller_role <> 'super_admin' THEN
    RAISE EXCEPTION 'غير مصرح: حذف المبادرات متاح للمدير العام فقط';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.initiatives WHERE id = p_initiative_id) THEN
    RAISE EXCEPTION 'المبادرة غير موجودة';
  END IF;

  DELETE FROM public.donations WHERE initiative_id = p_initiative_id;
  DELETE FROM public.initiatives WHERE id = p_initiative_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 7. دالة حذف عضو / مستخدم من النظام بالكامل (للمدير العام فقط)
CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user_id UUID)
RETURNS void AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
BEGIN
  v_caller_id := auth.uid();
  v_caller_role := public.get_my_role();

  IF v_caller_role <> 'super_admin' THEN
    RAISE EXCEPTION 'غير مصرح: حذف الأعضاء متاح للمدير العام فقط';
  END IF;

  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'لا يمكنك حذف حسابك الشخصي';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id)
     AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'العضو غير موجود';
  END IF;

  -- فك الارتباطات الاختيارية ونقل السجلات التاريخية الإلزامية إلى حساب المدير العام للحفاظ على سلامة البيانات
  UPDATE public.initiative_members SET supervisor_group_id = NULL WHERE supervisor_group_id = p_user_id;
  UPDATE public.donations SET recipient_id = NULL WHERE recipient_id = p_user_id;
  UPDATE public.family_cases SET assigned_to = NULL WHERE assigned_to = p_user_id;
  UPDATE public.family_cases SET assigned_by = NULL WHERE assigned_by = p_user_id;
  UPDATE public.fajr_members SET created_by = NULL WHERE created_by = p_user_id;
  UPDATE public.fajr_wake_logs SET recorded_by = NULL WHERE recorded_by = p_user_id;
  UPDATE public.fajr_supervisor_wake_logs SET recorded_by = NULL WHERE recorded_by = p_user_id;
  UPDATE public.fajr_supervisor_assignments SET assigned_by = NULL WHERE assigned_by = p_user_id;

  UPDATE public.contributors SET supervisor_id = v_caller_id WHERE supervisor_id = p_user_id;
  UPDATE public.donations SET supervisor_id = v_caller_id WHERE supervisor_id = p_user_id;
  UPDATE public.families SET submitted_by = v_caller_id WHERE submitted_by = p_user_id;
  UPDATE public.family_initiative_access SET granted_by = v_caller_id WHERE granted_by = p_user_id;
  UPDATE public.fajr_members SET supervisor_id = v_caller_id WHERE supervisor_id = p_user_id;
  UPDATE public.fajr_wake_logs SET supervisor_id = v_caller_id WHERE supervisor_id = p_user_id;

  BEGIN
    UPDATE storage.objects SET owner = NULL WHERE owner = p_user_id;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  DELETE FROM public.profiles WHERE id = p_user_id;
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth;

GRANT EXECUTE ON FUNCTION public.get_profile_role(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_profile_is_active(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_initiative(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(UUID) TO authenticated;
