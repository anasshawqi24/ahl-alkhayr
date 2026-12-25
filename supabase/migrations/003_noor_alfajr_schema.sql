-- ============================================================
-- المبادرة الثانية: نور الفجر (إيقاظ الأعضاء لصلاة الفجر)
-- ============================================================

-- 1. تحديث بيانات مبادرة نور الفجر وتفعيلها
INSERT INTO public.initiatives (name, name_ar, description, type, is_active, settings)
VALUES (
  'noor_alfajr',
  'نور الفجر',
  'مبادرة إيقاظ الأعضاء لصلاة الفجر والمتابعة اليومية',
  'permanent',
  TRUE,
  '{"coming_soon": false}'
)
ON CONFLICT (name) DO UPDATE SET
  description = 'مبادرة إيقاظ الأعضاء لصلاة الفجر والمتابعة اليومية',
  is_active = TRUE,
  settings = '{"coming_soon": false}';

-- 2. دالة مساعدة لجلب دور المستخدم الحالي داخل مبادرة نور الفجر
CREATE OR REPLACE FUNCTION public.get_noor_role()
RETURNS TEXT AS $$
DECLARE
  sys_role TEXT;
  init_role TEXT;
BEGIN
  SELECT role INTO sys_role FROM public.profiles WHERE id = auth.uid();
  IF sys_role = 'super_admin' THEN
    RETURN 'super_admin';
  END IF;

  SELECT im.role INTO init_role
  FROM public.initiative_members im
  JOIN public.initiatives i ON i.id = im.initiative_id
  WHERE i.name = 'noor_alfajr'
    AND im.user_id = auth.uid()
    AND im.is_active = TRUE
  LIMIT 1;

  IF init_role IS NOT NULL THEN
    RETURN init_role;
  END IF;

  -- توافق مع الدور العام إذا لم يكن للمستخدم تعيين مخصص في مبادرة أخرى
  IF NOT EXISTS (SELECT 1 FROM public.initiative_members WHERE user_id = auth.uid() AND is_active = TRUE) THEN
    IF sys_role = 'initiative_director' THEN RETURN 'director';
    ELSIF sys_role = 'initiative_deputy' THEN RETURN 'deputy';
    ELSIF sys_role = 'general_supervisor' THEN RETURN 'general_supervisor';
    ELSIF sys_role = 'supervisor' THEN RETURN 'supervisor';
    END IF;
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- 3. جدول أعضاء مبادرة نور الفجر (المستهدفين بالإيقاظ)
CREATE TABLE IF NOT EXISTS public.fajr_members (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  initiative_id  UUID NOT NULL REFERENCES public.initiatives(id) ON DELETE CASCADE,
  supervisor_id  UUID NOT NULL REFERENCES public.profiles(id),
  full_name      TEXT NOT NULL,
  phone          TEXT,
  notes          TEXT,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_by     UUID REFERENCES public.profiles(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS fajr_members_updated_at ON public.fajr_members;
CREATE TRIGGER fajr_members_updated_at
  BEFORE UPDATE ON public.fajr_members
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE INDEX IF NOT EXISTS idx_fajr_members_supervisor ON public.fajr_members(supervisor_id);
CREATE INDEX IF NOT EXISTS idx_fajr_members_initiative ON public.fajr_members(initiative_id);

-- 4. جدول سجل الإيقاظ اليومي للأعضاء
CREATE TABLE IF NOT EXISTS public.fajr_wake_logs (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  initiative_id  UUID NOT NULL REFERENCES public.initiatives(id) ON DELETE CASCADE,
  member_id      UUID NOT NULL REFERENCES public.fajr_members(id) ON DELETE CASCADE,
  supervisor_id  UUID NOT NULL REFERENCES public.profiles(id),
  log_date       DATE NOT NULL DEFAULT CURRENT_DATE,
  status         TEXT NOT NULL CHECK (status IN ('awake', 'asleep', 'phone_off')),
  notes          TEXT,
  recorded_by    UUID REFERENCES public.profiles(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (member_id, log_date)
);

DROP TRIGGER IF EXISTS fajr_wake_logs_updated_at ON public.fajr_wake_logs;
CREATE TRIGGER fajr_wake_logs_updated_at
  BEFORE UPDATE ON public.fajr_wake_logs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE INDEX IF NOT EXISTS idx_fajr_wake_logs_date ON public.fajr_wake_logs(log_date DESC);
CREATE INDEX IF NOT EXISTS idx_fajr_wake_logs_supervisor ON public.fajr_wake_logs(supervisor_id, log_date);
CREATE INDEX IF NOT EXISTS idx_fajr_wake_logs_member ON public.fajr_wake_logs(member_id);

-- 5. جدول التقارير اليومية للمشرفين
CREATE TABLE IF NOT EXISTS public.fajr_daily_reports (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  initiative_id   UUID NOT NULL REFERENCES public.initiatives(id) ON DELETE CASCADE,
  supervisor_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  report_date     DATE NOT NULL DEFAULT CURRENT_DATE,
  total_members   INTEGER NOT NULL DEFAULT 0,
  awake_count     INTEGER NOT NULL DEFAULT 0,
  asleep_count    INTEGER NOT NULL DEFAULT 0,
  phone_off_count INTEGER NOT NULL DEFAULT 0,
  notes           TEXT,
  submitted_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (supervisor_id, report_date)
);

CREATE INDEX IF NOT EXISTS idx_fajr_daily_reports_date ON public.fajr_daily_reports(report_date DESC);

-- 6. جدول متابعة الإدارة لاستيقاظ المشرفين والنائب
CREATE TABLE IF NOT EXISTS public.fajr_supervisor_wake_logs (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  initiative_id  UUID NOT NULL REFERENCES public.initiatives(id) ON DELETE CASCADE,
  target_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  log_date       DATE NOT NULL DEFAULT CURRENT_DATE,
  status         TEXT NOT NULL CHECK (status IN ('awake', 'asleep', 'phone_off')),
  notes          TEXT,
  recorded_by    UUID REFERENCES public.profiles(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (initiative_id, target_user_id, log_date)
);

DROP TRIGGER IF EXISTS fajr_supervisor_wake_logs_updated_at ON public.fajr_supervisor_wake_logs;
CREATE TRIGGER fajr_supervisor_wake_logs_updated_at
  BEFORE UPDATE ON public.fajr_supervisor_wake_logs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE INDEX IF NOT EXISTS idx_fajr_sup_wake_date ON public.fajr_supervisor_wake_logs(log_date DESC);

-- 7. جدول تكليف المشرفين تحت المشرف العام (مع القبول أو الرفض)
CREATE TABLE IF NOT EXISTS public.fajr_supervisor_assignments (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  initiative_id         UUID NOT NULL REFERENCES public.initiatives(id) ON DELETE CASCADE,
  general_supervisor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  supervisor_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by           UUID REFERENCES public.profiles(id),
  status                TEXT NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (initiative_id, supervisor_id)
);

DROP TRIGGER IF EXISTS fajr_supervisor_assignments_updated_at ON public.fajr_supervisor_assignments;
CREATE TRIGGER fajr_supervisor_assignments_updated_at
  BEFORE UPDATE ON public.fajr_supervisor_assignments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 8. جدول تقارير المشرف العام عن المشرفين التابعين له
CREATE TABLE IF NOT EXISTS public.fajr_general_supervisor_reports (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  initiative_id         UUID NOT NULL REFERENCES public.initiatives(id) ON DELETE CASCADE,
  general_supervisor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  report_date           DATE NOT NULL DEFAULT CURRENT_DATE,
  summary               TEXT NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 9. تفعيل RLS وصلاحيات الجداول
-- ============================================================
ALTER TABLE public.fajr_members                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fajr_wake_logs                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fajr_daily_reports              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fajr_supervisor_wake_logs       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fajr_supervisor_assignments     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fajr_general_supervisor_reports ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_noor_role() TO authenticated;

-- ---- سياسات fajr_members ----
DROP POLICY IF EXISTS "fajr_members: SELECT" ON public.fajr_members;
CREATE POLICY "fajr_members: SELECT"
  ON public.fajr_members FOR SELECT
  USING (
    get_noor_role() IN ('super_admin', 'director', 'deputy')
    OR supervisor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.fajr_supervisor_assignments fsa
      WHERE fsa.general_supervisor_id = auth.uid()
        AND fsa.supervisor_id = fajr_members.supervisor_id
        AND fsa.status = 'accepted'
    )
  );

DROP POLICY IF EXISTS "fajr_members: INSERT - المدير والنائب" ON public.fajr_members;
CREATE POLICY "fajr_members: INSERT - المدير والنائب"
  ON public.fajr_members FOR INSERT
  WITH CHECK (get_noor_role() IN ('super_admin', 'director', 'deputy'));

DROP POLICY IF EXISTS "fajr_members: UPDATE - المدير والنائب" ON public.fajr_members;
CREATE POLICY "fajr_members: UPDATE - المدير والنائب"
  ON public.fajr_members FOR UPDATE
  USING (get_noor_role() IN ('super_admin', 'director', 'deputy'));

DROP POLICY IF EXISTS "fajr_members: DELETE - المدير العام ومدير المبادرة فقط" ON public.fajr_members;
CREATE POLICY "fajr_members: DELETE - المدير العام ومدير المبادرة فقط"
  ON public.fajr_members FOR DELETE
  USING (get_noor_role() IN ('super_admin', 'director'));

-- ---- سياسات fajr_wake_logs ----
DROP POLICY IF EXISTS "fajr_wake_logs: SELECT" ON public.fajr_wake_logs;
CREATE POLICY "fajr_wake_logs: SELECT"
  ON public.fajr_wake_logs FOR SELECT
  USING (
    get_noor_role() IN ('super_admin', 'director', 'deputy')
    OR supervisor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.fajr_supervisor_assignments fsa
      WHERE fsa.general_supervisor_id = auth.uid()
        AND fsa.supervisor_id = fajr_wake_logs.supervisor_id
        AND fsa.status = 'accepted'
    )
  );

DROP POLICY IF EXISTS "fajr_wake_logs: INSERT/UPDATE" ON public.fajr_wake_logs;
CREATE POLICY "fajr_wake_logs: INSERT/UPDATE"
  ON public.fajr_wake_logs FOR ALL
  USING (
    get_noor_role() IN ('super_admin', 'director')
    OR supervisor_id = auth.uid()
  )
  WITH CHECK (
    get_noor_role() IN ('super_admin', 'director')
    OR supervisor_id = auth.uid()
  );

-- ---- سياسات fajr_daily_reports ----
DROP POLICY IF EXISTS "fajr_daily_reports: SELECT" ON public.fajr_daily_reports;
CREATE POLICY "fajr_daily_reports: SELECT"
  ON public.fajr_daily_reports FOR SELECT
  USING (
    get_noor_role() IN ('super_admin', 'director', 'deputy')
    OR supervisor_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.fajr_supervisor_assignments fsa
      WHERE fsa.general_supervisor_id = auth.uid()
        AND fsa.supervisor_id = fajr_daily_reports.supervisor_id
        AND fsa.status = 'accepted'
    )
  );

DROP POLICY IF EXISTS "fajr_daily_reports: INSERT/UPDATE" ON public.fajr_daily_reports;
CREATE POLICY "fajr_daily_reports: INSERT/UPDATE"
  ON public.fajr_daily_reports FOR ALL
  USING (
    get_noor_role() IN ('super_admin', 'director')
    OR supervisor_id = auth.uid()
  )
  WITH CHECK (
    get_noor_role() IN ('super_admin', 'director')
    OR supervisor_id = auth.uid()
  );

-- ---- سياسات fajr_supervisor_wake_logs ----
DROP POLICY IF EXISTS "fajr_supervisor_wake_logs: SELECT" ON public.fajr_supervisor_wake_logs;
CREATE POLICY "fajr_supervisor_wake_logs: SELECT"
  ON public.fajr_supervisor_wake_logs FOR SELECT
  USING (
    get_noor_role() IN ('super_admin', 'director', 'deputy')
    OR target_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.fajr_supervisor_assignments fsa
      WHERE fsa.general_supervisor_id = auth.uid()
        AND fsa.supervisor_id = fajr_supervisor_wake_logs.target_user_id
        AND fsa.status = 'accepted'
    )
  );

DROP POLICY IF EXISTS "fajr_supervisor_wake_logs: إدارة" ON public.fajr_supervisor_wake_logs;
CREATE POLICY "fajr_supervisor_wake_logs: إدارة"
  ON public.fajr_supervisor_wake_logs FOR ALL
  USING (get_noor_role() IN ('super_admin', 'director', 'deputy'))
  WITH CHECK (get_noor_role() IN ('super_admin', 'director', 'deputy'));

-- ---- سياسات fajr_supervisor_assignments ----
DROP POLICY IF EXISTS "fajr_supervisor_assignments: SELECT" ON public.fajr_supervisor_assignments;
CREATE POLICY "fajr_supervisor_assignments: SELECT"
  ON public.fajr_supervisor_assignments FOR SELECT
  USING (
    get_noor_role() IN ('super_admin', 'director', 'deputy')
    OR general_supervisor_id = auth.uid()
    OR supervisor_id = auth.uid()
  );

DROP POLICY IF EXISTS "fajr_supervisor_assignments: إدارة" ON public.fajr_supervisor_assignments;
CREATE POLICY "fajr_supervisor_assignments: إدارة"
  ON public.fajr_supervisor_assignments FOR INSERT
  WITH CHECK (get_noor_role() IN ('super_admin', 'director', 'deputy'));

DROP POLICY IF EXISTS "fajr_supervisor_assignments: تحديث" ON public.fajr_supervisor_assignments;
CREATE POLICY "fajr_supervisor_assignments: تحديث"
  ON public.fajr_supervisor_assignments FOR UPDATE
  USING (
    get_noor_role() IN ('super_admin', 'director', 'deputy')
    OR general_supervisor_id = auth.uid()
  );

DROP POLICY IF EXISTS "fajr_supervisor_assignments: حذف" ON public.fajr_supervisor_assignments;
CREATE POLICY "fajr_supervisor_assignments: حذف"
  ON public.fajr_supervisor_assignments FOR DELETE
  USING (get_noor_role() IN ('super_admin', 'director'));

-- ---- سياسات fajr_general_supervisor_reports ----
DROP POLICY IF EXISTS "fajr_general_supervisor_reports: SELECT" ON public.fajr_general_supervisor_reports;
CREATE POLICY "fajr_general_supervisor_reports: SELECT"
  ON public.fajr_general_supervisor_reports FOR SELECT
  USING (
    get_noor_role() IN ('super_admin', 'director', 'deputy')
    OR general_supervisor_id = auth.uid()
  );

DROP POLICY IF EXISTS "fajr_general_supervisor_reports: INSERT" ON public.fajr_general_supervisor_reports;
CREATE POLICY "fajr_general_supervisor_reports: INSERT"
  ON public.fajr_general_supervisor_reports FOR INSERT
  WITH CHECK (
    get_noor_role() IN ('super_admin', 'director', 'general_supervisor')
    AND general_supervisor_id = auth.uid()
  );

-- ---- السماح لمدير نور الفجر والنائب بإدارة أعضاء المبادرة في initiative_members (باستثناء النائب لا يحذف، والمدير لا يمس النائب) ----
DROP POLICY IF EXISTS "initiative_members: مدير نور الفجر يعدّل المشرفين" ON public.initiative_members;
CREATE POLICY "initiative_members: مدير نور الفجر يعدّل المشرفين"
  ON public.initiative_members FOR ALL
  USING (
    get_noor_role() = 'director'
    AND initiative_id = (SELECT id FROM public.initiatives WHERE name = 'noor_alfajr' LIMIT 1)
    AND role IN ('supervisor', 'general_supervisor')
  )
  WITH CHECK (
    get_noor_role() = 'director'
    AND initiative_id = (SELECT id FROM public.initiatives WHERE name = 'noor_alfajr' LIMIT 1)
    AND role IN ('supervisor', 'general_supervisor')
  );

-- البث المباشر
ALTER PUBLICATION supabase_realtime ADD TABLE public.fajr_wake_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.fajr_daily_reports;
ALTER PUBLICATION supabase_realtime ADD TABLE public.fajr_supervisor_assignments;
