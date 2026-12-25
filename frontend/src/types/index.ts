// نظام الأدوار والصلاحيات
export type UserRole =
  | 'super_admin'          // المدير العام
  | 'tech_support'         // الدعم الفني / المدير الفني
  | 'finance_manager'      // المدير المالي
  | 'operations'           // العمليات
  | 'initiative_director'  // مدير المبادرة
  | 'initiative_deputy'    // نائب مدير المبادرة
  | 'general_supervisor'   // مشرف عام
  | 'supervisor';          // مشرف عادي

export type InitiativeRole =
  | 'director'
  | 'deputy'
  | 'general_supervisor'
  | 'supervisor';

export const TECH_SUPPORT_WHATSAPP_URL = 'https://wa.me/967737494999';

export const SYSTEM_ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'المدير العام',
  tech_support: 'الدعم الفني',
  finance_manager: 'المدير المالي',
  operations: 'العمليات',
  initiative_director: 'مدير مبادرة',
  initiative_deputy: 'نائب مدير مبادرة',
  general_supervisor: 'مشرف عام',
  supervisor: 'مشرف عادي',
};

export const INITIATIVE_ROLE_LABELS: Record<InitiativeRole, string> = {
  director: 'مدير المبادرة',
  deputy: 'نائب المدير',
  general_supervisor: 'مشرف عام',
  supervisor: 'مشرف عادي',
};

export const GENERAL_MANAGEMENT_ROLES: UserRole[] = [
  'super_admin',
  'tech_support',
  'finance_manager',
  'operations',
];

export type InitiativeType = 'permanent' | 'seasonal';

export type Currency = 'YER' | 'SAR' | 'USD';

export type PaymentMethod = 'cash' | 'jawwal' | 'karimi' | 'transfer';

export type FamilyNeedType = 'disease' | 'rent' | 'debt' | 'food_basket';

export type FamilyStatus = 'pending' | 'verified' | 'approved' | 'rejected';

export type CaseStatus = 'pending' | 'in_progress' | 'done';

export type HouseOwnership = 'owned' | 'rented';

export type NotificationType =
  | 'missed_donation'
  | 'case_assigned'
  | 'case_replied'
  | 'family_case_submitted';

// ==========================================
// قاعدة البيانات - أنواع البيانات الرئيسية
// ==========================================

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  avatar_url?: string | null;
  role: UserRole;
  is_active: boolean;
  must_change_password?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Initiative {
  id: string;
  name: string;
  name_ar: string;
  description: string | null;
  type: InitiativeType;
  is_active: boolean;
  settings: Record<string, unknown>;
  created_at: string;
}

export interface InitiativeMember {
  id: string;
  initiative_id: string;
  user_id: string;
  role: InitiativeRole;
  is_active: boolean;
  created_at: string;
  profile?: Profile;
  initiative?: Initiative;
}

export interface Contributor {
  id: string;
  initiative_id: string;
  supervisor_id: string;
  full_name: string;
  phones: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
  supervisor?: Profile;
  donations?: Donation[];
  total_donated?: number;
  last_donation_date?: string | null;
}

export interface Donation {
  id: string;
  contributor_id: string;
  initiative_id: string;
  supervisor_id: string;
  amount: number;
  currency: Currency;
  payment_method: PaymentMethod;
  recipient_id: string | null;
  transfer_company: string | null;
  transfer_number: string | null;
  attachment_url: string | null;
  notes: string | null;
  donation_date: string;
  created_at: string;
  is_verified: boolean;
  contributor?: Contributor;
  recipient?: Profile;
}

export interface PaymentMethodConfig {
  id: string;
  name: string;
  name_ar: string;
  requires_screenshot: boolean;
  requires_transfer_details: boolean;
  requires_recipient: boolean;
  is_active: boolean;
}

export interface CurrencyConfig {
  id: string;
  code: Currency;
  name_ar: string;
  symbol: string;
  is_active: boolean;
}

// ==========================================
// الأسر المستفيدة
// ==========================================

export interface Family {
  id: string;
  head_name: string;
  marital_status: string;
  family_size: number;
  house_ownership: HouseOwnership;
  phones: string[];
  governorate: string;
  city: string;
  address: string;
  id_type: string;
  id_number: string;
  occupation: string | null;
  skills: string | null;
  need_types: FamilyNeedType[];
  notes: string | null;
  status: FamilyStatus;
  submitted_by: string;
  created_at: string;
  updated_at: string;
  submitter?: Profile;
  cases?: FamilyCase[];
}

export interface FamilyCase {
  id: string;
  family_id: string;
  assigned_to: string | null;
  assigned_by: string | null;
  notes: string | null;
  status: CaseStatus;
  field_notes: string | null;
  created_at: string;
  updated_at: string;
  assignee?: Profile;
  assigner?: Profile;
  family?: Family;
}

export interface FamilyInitiativeAccess {
  id: string;
  family_id: string;
  initiative_id: string;
  visible_fields: string[];
  granted_by: string;
  created_at: string;
}

// ==========================================
// الإشعارات
// ==========================================

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  data: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
}

// ==========================================
// تقارير وإحصائيات
// ==========================================

export interface SupervisorStats {
  supervisor_id: string;
  supervisor_name: string;
  contributor_count: number;
  total_donated: number;
  goal: number;
  percentage: number;
  reached_goal: boolean;
}

export interface InitiativeStats {
  initiative_id: string;
  initiative_name: string;
  total_contributors: number;
  total_donated: number;
  goal: number;
  percentage: number;
  reached_goal: boolean;
  supervisors: SupervisorStats[];
}

// سعر السهم الشهري (ريال يمني)
export const SHARE_AMOUNT_YER = 1500;

// حساب قيمة السهم من مبلغ
export function calculateShares(amount: number, currency: Currency): number {
  const amountInYER = convertToYER(amount, currency);
  return amountInYER / SHARE_AMOUNT_YER;
}

// تحويل أي عملة إلى ريال يمني (تقريبي - يمكن تعديل الأسعار)
export function convertToYER(amount: number, currency: Currency): number {
  const rates: Record<Currency, number> = {
    YER: 1,
    SAR: 530,   // سعر تقريبي
    USD: 2000,  // سعر تقريبي
  };
  return amount * rates[currency];
}

export function formatShares(shares: number): string {
  if (shares === Math.floor(shares)) {
    return shares.toString();
  }
  return parseFloat(shares.toFixed(2)).toString();
}

// ==========================================
// مبادرة نور الفجر
// ==========================================

export type FajrWakeStatus = 'awake' | 'asleep' | 'phone_off';

export type NoorRole = 'super_admin' | 'director' | 'deputy' | 'general_supervisor' | 'supervisor' | null;

export interface FajrMember {
  id: string;
  initiative_id: string;
  supervisor_id: string;
  full_name: string;
  phone: string | null;
  notes: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface FajrWakeLog {
  id: string;
  initiative_id: string;
  member_id: string;
  supervisor_id: string;
  log_date: string;
  status: FajrWakeStatus;
  notes: string | null;
  recorded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface FajrDailyReport {
  id: string;
  initiative_id: string;
  supervisor_id: string;
  report_date: string;
  total_members: number;
  awake_count: number;
  asleep_count: number;
  phone_off_count: number;
  notes: string | null;
  submitted_at: string;
}

export interface FajrSupervisorWakeLog {
  id: string;
  initiative_id: string;
  target_user_id: string;
  log_date: string;
  status: FajrWakeStatus;
  notes: string | null;
  recorded_by: string | null;
  created_at: string;
}

export interface FajrSupervisorAssignment {
  id: string;
  initiative_id: string;
  general_supervisor_id: string;
  supervisor_id: string;
  assigned_by: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
}

export interface FajrGeneralSupervisorReport {
  id: string;
  initiative_id: string;
  general_supervisor_id: string;
  report_date: string;
  summary: string;
  created_at: string;
}
