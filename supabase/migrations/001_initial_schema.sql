-- ============================================================
-- نظام إدارة مبادرات أهل الخير - قاعدة البيانات الكاملة
-- ============================================================

-- تفعيل UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 1. جدول الملفات الشخصية للمستخدمين
-- ============================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT NOT NULL,
  phone       TEXT UNIQUE,
  role        TEXT NOT NULL DEFAULT 'supervisor'
                CHECK (role IN (
                  'super_admin','finance_manager','operations',
                  'initiative_director','initiative_deputy',
                  'general_supervisor','supervisor'
                )),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- تحديث updated_at تلقائيًا
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- إنشاء profile تلقائيًا عند تسجيل مستخدم جديد
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'مستخدم جديد'),
    COALESCE(NEW.raw_user_meta_data->>'phone', NULL),
    COALESCE(NEW.raw_user_meta_data->>'role', 'supervisor')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- 2. جدول المبادرات
-- ============================================================
CREATE TABLE IF NOT EXISTS public.initiatives (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        TEXT NOT NULL UNIQUE,         -- الاسم البرمجي (بالإنجليزية)
  name_ar     TEXT NOT NULL,                -- الاسم العربي
  description TEXT,
  type        TEXT NOT NULL DEFAULT 'permanent'
                CHECK (type IN ('permanent','seasonal')),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  settings    JSONB NOT NULL DEFAULT '{}',  -- إعدادات مخصصة لكل مبادرة
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- 3. أعضاء المبادرات (أدوار داخل كل مبادرة)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.initiative_members (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  initiative_id  UUID NOT NULL REFERENCES public.initiatives(id) ON DELETE CASCADE,
  user_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role           TEXT NOT NULL
                   CHECK (role IN ('director','deputy','general_supervisor','supervisor')),
  supervisor_group_id UUID REFERENCES public.profiles(id), -- للمشرف العام: مجموعته
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(initiative_id, user_id)
);

CREATE INDEX idx_initiative_members_initiative ON public.initiative_members(initiative_id);
CREATE INDEX idx_initiative_members_user ON public.initiative_members(user_id);

-- ============================================================
-- 4. طرق الدفع
-- ============================================================
CREATE TABLE IF NOT EXISTS public.payment_methods (
  id                       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                     TEXT NOT NULL UNIQUE,
  name_ar                  TEXT NOT NULL,
  requires_screenshot      BOOLEAN NOT NULL DEFAULT FALSE,
  requires_transfer_details BOOLEAN NOT NULL DEFAULT FALSE,
  requires_recipient       BOOLEAN NOT NULL DEFAULT FALSE,
  is_active                BOOLEAN NOT NULL DEFAULT TRUE
);

-- ============================================================
-- 5. العملات
-- ============================================================
CREATE TABLE IF NOT EXISTS public.currencies (
  id       UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code     TEXT NOT NULL UNIQUE,
  name_ar  TEXT NOT NULL,
  symbol   TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- ============================================================
-- 6. المساهمون (ثمرة خير)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.contributors (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  initiative_id  UUID NOT NULL REFERENCES public.initiatives(id) ON DELETE CASCADE,
  supervisor_id  UUID NOT NULL REFERENCES public.profiles(id),
  full_name      TEXT NOT NULL,
  phones         JSONB NOT NULL DEFAULT '[]',  -- مصفوفة أرقام الجوال
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER contributors_updated_at
  BEFORE UPDATE ON public.contributors
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE INDEX idx_contributors_initiative ON public.contributors(initiative_id);
CREATE INDEX idx_contributors_supervisor ON public.contributors(supervisor_id);
CREATE INDEX idx_contributors_active ON public.contributors(is_active) WHERE is_active = TRUE;

-- ============================================================
-- 7. التبرعات (سجل كل عملية مساهمة)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.donations (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  contributor_id   UUID NOT NULL REFERENCES public.contributors(id) ON DELETE CASCADE,
  initiative_id    UUID NOT NULL REFERENCES public.initiatives(id),
  supervisor_id    UUID NOT NULL REFERENCES public.profiles(id),
  amount           NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency         TEXT NOT NULL DEFAULT 'YER'
                     CHECK (currency IN ('YER','SAR','USD')),
  payment_method   TEXT NOT NULL
                     CHECK (payment_method IN ('cash','jawwal','karimi','transfer')),
  recipient_id     UUID REFERENCES public.profiles(id),   -- المستلم (عند الحوالة)
  transfer_company TEXT,                                   -- شركة الصرافة
  transfer_number  TEXT,                                   -- رقم الحوالة
  attachment_url   TEXT,                                   -- رابط الصورة
  notes            TEXT,
  donation_date    DATE NOT NULL DEFAULT CURRENT_DATE,
  is_verified      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_donations_contributor ON public.donations(contributor_id);
CREATE INDEX idx_donations_supervisor ON public.donations(supervisor_id);
CREATE INDEX idx_donations_initiative ON public.donations(initiative_id);
CREATE INDEX idx_donations_date ON public.donations(donation_date DESC);

-- ============================================================
-- 8. الأسر المستفيدة
-- ============================================================
CREATE TABLE IF NOT EXISTS public.families (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  head_name        TEXT NOT NULL,
  marital_status   TEXT NOT NULL,
  family_size      INTEGER NOT NULL CHECK (family_size > 0),
  house_ownership  TEXT NOT NULL CHECK (house_ownership IN ('owned','rented')),
  phones           JSONB NOT NULL DEFAULT '[]',
  governorate      TEXT NOT NULL,
  city             TEXT NOT NULL,
  address          TEXT NOT NULL,
  id_type          TEXT NOT NULL,
  id_number        TEXT NOT NULL,
  occupation       TEXT,
  skills           TEXT,
  need_types       JSONB NOT NULL DEFAULT '[]',  -- ['disease','rent','debt','food_basket']
  notes            TEXT,
  status           TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending','verified','approved','rejected')),
  submitted_by     UUID NOT NULL REFERENCES public.profiles(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER families_updated_at
  BEFORE UPDATE ON public.families
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE INDEX idx_families_status ON public.families(status);
CREATE INDEX idx_families_submitted_by ON public.families(submitted_by);

-- ============================================================
-- 9. تكليفات التحقق
-- ============================================================
CREATE TABLE IF NOT EXISTS public.family_cases (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_id    UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  assigned_to  UUID REFERENCES public.profiles(id),
  assigned_by  UUID REFERENCES public.profiles(id),
  notes        TEXT,
  status       TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','in_progress','done')),
  field_notes  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER family_cases_updated_at
  BEFORE UPDATE ON public.family_cases
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE INDEX idx_family_cases_family ON public.family_cases(family_id);
CREATE INDEX idx_family_cases_assigned_to ON public.family_cases(assigned_to);

-- ============================================================
-- 10. صلاحيات الوصول للأسر لكل مبادرة
-- ============================================================
CREATE TABLE IF NOT EXISTS public.family_initiative_access (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  family_id      UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  initiative_id  UUID NOT NULL REFERENCES public.initiatives(id) ON DELETE CASCADE,
  visible_fields JSONB NOT NULL DEFAULT '["head_name","phones","governorate","city"]',
  granted_by     UUID NOT NULL REFERENCES public.profiles(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(family_id, initiative_id)
);

-- ============================================================
-- 11. الإشعارات
-- ============================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id                   UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id              UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type                 TEXT NOT NULL,
  title                TEXT NOT NULL,
  message              TEXT NOT NULL,
  data                 JSONB NOT NULL DEFAULT '{}',
  is_read              BOOLEAN NOT NULL DEFAULT FALSE,
  related_entity_type  TEXT,
  related_entity_id    UUID,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user ON public.notifications(user_id);
CREATE INDEX idx_notifications_unread ON public.notifications(user_id, is_read) WHERE is_read = FALSE;

-- ============================================================
-- 12. ROW LEVEL SECURITY (RLS)
-- ============================================================

-- تفعيل RLS على جميع الجداول
ALTER TABLE public.profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.initiatives         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.initiative_members  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contributors        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.families            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_cases        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_initiative_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.currencies          ENABLE ROW LEVEL SECURITY;

-- دالة مساعدة للحصول على دور المستخدم الحالي
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- دالة للتحقق من كون المستخدم مدير عام أو مالي
CREATE OR REPLACE FUNCTION public.is_admin_or_finance()
RETURNS BOOLEAN AS $$
  SELECT get_my_role() IN ('super_admin','finance_manager');
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ---- Profiles ----
CREATE POLICY "profiles: المستخدم يرى ملفه ومديرو النظام يرون الكل"
  ON public.profiles FOR SELECT
  USING (id = auth.uid() OR get_my_role() IN ('super_admin','finance_manager','operations','initiative_director','initiative_deputy'));

CREATE POLICY "profiles: المدير العام يعدّل الكل"
  ON public.profiles FOR UPDATE
  USING (get_my_role() = 'super_admin');

-- ---- Initiatives ----
CREATE POLICY "initiatives: الكل يقرأ"
  ON public.initiatives FOR SELECT USING (TRUE);

CREATE POLICY "initiatives: المدير العام يعدّل"
  ON public.initiatives FOR ALL
  USING (get_my_role() = 'super_admin');

-- ---- Initiative Members ----
CREATE POLICY "initiative_members: الكل يقرأ"
  ON public.initiative_members FOR SELECT USING (TRUE);

CREATE POLICY "initiative_members: المدير العام ومدير المبادرة يعدلان"
  ON public.initiative_members FOR ALL
  USING (get_my_role() IN ('super_admin','initiative_director'));

-- ---- Contributors ----
-- المشرف يرى مساهميه فقط، الباقون يرون الكل
CREATE POLICY "contributors: SELECT"
  ON public.contributors FOR SELECT
  USING (
    get_my_role() IN ('super_admin','finance_manager','initiative_director','initiative_deputy','general_supervisor')
    OR supervisor_id = auth.uid()
  );

CREATE POLICY "contributors: INSERT - مشرف أو إدارة"
  ON public.contributors FOR INSERT
  WITH CHECK (
    get_my_role() IN ('super_admin','initiative_director','initiative_deputy')
    OR (get_my_role() IN ('supervisor','general_supervisor') AND supervisor_id = auth.uid())
  );

CREATE POLICY "contributors: UPDATE"
  ON public.contributors FOR UPDATE
  USING (
    get_my_role() IN ('super_admin','initiative_director','initiative_deputy')
    OR supervisor_id = auth.uid()
  );

CREATE POLICY "contributors: DELETE - إدارة فقط"
  ON public.contributors FOR DELETE
  USING (get_my_role() IN ('super_admin','initiative_director'));

-- ---- Donations ----
CREATE POLICY "donations: SELECT"
  ON public.donations FOR SELECT
  USING (
    get_my_role() IN ('super_admin','finance_manager','initiative_director','initiative_deputy','general_supervisor')
    OR supervisor_id = auth.uid()
  );

CREATE POLICY "donations: INSERT - مشرف أو إدارة"
  ON public.donations FOR INSERT
  WITH CHECK (
    get_my_role() IN ('super_admin','initiative_director','initiative_deputy','supervisor','general_supervisor')
  );

CREATE POLICY "donations: UPDATE - صاحب التبرع أو إدارة"
  ON public.donations FOR UPDATE
  USING (
    get_my_role() IN ('super_admin','initiative_director','initiative_deputy','finance_manager')
    OR supervisor_id = auth.uid()
  );

CREATE POLICY "donations: DELETE - إدارة فقط"
  ON public.donations FOR DELETE
  USING (get_my_role() IN ('super_admin','initiative_director','finance_manager'));

-- ---- Families ----
CREATE POLICY "families: INSERT - أي مستخدم"
  ON public.families FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "families: SELECT - المدير العام يرى الكل، الباقون المعتمدة فقط"
  ON public.families FOR SELECT
  USING (
    get_my_role() = 'super_admin'
    OR (status = 'approved' AND EXISTS (
      SELECT 1 FROM public.family_initiative_access fia
      JOIN public.initiative_members im ON im.initiative_id = fia.initiative_id
      WHERE fia.family_id = families.id AND im.user_id = auth.uid() AND im.is_active = TRUE
    ))
    OR submitted_by = auth.uid()
  );

CREATE POLICY "families: UPDATE - المدير العام فقط"
  ON public.families FOR UPDATE
  USING (get_my_role() = 'super_admin');

-- ---- Family Cases ----
CREATE POLICY "family_cases: SELECT - المدير العام والمكلَّف"
  ON public.family_cases FOR SELECT
  USING (
    get_my_role() = 'super_admin'
    OR assigned_to = auth.uid()
    OR assigned_by = auth.uid()
  );

CREATE POLICY "family_cases: INSERT - المدير العام"
  ON public.family_cases FOR INSERT
  WITH CHECK (get_my_role() = 'super_admin');

CREATE POLICY "family_cases: UPDATE - المدير العام أو المكلَّف"
  ON public.family_cases FOR UPDATE
  USING (get_my_role() = 'super_admin' OR assigned_to = auth.uid());

-- ---- Family Initiative Access ----
CREATE POLICY "family_initiative_access: SELECT"
  ON public.family_initiative_access FOR SELECT
  USING (get_my_role() = 'super_admin');

CREATE POLICY "family_initiative_access: INSERT/DELETE - المدير العام"
  ON public.family_initiative_access FOR ALL
  USING (get_my_role() = 'super_admin');

-- ---- Notifications ----
CREATE POLICY "notifications: المستخدم يرى إشعاراته فقط"
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "notifications: النظام يُنشئ إشعارات"
  ON public.notifications FOR INSERT
  WITH CHECK (TRUE);

CREATE POLICY "notifications: المستخدم يعدّل إشعاراته"
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid());

-- ---- Payment Methods & Currencies - للقراءة للجميع ----
CREATE POLICY "payment_methods: قراءة للكل"
  ON public.payment_methods FOR SELECT USING (TRUE);

CREATE POLICY "payment_methods: تعديل المدير المالي"
  ON public.payment_methods FOR ALL
  USING (get_my_role() IN ('super_admin','finance_manager'));

CREATE POLICY "currencies: قراءة للكل"
  ON public.currencies FOR SELECT USING (TRUE);

CREATE POLICY "currencies: تعديل المدير المالي"
  ON public.currencies FOR ALL
  USING (get_my_role() IN ('super_admin','finance_manager'));

-- ============================================================
-- 13. البيانات الأولية (Seed Data)
-- ============================================================

-- طرق الدفع
INSERT INTO public.payment_methods (name, name_ar, requires_screenshot, requires_transfer_details, requires_recipient)
VALUES
  ('cash',     'كاش',   FALSE, FALSE, FALSE),
  ('jawwal',   'جيب',   TRUE,  FALSE, TRUE),
  ('karimi',   'كريمي', TRUE,  FALSE, TRUE),
  ('transfer', 'حوالة', TRUE,  TRUE,  TRUE)
ON CONFLICT (name) DO NOTHING;

-- العملات
INSERT INTO public.currencies (code, name_ar, symbol)
VALUES
  ('YER', 'ريال يمني', 'ر.ي'),
  ('SAR', 'ريال سعودي', 'ر.س'),
  ('USD', 'دولار',     '$')
ON CONFLICT (code) DO NOTHING;

-- مبادرة ثمرة خير
INSERT INTO public.initiatives (name, name_ar, description, type, is_active, settings)
VALUES (
  'thamarat_khayr',
  'ثمرة خير',
  'مبادرة المساهمات الشهرية بقيمة 1500 ريال يمني لكل مساهم',
  'permanent',
  TRUE,
  '{"share_amount": 1500, "share_currency": "YER", "notification_days": 30}'
)
ON CONFLICT (name) DO NOTHING;

-- ============================================================
-- 14. دالة إشعار المساهمين المتأخرين (تُشغَّل يوميًا)
-- ============================================================
CREATE OR REPLACE FUNCTION public.notify_late_contributors()
RETURNS void AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT
      c.id AS contributor_id,
      c.full_name AS contributor_name,
      c.supervisor_id,
      c.initiative_id,
      MAX(d.donation_date) AS last_donation
    FROM public.contributors c
    LEFT JOIN public.donations d ON d.contributor_id = c.id
    WHERE c.is_active = TRUE
    GROUP BY c.id, c.full_name, c.supervisor_id, c.initiative_id
    HAVING MAX(d.donation_date) < NOW() - INTERVAL '30 days'
       OR MAX(d.donation_date) IS NULL
  LOOP
    -- إشعار للمشرف
    INSERT INTO public.notifications (user_id, type, title, message, data, related_entity_type, related_entity_id)
    VALUES (
      r.supervisor_id,
      'missed_donation',
      'مساهم لم يتبرع هذا الشهر',
      'المساهم ' || r.contributor_name || ' لم يتبرع منذ أكثر من 30 يومًا',
      jsonb_build_object('contributor_id', r.contributor_id),
      'contributor',
      r.contributor_id
    )
    ON CONFLICT DO NOTHING;

    -- إشعار لإدارة المبادرة
    INSERT INTO public.notifications (user_id, type, title, message, data, related_entity_type, related_entity_id)
    SELECT
      im.user_id,
      'missed_donation',
      'تنبيه: مساهم لم يتبرع',
      'المساهم ' || r.contributor_name || ' لم يتبرع منذ أكثر من 30 يومًا',
      jsonb_build_object('contributor_id', r.contributor_id),
      'contributor',
      r.contributor_id
    FROM public.initiative_members im
    WHERE im.initiative_id = r.initiative_id
      AND im.role IN ('director', 'deputy')
      AND im.is_active = TRUE;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 15. صلاحيات الجداول للدور authenticated (الأمان مضبوط عبر RLS)
-- ============================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_finance() TO authenticated;

-- ============================================================
-- 16. Realtime - تفعيل البث المباشر
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.family_cases;
ALTER PUBLICATION supabase_realtime ADD TABLE public.donations;
