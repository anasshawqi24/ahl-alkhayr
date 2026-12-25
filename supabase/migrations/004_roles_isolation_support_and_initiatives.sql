-- ============================================================
-- التحديث 004:
-- 1. إضافة دور الدعم الفني (tech_support) وحقل تغيير كلمة المرور عند أول دخول (must_change_password)
-- 2. عزل صلاحيات كل مبادرة بالكامل عبر initiative_members (لا خلط بين المبادرات ولا اعتماد على الدور العام)
-- 3. دوال آمنة للدعم الفني وإدارة المبادرات (تحديث البيانات، إعادة تعيين كلمة المرور، إضافة مشرفين بالهاتف)
-- 4. إضافة مساحة المبادرات الأربع (كسوة الكرامة، تاج الوقار، دعوة اثر، إفطار الصائم)
-- 5. تهيئة حساب المدير العام (ميسرة معطاس - 781549922) وحساب الدعم الفني (أنس شوقي - 737494999)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. تحديث جدول profiles: إضافة tech_support و must_change_password
DO $$
DECLARE
  v_con_name TEXT;
BEGIN
  FOR v_con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%role%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', v_con_name);
  END LOOP;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN (
    'super_admin', 'tech_support', 'finance_manager', 'operations',
    'initiative_director', 'initiative_deputy',
    'general_supervisor', 'supervisor'
  ));

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

-- تحديث دالة إنشاء الملف الشخصي التلقائي
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_role TEXT;
BEGIN
  v_role := COALESCE(NULLIF(NEW.raw_user_meta_data->>'role', ''), 'supervisor');
  IF v_role NOT IN (
    'super_admin', 'tech_support', 'finance_manager', 'operations',
    'initiative_director', 'initiative_deputy',
    'general_supervisor', 'supervisor'
  ) THEN
    v_role := 'supervisor';
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, role, must_change_password)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), 'مستخدم جديد'),
    NULLIF(NEW.raw_user_meta_data->>'phone', ''),
    v_role,
    COALESCE((NEW.raw_user_meta_data->>'must_change_password')::BOOLEAN, TRUE)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. دوال الصلاحيات المعزولة لكل مبادرة
CREATE OR REPLACE FUNCTION public.get_initiative_role(p_initiative_id UUID)
RETURNS TEXT AS $$
DECLARE
  sys_role TEXT;
  init_role TEXT;
BEGIN
  IF auth.uid() IS NULL OR p_initiative_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT role INTO sys_role
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = TRUE;

  IF sys_role = 'super_admin' THEN
    RETURN 'super_admin';
  END IF;

  SELECT im.role INTO init_role
  FROM public.initiative_members im
  WHERE im.initiative_id = p_initiative_id
    AND im.user_id = auth.uid()
    AND im.is_active = TRUE
  LIMIT 1;

  RETURN init_role;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_initiative_role_by_name(p_initiative_name TEXT)
RETURNS TEXT AS $$
  SELECT public.get_initiative_role(
    (SELECT id FROM public.initiatives WHERE name = p_initiative_name LIMIT 1)
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- تحديث get_noor_role لإزالة التداخل تمامًا: فقط المدير العام أو أعضاء نور الفجر في initiative_members
CREATE OR REPLACE FUNCTION public.get_noor_role()
RETURNS TEXT AS $$
  SELECT public.get_initiative_role_by_name('noor_alfajr');
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.get_thamarat_role()
RETURNS TEXT AS $$
  SELECT public.get_initiative_role_by_name('thamarat_khayr');
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- 3. تحديث سياسات RLS لـ profiles
DROP POLICY IF EXISTS "profiles: المستخدم يرى ملفه ومديرو النظام يرون الكل" ON public.profiles;
DROP POLICY IF EXISTS "profiles: قراءة محدودة للمستلمين والمدير العام" ON public.profiles;
CREATE POLICY "profiles: قراءة للمستخدمين المسجلين"
  ON public.profiles FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "profiles: المدير العام يعدّل الكل" ON public.profiles;
DROP POLICY IF EXISTS "profiles: المدير العام والدعم الفني يعدّلان" ON public.profiles;
CREATE POLICY "profiles: المدير العام والدعم الفني يعدّلان"
  ON public.profiles FOR UPDATE
  USING (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() = 'tech_support' AND role <> 'super_admin')
  )
  WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() = 'tech_support' AND role <> 'super_admin')
  );

DROP POLICY IF EXISTS "profiles: المستخدم يعدّل ملفه الشخصي" ON public.profiles;
CREATE POLICY "profiles: المستخدم يعدّل ملفه الشخصي"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = public.get_my_role()
    AND is_active = public.get_my_is_active()
  );

-- 4. تحديث سياسات RLS لـ initiative_members (عزل تام لكل مبادرة)
DROP POLICY IF EXISTS "initiative_members: الكل يقرأ" ON public.initiative_members;
DROP POLICY IF EXISTS "initiative_members: المدير العام ومدير المبادرة يعدلان" ON public.initiative_members;
DROP POLICY IF EXISTS "initiative_members: مدير نور الفجر يعدّل المشرفين" ON public.initiative_members;
DROP POLICY IF EXISTS "initiative_members: قراءة معزولة" ON public.initiative_members;
DROP POLICY IF EXISTS "initiative_members: تعديل المدير العام" ON public.initiative_members;
DROP POLICY IF EXISTS "initiative_members: مدير المبادرة يعدّل المشرفين" ON public.initiative_members;

CREATE POLICY "initiative_members: قراءة معزولة"
  ON public.initiative_members FOR SELECT
  USING (
    public.get_my_role() IN ('super_admin', 'tech_support')
    OR user_id = auth.uid()
    OR public.get_initiative_role(initiative_id) IS NOT NULL
  );

CREATE POLICY "initiative_members: تعديل المدير العام"
  ON public.initiative_members FOR ALL
  USING (public.get_my_role() = 'super_admin')
  WITH CHECK (public.get_my_role() = 'super_admin');

CREATE POLICY "initiative_members: مدير المبادرة يعدّل المشرفين"
  ON public.initiative_members FOR ALL
  USING (
    public.get_initiative_role(initiative_id) = 'director'
    AND role IN ('supervisor', 'general_supervisor')
  )
  WITH CHECK (
    public.get_initiative_role(initiative_id) = 'director'
    AND role IN ('supervisor', 'general_supervisor')
  );

-- 5. تحديث سياسات RLS لـ contributors (عزل تام لمبادرة ثمرة خير)
DROP POLICY IF EXISTS "contributors: SELECT" ON public.contributors;
CREATE POLICY "contributors: SELECT"
  ON public.contributors FOR SELECT
  USING (
    public.get_my_role() IN ('super_admin', 'finance_manager')
    OR public.get_initiative_role(initiative_id) IN ('director', 'deputy', 'general_supervisor')
    OR (public.get_initiative_role(initiative_id) = 'supervisor' AND supervisor_id = auth.uid())
  );

DROP POLICY IF EXISTS "contributors: INSERT - مشرف أو إدارة" ON public.contributors;
CREATE POLICY "contributors: INSERT - مشرف أو إدارة"
  ON public.contributors FOR INSERT
  WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR public.get_initiative_role(initiative_id) IN ('director', 'deputy')
    OR (public.get_initiative_role(initiative_id) IN ('supervisor', 'general_supervisor') AND supervisor_id = auth.uid())
  );

DROP POLICY IF EXISTS "contributors: UPDATE" ON public.contributors;
CREATE POLICY "contributors: UPDATE"
  ON public.contributors FOR UPDATE
  USING (
    public.get_my_role() = 'super_admin'
    OR public.get_initiative_role(initiative_id) IN ('director', 'deputy')
    OR (public.get_initiative_role(initiative_id) IN ('supervisor', 'general_supervisor') AND supervisor_id = auth.uid())
  );

DROP POLICY IF EXISTS "contributors: DELETE - إدارة فقط" ON public.contributors;
CREATE POLICY "contributors: DELETE - إدارة فقط"
  ON public.contributors FOR DELETE
  USING (
    public.get_my_role() = 'super_admin'
    OR public.get_initiative_role(initiative_id) = 'director'
  );

-- 6. تحديث سياسات RLS لـ donations (عزل تام)
DROP POLICY IF EXISTS "donations: SELECT" ON public.donations;
CREATE POLICY "donations: SELECT"
  ON public.donations FOR SELECT
  USING (
    public.get_my_role() IN ('super_admin', 'finance_manager')
    OR public.get_initiative_role(initiative_id) IN ('director', 'deputy', 'general_supervisor')
    OR (public.get_initiative_role(initiative_id) = 'supervisor' AND supervisor_id = auth.uid())
  );

DROP POLICY IF EXISTS "donations: INSERT - مشرف أو إدارة" ON public.donations;
CREATE POLICY "donations: INSERT - مشرف أو إدارة"
  ON public.donations FOR INSERT
  WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR public.get_initiative_role(initiative_id) IN ('director', 'deputy', 'general_supervisor', 'supervisor')
  );

DROP POLICY IF EXISTS "donations: UPDATE - صاحب التبرع أو إدارة" ON public.donations;
CREATE POLICY "donations: UPDATE - صاحب التبرع أو إدارة"
  ON public.donations FOR UPDATE
  USING (
    public.get_my_role() IN ('super_admin', 'finance_manager')
    OR public.get_initiative_role(initiative_id) IN ('director', 'deputy')
    OR (public.get_initiative_role(initiative_id) IN ('general_supervisor', 'supervisor') AND supervisor_id = auth.uid())
  );

DROP POLICY IF EXISTS "donations: DELETE - إدارة فقط" ON public.donations;
CREATE POLICY "donations: DELETE - إدارة فقط"
  ON public.donations FOR DELETE
  USING (
    public.get_my_role() IN ('super_admin', 'finance_manager')
    OR public.get_initiative_role(initiative_id) = 'director'
  );

-- 7. دوال RPC لإدارة الحسابات، إعادة تعيين كلمات المرور، وإضافة مشرفي المبادرات

-- 7.1 إنهاء إنشاء المستخدم وتأكيده (المدير العام أو الدعم الفني)
CREATE OR REPLACE FUNCTION public.admin_finalize_user(
  p_user_id UUID,
  p_full_name TEXT,
  p_phone TEXT,
  p_role TEXT
)
RETURNS void AS $$
DECLARE
  v_caller_role TEXT;
BEGIN
  v_caller_role := public.get_my_role();
  IF v_caller_role NOT IN ('super_admin', 'tech_support') THEN
    RAISE EXCEPTION 'غير مصرح: هذه العملية للمدير العام أو الدعم الفني فقط';
  END IF;

  IF p_role NOT IN (
    'super_admin', 'tech_support', 'finance_manager', 'operations',
    'initiative_director', 'initiative_deputy',
    'general_supervisor', 'supervisor'
  ) THEN
    RAISE EXCEPTION 'دور غير صالح';
  END IF;

  IF v_caller_role = 'tech_support' AND p_role = 'super_admin' THEN
    RAISE EXCEPTION 'غير مصرح للدعم الفني بإنشاء حساب مدير عام';
  END IF;

  UPDATE auth.users
  SET email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
      updated_at = NOW()
  WHERE id = p_user_id;

  INSERT INTO public.profiles (id, full_name, phone, role, is_active, must_change_password)
  VALUES (p_user_id, p_full_name, p_phone, p_role, TRUE, TRUE)
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    role = EXCLUDED.role,
    is_active = TRUE,
    must_change_password = TRUE,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, extensions;

-- 7.2 تحديث بيانات مستخدم (المدير العام أو الدعم الفني) مع مزامنة البريد الإلكتروني للدخول برقم الجوال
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

  IF v_caller_role = 'tech_support' AND (v_target_role = 'super_admin' OR p_role = 'super_admin') THEN
    RAISE EXCEPTION 'غير مصرح للدعم الفني بتعديل صلاحيات المدير العام';
  END IF;

  IF p_role NOT IN (
    'super_admin', 'tech_support', 'finance_manager', 'operations',
    'initiative_director', 'initiative_deputy',
    'general_supervisor', 'supervisor'
  ) THEN
    RAISE EXCEPTION 'دور غير صالح';
  END IF;

  v_clean_phone := NULLIF(regexp_replace(COALESCE(p_phone, ''), '\s+', '', 'g'), '');
  IF v_clean_phone IS NOT NULL AND length(v_clean_phone) < 9 THEN
    RAISE EXCEPTION 'رقم الجوال يجب أن يكون 9 أرقام فأكثر';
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
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, extensions;

-- 7.3 إعادة تعيين كلمة المرور لمستخدم (افتراضيًا رقم جواله مع إلزامه بالتغيير عند الدخول)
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

  IF v_caller_role = 'tech_support' AND v_target_role = 'super_admin' THEN
    RAISE EXCEPTION 'غير مصرح للدعم الفني بإعادة تعيين كلمة مرور المدير العام';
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

-- 7.4 البحث برقم الجوال وإسناد مستخدم موجود لمبادرة (دون كشف قائمة مستخدمي المبادرات الأخرى)
CREATE OR REPLACE FUNCTION public.assign_existing_user_to_initiative(
  p_initiative_id UUID,
  p_phone TEXT,
  p_init_role TEXT
)
RETURNS JSONB AS $$
DECLARE
  v_caller_role TEXT;
  v_caller_init_role TEXT;
  v_clean_phone TEXT;
  v_user_id UUID;
  v_full_name TEXT;
BEGIN
  v_caller_role := public.get_my_role();
  v_caller_init_role := public.get_initiative_role(p_initiative_id);

  IF v_caller_role <> 'super_admin' AND v_caller_init_role <> 'director' THEN
    RAISE EXCEPTION 'غير مصرح: إضافة المشرفين متاحة لمدير المبادرة أو المدير العام فقط';
  END IF;

  IF p_init_role NOT IN ('director', 'deputy', 'general_supervisor', 'supervisor') THEN
    RAISE EXCEPTION 'منصب غير صالح';
  END IF;

  IF v_caller_role <> 'super_admin' AND p_init_role NOT IN ('supervisor', 'general_supervisor') THEN
    RAISE EXCEPTION 'مدير المبادرة يمكنه إضافة مشرف عادي أو مشرف عام فقط';
  END IF;

  v_clean_phone := regexp_replace(COALESCE(p_phone, ''), '\s+', '', 'g');
  IF length(v_clean_phone) < 9 THEN
    RAISE EXCEPTION 'رقم الجوال يجب أن يكون 9 أرقام فأكثر';
  END IF;

  SELECT p.id, p.full_name INTO v_user_id, v_full_name
  FROM public.profiles p
  WHERE p.phone = v_clean_phone
  LIMIT 1;

  IF v_user_id IS NULL THEN
    -- تحقق من auth.users في حال لم يزامن profile بعد
    SELECT u.id, COALESCE(u.raw_user_meta_data->>'full_name', v_clean_phone)
    INTO v_user_id, v_full_name
    FROM auth.users u
    WHERE u.email = (v_clean_phone || '@ahl-alkhayr.app')
    LIMIT 1;

    IF v_user_id IS NOT NULL THEN
      INSERT INTO public.profiles (id, full_name, phone, role, is_active, must_change_password)
      VALUES (v_user_id, v_full_name, v_clean_phone, 'supervisor', TRUE, TRUE)
      ON CONFLICT (id) DO NOTHING;
    END IF;
  END IF;

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('found', FALSE);
  END IF;

  INSERT INTO public.initiative_members (initiative_id, user_id, role, is_active)
  VALUES (p_initiative_id, v_user_id, p_init_role, TRUE)
  ON CONFLICT (initiative_id, user_id) DO UPDATE SET
    role = EXCLUDED.role,
    is_active = TRUE;

  RETURN jsonb_build_object(
    'found', TRUE,
    'user_id', v_user_id,
    'full_name', v_full_name
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth;

-- 7.5 إنهاء إنشاء مستخدم جديد وإضافته لمبادرة محددة (من قِبل مدير المبادرة أو المدير العام)
CREATE OR REPLACE FUNCTION public.finalize_initiative_member(
  p_user_id UUID,
  p_initiative_id UUID,
  p_full_name TEXT,
  p_phone TEXT,
  p_init_role TEXT
)
RETURNS void AS $$
DECLARE
  v_caller_role TEXT;
  v_caller_init_role TEXT;
  v_clean_phone TEXT;
  v_profile_role TEXT;
BEGIN
  v_caller_role := public.get_my_role();
  v_caller_init_role := public.get_initiative_role(p_initiative_id);

  IF v_caller_role <> 'super_admin' AND v_caller_init_role <> 'director' THEN
    RAISE EXCEPTION 'غير مصرح: هذه العملية لمدير المبادرة أو المدير العام فقط';
  END IF;

  IF p_init_role NOT IN ('director', 'deputy', 'general_supervisor', 'supervisor') THEN
    RAISE EXCEPTION 'منصب غير صالح';
  END IF;

  IF v_caller_role <> 'super_admin' AND p_init_role NOT IN ('supervisor', 'general_supervisor') THEN
    RAISE EXCEPTION 'مدير المبادرة يمكنه إضافة مشرف عادي أو مشرف عام فقط';
  END IF;

  v_clean_phone := regexp_replace(COALESCE(p_phone, ''), '\s+', '', 'g');

  v_profile_role := CASE p_init_role
    WHEN 'director' THEN 'initiative_director'
    WHEN 'deputy' THEN 'initiative_deputy'
    WHEN 'general_supervisor' THEN 'general_supervisor'
    ELSE 'supervisor'
  END;

  UPDATE auth.users
  SET email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
      updated_at = NOW()
  WHERE id = p_user_id;

  INSERT INTO public.profiles (id, full_name, phone, role, is_active, must_change_password)
  VALUES (p_user_id, trim(p_full_name), v_clean_phone, v_profile_role, TRUE, TRUE)
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone = EXCLUDED.phone,
    is_active = TRUE,
    updated_at = NOW();

  INSERT INTO public.initiative_members (initiative_id, user_id, role, is_active)
  VALUES (p_initiative_id, p_user_id, p_init_role, TRUE)
  ON CONFLICT (initiative_id, user_id) DO UPDATE SET
    role = EXCLUDED.role,
    is_active = TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth;

-- 7.6 تحديث الملف الشخصي للمستخدم نفسه مع مزامنة البريد الإلكتروني عند تغيير الجوال
CREATE OR REPLACE FUNCTION public.update_my_profile_info(
  p_full_name TEXT,
  p_phone TEXT
)
RETURNS void AS $$
DECLARE
  v_clean_phone TEXT;
  v_email TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'غير مسجل الدخول';
  END IF;

  v_clean_phone := NULLIF(regexp_replace(COALESCE(p_phone, ''), '\s+', '', 'g'), '');
  IF v_clean_phone IS NOT NULL AND length(v_clean_phone) < 9 THEN
    RAISE EXCEPTION 'رقم الجوال يجب أن يكون 9 أرقام فأكثر';
  END IF;

  UPDATE public.profiles
  SET full_name = trim(p_full_name),
      phone = v_clean_phone,
      updated_at = NOW()
  WHERE id = auth.uid();

  IF v_clean_phone IS NOT NULL THEN
    v_email := v_clean_phone || '@ahl-alkhayr.app';
    UPDATE auth.users
    SET email = v_email,
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) ||
          jsonb_build_object('full_name', trim(p_full_name), 'phone', v_clean_phone),
        updated_at = NOW()
    WHERE id = auth.uid();
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth;

-- 7.7 إنهاء متطلب تغيير كلمة المرور عند أول دخول
CREATE OR REPLACE FUNCTION public.complete_password_change()
RETURNS void AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'غير مسجل الدخول';
  END IF;

  UPDATE public.profiles
  SET must_change_password = FALSE,
      updated_at = NOW()
  WHERE id = auth.uid();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.get_initiative_role(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_initiative_role_by_name(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_noor_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_thamarat_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_finalize_user(UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user(UUID, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reset_user_password(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_existing_user_to_initiative(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_initiative_member(UUID, UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_my_profile_info(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_password_change() TO authenticated;

-- 8. إضافة مساحة المبادرات الأربع الجديدة
INSERT INTO public.initiatives (name, name_ar, description, type, is_active, settings)
VALUES
  ('kiswat_alkarama', 'كسوة الكرامة', 'مبادرة موسمية — مساحة محجوزة وقيد البناء', 'seasonal', TRUE, '{"coming_soon": true}'::jsonb),
  ('taj_alwaqar', 'تاج الوقار', 'مبادرة دائمة — مساحة محجوزة وقيد البناء', 'permanent', TRUE, '{"coming_soon": true}'::jsonb),
  ('dawat_athar', 'دعوة اثر', 'مبادرة دائمة — مساحة محجوزة وقيد البناء', 'permanent', TRUE, '{"coming_soon": true}'::jsonb),
  ('iftar_alsaim', 'إفطار الصائم', 'مبادرة موسمية — مساحة محجوزة وقيد البناء', 'seasonal', TRUE, '{"coming_soon": true}'::jsonb)
ON CONFLICT (name) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  type = EXCLUDED.type,
  is_active = TRUE;

-- 9. تهيئة الحسابين الأساسيين (المدير العام ميسرة معطاس + الدعم الفني أنس شوقي)
-- كلمة المرور الافتراضية لكل منهما هي رقم جواله مع إلزامهما بتغييرها عند أول تسجيل دخول
DO $$
DECLARE
  v_user_id UUID;
  v_acc RECORD;
BEGIN
  FOR v_acc IN
    SELECT * FROM (VALUES
      ('ميسرة معطاس', '781549922', 'super_admin'),
      ('أنس شوقي',    '737494999', 'tech_support')
    ) AS t(full_name, phone, role)
  LOOP
    SELECT id INTO v_user_id
    FROM auth.users
    WHERE email = (v_acc.phone || '@ahl-alkhayr.app')
    LIMIT 1;

    IF v_user_id IS NULL THEN
      v_user_id := gen_random_uuid();

      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, confirmation_token, email_change,
        email_change_token_new, recovery_token
      ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        v_user_id,
        'authenticated',
        'authenticated',
        v_acc.phone || '@ahl-alkhayr.app',
        extensions.crypt(v_acc.phone, extensions.gen_salt('bf')),
        NOW(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object(
          'full_name', v_acc.full_name,
          'phone', v_acc.phone,
          'role', v_acc.role,
          'must_change_password', TRUE
        ),
        NOW(),
        NOW(),
        '', '', '', ''
      );

      INSERT INTO auth.identities (
        id, user_id, identity_data, provider, provider_id,
        last_sign_in_at, created_at, updated_at
      ) VALUES (
        gen_random_uuid(),
        v_user_id,
        jsonb_build_object(
          'sub', v_user_id::text,
          'email', v_acc.phone || '@ahl-alkhayr.app',
          'email_verified', TRUE,
          'phone_verified', FALSE
        ),
        'email',
        v_user_id::text,
        NOW(),
        NOW(),
        NOW()
      );
    ELSE
      UPDATE auth.users
      SET encrypted_password = extensions.crypt(v_acc.phone, extensions.gen_salt('bf')),
          email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
          raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) ||
            jsonb_build_object(
              'full_name', v_acc.full_name,
              'phone', v_acc.phone,
              'role', v_acc.role,
              'must_change_password', TRUE
            ),
          updated_at = NOW()
      WHERE id = v_user_id;
    END IF;

    INSERT INTO public.profiles (id, full_name, phone, role, is_active, must_change_password)
    VALUES (v_user_id, v_acc.full_name, v_acc.phone, v_acc.role, TRUE, TRUE)
    ON CONFLICT (id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      phone = EXCLUDED.phone,
      role = EXCLUDED.role,
      is_active = TRUE,
      must_change_password = TRUE,
      updated_at = NOW();
  END LOOP;
END $$;
