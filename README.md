# نظام إدارة مبادرات أهل الخير

تطبيق ويب متكامل (PWA) متوافق مع الجوال والحاسوب لإدارة مبادرات أهل الخير الخيرية، مبني بـ **React + TypeScript + Tailwind CSS** و **Supabase** (PostgreSQL + Auth + Storage + Realtime).

---

## 🏗️ هيكل النظام العام

```text
الإدارة العامة (مستوى النظام — خارج المبادرات)
├── المدير العام (super_admin)         ← صلاحيات مطلقة لكامل النظام وجميع المبادرات
├── الدعم الفني (tech_support)         ← إدارة حسابات جميع المستخدمين وتحديث بياناتهم وإعادة تعيين كلمات المرور فقط
├── الإدارة المالية (finance_manager)  ← الموارد المالية، الصندوق، تقارير الواردات فقط
├── العمليات (operations)              ← المشتريات، النزولات الميدانية، الأنشطة
└── قاعدة بيانات الأسر المستفيدة        ← مستقلة عن المبادرات، مرئية بالكامل للمدير العام فقط

المبادرات (حاويات فرعية معزولة تمامًا عن بعضها)
├── [1] ثمرة خير (thamarat_khayr)       ← دائمة · المساهمات الشهرية والأسهم
├── [2] نور الفجر (noor_alfajr)         ← دائمة · إيقاظ الأعضاء لصلاة الفجر والمتابعة اليومية
├── [3] تاج الوقار (taj_alwaqar)        ← دائمة · مساحة محجوزة وقيد البناء
├── [4] دعوة اثر (dawat_athar)          ← دائمة · مساحة محجوزة وقيد البناء
├── [5] كسوة الكرامة (kiswat_alkarama)  ← موسمية · مساحة محجوزة وقيد البناء
└── [6] إفطار الصائم (iftar_alsaim)     ← موسمية · مساحة محجوزة وقيد البناء
```

> **مبدأ العزل والصلاحيات:**
> - **المدير العام** فقط يملك حق الوصول التام لجميع المبادرات والأقسام.
> - **المدير المالي** يرى الجانب المالي فقط، و**الدعم الفني** يرى حسابات المستخدمين فقط.
> - **لا يظهر أي قسم أو مبادرة لأي مستخدم إلا بعد إضافته إليها من إدارة المبادرة أو المدير العام**، وتُحتسب صلاحياته داخل كل مبادرة حسب دوره داخلها (`initiative_members`) فقط دون أي تداخل بين المبادرات.
> - يمكن إسناد أي شخص (بما في ذلك منتسبو الإدارة العامة أو أعضاء مبادرة أخرى) لدور داخل مبادرة أخرى عبر إدخال اسمه ورقم جواله، فتظهر له كل مبادرة بدوره المحدد فيها.

---

## ✨ المزايا المنفذة

### 1. المصادقة، الملف الشخصي، والدعم الفني
- تسجيل الدخول برقم الجوال وكلمة المرور.
- رابط **للتواصل مع الدعم الفني انقر هنا** في صفحة تسجيل الدخول، وأيقونة **الدعم الفني** في القائمة الجانبية والشريط السفلي عبر واتساب (`https://wa.me/967737494999`).
- **كلمة المرور المبدئية لأي مستخدم جديد هي رقم جواله**، وعند أول تسجيل دخول (أو بعد إعادة تعيين كلمة المرور) يُلزم النظام المستخدم بتغيير كلمة المرور بنفسه قبل المتابعة.
- صفحة **الملف الشخصي** (`/profile`) مع إمكانية رفع صورة شخصية، تعديل الاسم ورقم الجوال، وتغيير الرقم السري في أي وقت.
- لوحة **الدعم الفني** / **الإدارة العامة** (`/admin`):
  - يظهر للدعم الفني جميع حسابات المستخدمين (بما في ذلك المدير العام) مع منصب كل مستخدم والمبادرة التابع لها (أو الإدارة العامة) ورقم جواله، مع أزرار **تحديث البيانات** و**إعادة تعيين الرقم السري** وتفعيل/تعطيل الحساب (مع حماية منصب وحساب المدير العام من التعطيل أو تغيير الصلاحية).
  - يملك المدير العام بالإضافة لذلك صلاحية **حذف أي عضو** نهائيًا من النظام، وتبويب **المبادرات والفرق** لإدارة فرق جميع المبادرات أو **حذف أي مبادرة**.

### 2. قاعدة بيانات الأسر المستفيدة واقتراح الحالات
- زر **اقتراح أسرة محتاجة** متاح لجميع المستخدمين بغض النظر عن منصبهم (نموذج من 3 خطوات).
- إشعار تلقائي للمدير العام عند رفع أي حالة جديدة.
- تكليف أي شخص في النظام بالنزول الميداني والتحقق، وإدخال ملاحظاته، ثم اعتماد/رفض الحالة وتحديد المبادرات المستحقة.

### 3. المبادرة الأولى: ثمرة خير (`/initiatives/thamarat-khayr`)
- حساب الأسهم تلقائيًا (قيمة السهم الشهري 1,500 ريال يمني = 50 ريال يوميًا) مع عرض النسبة الرقمية كأسهم (مثل `1.5 سهم`).
- دعم العملات (يمني، سعودي، دولار) وطرق الدفع (كاش، جيب، كريمي، حوالة مع شركة الصرافة ورقم الحوالة والمستلم والمرفق).
- إدارة المساهمين ونقلهم وحذفهم، سجل التبرعات، ولوحة أداء المشرفين بالنسبة للهدف الشهري (أخضر/أحمر).
- إدارة فريق المبادرة (`/initiatives/thamarat-khayr/team`) لإضافة مشرفين جدد يدويًا بالاسم ورقم الجوال والمنصب دون استعراض قوائم المبادرات الأخرى.

### 4. المبادرة الثانية: نور الفجر (`/initiatives/noor-alfajr`)
- قائمة الإيقاظ اليومية للمشرفين بأزرار الحالة الثلاثة أمام كل عضو:
  - 🟢 **استيقظ** | 🔴 **لم يستيقظ** | 🟡 **الجهاز مغلق**
- زر اتصال هاتفي مباشر بجانب كل عضو وكل مشرف، ورفع التقرير اليومي للإدارة.
- متابعة الإدارة لاستيقاظ المشرفين (ومتابعة المدير للنائب دون إضافته/تعديله/حذفه).
- عرض إحصائيات الأعضاء على شكل مجموعات (قائمة المشرفين ← عند النقر تظهر قائمة أعضائه مع إحصائية كل عضو).
- إدارة الأعضاء (المدير: إضافة وتعديل وحذف | النائب: إضافة وتعديل دون حذف).
- إضافة مشرفين جدد يدويًا بالاسم ورقم الجوال والمنصب، وتكليف مشرف عام مؤقت على مجموعة من المشرفين مع حق القبول أو الرفض.

### 5. المساحات المحجوزة للمبادرات القادمة
- **كسوة الكرامة** (`/initiatives/kiswat-alkarama`) — موسمية
- **تاج الوقار** (`/initiatives/taj-alwaqar`) — دائمة
- **دعوة اثر** (`/initiatives/dawat-athar`) — دائمة
- **إفطار الصائم** (`/initiatives/iftar-alsaim`) — موسمية

---

## ⚙️ المتطلبات
- Node.js v18+
- حساب مجاني على [Supabase](https://supabase.com)

---

## 1. إعداد Supabase وقاعدة البيانات

### أ) إنشاء المشروع
1. أنشئ مشروعًا جديدًا في [supabase.com](https://supabase.com).
2. من **Authentication → Sign In / Providers → Email** يُفضَّل إيقاف خيار **Confirm email** ثم حفظ، لتسهيل إنشاء المستخدمين من لوحة الإدارة دون قيود الإرسال البريدي.

### ب) تشغيل ملفات قاعدة البيانات بالترتيب
من **SQL Editor → New Query** في لوحة Supabase، انسخ وشغّل الملفات التالية بالترتيب:
1. [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) — الجداول الأساسية، RLS، والبيانات الأولية.
2. [supabase/migrations/002_enhancements_and_noor_alfajr.sql](supabase/migrations/002_enhancements_and_noor_alfajr.sql) — صلاحيات `GRANT`، الصورة الشخصية، وتحديث سياسات الأسر والمرفقات.
3. [supabase/migrations/003_noor_alfajr_schema.sql](supabase/migrations/003_noor_alfajr_schema.sql) — جداول وسياسات مبادرة **نور الفجر**.
4. [supabase/migrations/004_roles_isolation_support_and_initiatives.sql](supabase/migrations/004_roles_isolation_support_and_initiatives.sql) — دور الدعم الفني، عزل صلاحيات المبادرات بالكامل، التغيير الإلزامي لكلمة المرور عند أول دخول، دوال الإدارة وإعادة التعيين، المبادرات الأربع المحجوزة، وتهيئة الحسابات الأساسية.
5. [supabase/migrations/005_delete_initiative_member_and_tech_support_super_admin.sql](supabase/migrations/005_delete_initiative_member_and_tech_support_super_admin.sql) — تمكين المدير العام من حذف المبادرات والأعضاء بأمان، وتمكين الدعم الفني من تحديث بيانات المدير العام.

### ج) جلب مفاتيح الاتصال
من **Project Settings** في Supabase:
- **Project URL** (من تبويب **Data API** — الرابط الأساسي فقط مثل `https://xxxx.supabase.co` بدون `/rest/v1/`) → `VITE_SUPABASE_URL`
- **Publishable key** (`sb_publishable_...` من تبويب **API Keys**) → `VITE_SUPABASE_ANON_KEY`

---

## 2. إعداد وتشغيل الواجهة الأمامية محليًا

```cmd
cd /d "D:\اهل الخير\frontend"
copy .env.example .env
```

عدّل ملف `frontend/.env`:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

ثم ثبّت الحزم (عند أول مرة) وشغّل السيرفر:
```cmd
npm install
npm run dev
```
افتح المتصفح على `http://localhost:3000` (أو عنوان الشبكة الظاهر في الطرفية للفتح من الجوال على نفس الواي فاي).

---

## 3. الحسابات الأساسية المهيأة

يقوم ملف [supabase/migrations/004_roles_isolation_support_and_initiatives.sql](supabase/migrations/004_roles_isolation_support_and_initiatives.sql) بتهيئة الحسابين الأساسيين تلقائيًا:

| الاسم | المنصب | رقم الجوال | كلمة المرور الافتراضية | ملاحظة |
|---|---|---|---|---|
| **ميسرة معطاس** | المدير العام (`super_admin`) | `781549922` | `781549922` | يطلب النظام تغييرها عند أول تسجيل دخول |
| **أنس شوقي** | الدعم الفني (`tech_support`) | `737494999` | `737494999` | يطلب النظام تغييرها عند أول تسجيل دخول |

> بعد تسجيل الدخول بأي من الحسابين وتعيين كلمة المرور الجديدة، يمكن إضافة باقي المستخدمين من لوحة الإدارة أو من إدارة كل مبادرة مباشرةً، وستكون كلمة المرور المبدئية لأي مستخدم جديد هي رقم جواله مع إلزامه بتغييرها عند أول دخول.

---

## 4. البناء والنشر المجاني (Production + PWA)

```cmd
cd /d "D:\اهل الخير\frontend"
npm run build
```
تُحفظ ملفات الإنتاج الجاهزة (مع Service Worker وأيقونات PWA وملف `_redirects`) داخل مجلد `frontend/dist`.

### النشر السريع عبر Netlify Drop:
1. افتح https://app.netlify.com/drop وسجّل الدخول بحساب مجاني.
2. اسحب مجلد `frontend/dist` وأفلته في الصفحة لتحصل على رابط `https://...netlify.app` مباشر.

### النشر عبر Vercel CLI:
```cmd
cd /d "D:\اهل الخير\frontend"
npx vercel --prod
```

### بعد النشر:
في Supabase → **Authentication → URL Configuration**:
- ضع رابط موقعك في **Site URL**.
- وأضف `https://your-site.netlify.app/**` في **Redirect URLs**.

---

## 5. بناء مبادرة جديدة مستقبلاً
كل مبادرة تُبنى بمواصفات مخصصة عبر:
1. إنشاء ملف Migration SQL جديد في `supabase/migrations/` بجداولها وسياسات العزل باستخدام `get_initiative_role(...)`.
2. بناء مجلد الشاشات في `frontend/src/pages/initiatives/<initiative-name>/`.
3. ربط المسار في `frontend/src/App.tsx` بدلاً من `ComingSoonInitiativePage`.

---

## 6. هيكل المشروع

```text
اهل الخير/
├── README.md
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql
│       ├── 002_enhancements_and_noor_alfajr.sql
│       ├── 003_noor_alfajr_schema.sql
│       ├── 004_roles_isolation_support_and_initiatives.sql
│       ├── 005_delete_initiative_member_and_tech_support_super_admin.sql
│       └── super_admin_updata.sql
└── frontend/
    ├── public/
    │   ├── _redirects
    │   ├── apple-touch-icon.png
    │   ├── favicon.svg
    │   ├── pwa-192x192.png
    │   └── pwa-512x512.png
    ├── vercel.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── contexts/
        │   └── AuthContext.tsx
        ├── components/
        │   ├── auth/ProtectedRoute.tsx
        │   ├── families/
        │   │   ├── SuggestFamilyButton.tsx
        │   │   └── SuggestFamilyModal.tsx
        │   ├── layout/AppLayout.tsx
        │   └── notifications/NotificationBell.tsx
        ├── hooks/
        │   ├── useDashboardStats.ts
        │   ├── useInitiatives.ts
        │   ├── useNoorAlFajr.ts
        │   ├── useNotifications.ts
        │   └── useThamaratStats.ts
        ├── lib/
        │   ├── supabase.ts
        │   └── utils.ts
        ├── pages/
        │   ├── UnauthorizedPage.tsx
        │   ├── admin/AdminPage.tsx
        │   ├── auth/
        │   │   ├── ForcePasswordChangePage.tsx
        │   │   └── LoginPage.tsx
        │   ├── dashboard/DashboardPage.tsx
        │   ├── families/
        │   │   ├── FamiliesPage.tsx
        │   │   └── FamilyCasePage.tsx
        │   ├── finance/FinancePage.tsx
        │   ├── profile/ProfilePage.tsx
        │   └── initiatives/
        │       ├── ComingSoonInitiativePage.tsx
        │       ├── thamarat-khayr/
        │       │   ├── index.tsx
        │       │   ├── ThamaratDashboard.tsx
        │       │   ├── ContributorsList.tsx
        │       │   ├── AddContributorPage.tsx
        │       │   ├── DonationsList.tsx
        │       │   ├── AddDonationPage.tsx
        │       │   ├── SupervisorsView.tsx
        │       │   └── ManageTeamPage.tsx
        │       └── noor-alfajr/
        │           ├── index.tsx
        │           ├── NoorDashboard.tsx
        │           ├── WakeStatusButtons.tsx
        │           ├── DailyWakeUpPage.tsx
        │           ├── SupervisorsWakePage.tsx
        │           ├── GroupsStatsPage.tsx
        │           ├── ManageMembersPage.tsx
        │           ├── ManageSupervisorsPage.tsx
        │           └── GeneralSupervisorPage.tsx
        └── types/
            └── index.ts
```
