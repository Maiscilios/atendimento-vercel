import crypto from 'node:crypto';
import type { PoolClient, QueryResultRow } from 'pg';
import { getDatabase, isDatabaseConfigured } from './database.ts';
import { publishNotificationEvent } from './notificationsBus.ts';
import {
  formatBrazilPhone,
  formatDateBR,
  formatPreferredScheduleSummary,
  getBrazilTodayISO,
  normalizeWhatsAppDigits,
  type AttendanceRecord,
  type AuthUser,
  type ExtraReturnService,
  type Professional,
  type ReturnOption,
  type ReturnStatus,
  type ServiceCategoryId,
  type ServiceItem,
  type UserRole,
  type WorkCatalogCategoryId,
  type LashCatalogModelId,
  type ProcedureTopicId,
} from '../shared/catalog.ts';
import type {
  AgendaAppointment,
  AgendaAppointmentStatus,
  InterestedLead,
  InterestedLeadService,
  LashCatalogPhoto,
  PayoutStatus,
  ProcedureGuide,
  ProcedureVideo,
  PushSubscriptionInfo,
  ReturnRequest,
  ReturnRequestStatus,
  SetupStatus,
  StudioCombo,
  StudioNotification,
  StudioNotificationType,
  StudioVideoMimeType,
  WorkCatalogMimeType,
  WorkCatalogPhoto,
} from '../shared/panelTypes.ts';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'professional')),
    professional TEXT NOT NULL CHECK(professional IN ('lais', 'duda')),
    password_hash TEXT NOT NULL,
    password_configured INTEGER NOT NULL DEFAULT 0 CHECK(password_configured IN (0, 1)),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    whatsapp_digits TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_clients_whatsapp_name
    ON clients(whatsapp_digits, normalized_name);

  CREATE INDEX IF NOT EXISTS idx_clients_whatsapp_digits
    ON clients(whatsapp_digits);

  CREATE TABLE IF NOT EXISTS attendances (
    id TEXT PRIMARY KEY,
    client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
    professional TEXT NOT NULL CHECK(professional IN ('lais', 'duda')),
    client_name TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    whatsapp_digits TEXT NOT NULL,
    service_date TEXT NOT NULL,
    services_json TEXT NOT NULL,
    additionals_json TEXT NOT NULL,
    total_paid NUMERIC(12, 2) NOT NULL,
    commission_rate NUMERIC(5, 4) NOT NULL,
    commission_amount NUMERIC(12, 2) NOT NULL,
    return_option TEXT NOT NULL CHECK(return_option IN ('15_days', '20_days', '25_days', '30_days', 'custom_days', 'to_arrange', 'specific_date', 'no_schedule')),
    return_days INTEGER,
    return_date TEXT,
    preferred_times_json TEXT NOT NULL,
    return_status TEXT NOT NULL CHECK(return_status IN ('waiting', 'confirmed', 'not_applicable')),
    idempotency_key TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  ALTER TABLE attendances ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
  ALTER TABLE attendances ADD COLUMN IF NOT EXISTS client_id TEXT REFERENCES clients(id) ON DELETE SET NULL;
  ALTER TABLE attendances ADD COLUMN IF NOT EXISTS extra_return_services_json TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE attendances DROP CONSTRAINT IF EXISTS attendances_return_option_check;
  ALTER TABLE attendances ADD CONSTRAINT attendances_return_option_check
    CHECK(return_option IN ('15_days', '20_days', '25_days', '30_days', 'custom_days', 'to_arrange', 'specific_date', 'no_schedule'));

  CREATE UNIQUE INDEX IF NOT EXISTS idx_attendances_idempotency
    ON attendances(idempotency_key)
    WHERE idempotency_key IS NOT NULL;

  CREATE TABLE IF NOT EXISTS commission_payouts (
    payout_date TEXT PRIMARY KEY,
    status TEXT NOT NULL CHECK(status IN ('pending', 'paid')),
    paid_at TEXT,
    updated_by TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_attendances_professional_date
    ON attendances(professional, service_date DESC, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_attendances_whatsapp
    ON attendances(whatsapp_digits);

  CREATE INDEX IF NOT EXISTS idx_attendances_client_id
    ON attendances(client_id);

  CREATE TABLE IF NOT EXISTS agenda_appointments (
    id TEXT PRIMARY KEY,
    professional TEXT NOT NULL CHECK(professional IN ('lais', 'duda')),
    source_attendance_id TEXT,
    joint_group_id TEXT,
    client_name TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    whatsapp_digits TEXT NOT NULL,
    procedure_name TEXT NOT NULL,
    appointment_date TEXT NOT NULL,
    appointment_time TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK(status IN ('confirmed', 'cancelled')) DEFAULT 'confirmed',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (source_attendance_id) REFERENCES attendances(id) ON DELETE SET NULL
  );

  ALTER TABLE agenda_appointments ADD COLUMN IF NOT EXISTS joint_group_id TEXT;

  CREATE UNIQUE INDEX IF NOT EXISTS idx_agenda_unique_slot
    ON agenda_appointments(professional, appointment_date, appointment_time)
    WHERE status = 'confirmed';

  DROP INDEX IF EXISTS idx_agenda_unique_source;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_agenda_unique_source_prof
    ON agenda_appointments(source_attendance_id, professional)
    WHERE source_attendance_id IS NOT NULL AND status = 'confirmed';

  CREATE INDEX IF NOT EXISTS idx_agenda_prof_date
    ON agenda_appointments(professional, appointment_date ASC, appointment_time ASC);

  CREATE TABLE IF NOT EXISTS return_requests (
    id TEXT PRIMARY KEY,
    source_attendance_id TEXT REFERENCES attendances(id) ON DELETE CASCADE,
    client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
    professional TEXT NOT NULL CHECK(professional IN ('lais', 'duda')),
    client_name TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    whatsapp_digits TEXT NOT NULL,
    service_date TEXT NOT NULL,
    return_option TEXT NOT NULL CHECK(return_option IN ('15_days', '20_days', '25_days', '30_days', 'custom_days', 'to_arrange', 'specific_date', 'no_schedule')),
    return_date TEXT,
    desired_time TEXT,
    source TEXT NOT NULL DEFAULT 'attendance_form',
    notes TEXT NOT NULL DEFAULT '',
    idempotency_key TEXT,
    procedures_json TEXT NOT NULL,
    is_joint INTEGER NOT NULL DEFAULT 0 CHECK(is_joint IN (0, 1)),
    joint_group_id TEXT,
    proposed_date TEXT,
    proposed_time TEXT,
    approved_by_professional INTEGER NOT NULL DEFAULT 0 CHECK(approved_by_professional IN (0, 1)),
    status TEXT NOT NULL CHECK(status IN ('waiting', 'pending_partner', 'confirmed')) DEFAULT 'waiting',
    appointment_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  ALTER TABLE return_requests ALTER COLUMN source_attendance_id DROP NOT NULL;
  ALTER TABLE return_requests DROP CONSTRAINT IF EXISTS return_requests_return_option_check;
  ALTER TABLE return_requests ADD CONSTRAINT return_requests_return_option_check
    CHECK(return_option IN ('15_days', '20_days', '25_days', '30_days', 'custom_days', 'to_arrange', 'specific_date', 'no_schedule'));
  ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS desired_time TEXT;
  ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'attendance_form';
  ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';
  ALTER TABLE return_requests ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

  DROP INDEX IF EXISTS idx_return_requests_source_prof;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_return_requests_source_prof
    ON return_requests(source_attendance_id, professional)
    WHERE source_attendance_id IS NOT NULL;

  CREATE UNIQUE INDEX IF NOT EXISTS idx_return_requests_idempotency_prof
    ON return_requests(idempotency_key, professional)
    WHERE idempotency_key IS NOT NULL;

  CREATE INDEX IF NOT EXISTS idx_return_requests_prof_status
    ON return_requests(professional, status, created_at DESC);

  CREATE INDEX IF NOT EXISTS idx_return_requests_joint_group
    ON return_requests(joint_group_id)
    WHERE joint_group_id IS NOT NULL;

  CREATE TABLE IF NOT EXISTS interested_leads (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    whatsapp_digits TEXT NOT NULL,
    interested_services_json TEXT NOT NULL,
    service_categories_json TEXT NOT NULL,
    accepts_promotions INTEGER NOT NULL CHECK(accepts_promotions IN (0, 1)),
    idempotency_key TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_interested_leads_idempotency
    ON interested_leads(idempotency_key)
    WHERE idempotency_key IS NOT NULL;

  CREATE INDEX IF NOT EXISTS idx_interested_leads_created
    ON interested_leads(created_at DESC);

  CREATE TABLE IF NOT EXISTS studio_notifications (
    id TEXT PRIMARY KEY,
    recipient TEXT NOT NULL CHECK(recipient IN ('lais', 'duda')),
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    related_return_request_id TEXT,
    related_appointment_id TEXT,
    joint_group_id TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
    created_at TEXT NOT NULL
  );

  ALTER TABLE studio_notifications ADD COLUMN IF NOT EXISTS related_appointment_id TEXT;
  ALTER TABLE studio_notifications ADD COLUMN IF NOT EXISTS metadata_json TEXT NOT NULL DEFAULT '{}';

  CREATE INDEX IF NOT EXISTS idx_studio_notifications_recipient
    ON studio_notifications(recipient, is_read, created_at DESC);

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    professional TEXT NOT NULL CHECK(professional IN ('lais', 'duda')),
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    device_label TEXT NOT NULL DEFAULT 'Dispositivo',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_success_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_push_subscriptions_prof
    ON push_subscriptions(professional);

  CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user
    ON push_subscriptions(user_id);

  CREATE TABLE IF NOT EXISTS work_catalog_photos (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL CHECK(category IN ('volume_brasileiro', 'volume_5d', 'fox_express', '5d_express', '6d_express')),
    caption TEXT NOT NULL DEFAULT '',
    mime_type TEXT NOT NULL CHECK(mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    file_size INTEGER NOT NULL CHECK(file_size > 0),
    image_data BYTEA NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_work_catalog_photos_cat_order
    ON work_catalog_photos(category, sort_order ASC, created_at ASC);

  CREATE TABLE IF NOT EXISTS lash_catalog_photos (
    id TEXT PRIMARY KEY,
    model TEXT NOT NULL CHECK(model IN ('volume_brasileiro', 'volume_brasileiro_express', 'volume_5d', 'volume_5d_express', 'volume_6d_express', 'fox')),
    caption TEXT NOT NULL DEFAULT '',
    mime_type TEXT NOT NULL CHECK(mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    file_size INTEGER NOT NULL CHECK(file_size > 0),
    image_data BYTEA NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_lash_catalog_photos_model_order
    ON lash_catalog_photos(model, sort_order ASC, created_at ASC);

  CREATE TABLE IF NOT EXISTS procedure_guides (
    id TEXT PRIMARY KEY CHECK(id IN ('aplicacao', 'cuidados', 'manutencao')),
    title TEXT NOT NULL,
    body_text TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS procedure_videos (
    id TEXT PRIMARY KEY,
    topic_id TEXT NOT NULL CHECK(topic_id IN ('aplicacao', 'cuidados', 'manutencao')),
    title TEXT NOT NULL DEFAULT '',
    source_type TEXT NOT NULL CHECK(source_type IN ('upload', 'external_url')),
    external_url TEXT,
    mime_type TEXT CHECK(mime_type IS NULL OR mime_type IN ('video/mp4', 'video/webm', 'video/quicktime')),
    file_size INTEGER NOT NULL DEFAULT 0,
    video_data BYTEA,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_procedure_videos_topic_order
    ON procedure_videos(topic_id, sort_order ASC, created_at ASC);

  CREATE TABLE IF NOT EXISTS studio_combos (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    price NUMERIC(12, 2) NOT NULL CHECK(price >= 0),
    active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1)),
    mime_type TEXT CHECK(mime_type IS NULL OR mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    file_size INTEGER NOT NULL DEFAULT 0,
    image_data BYTEA,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_studio_combos_order
    ON studio_combos(sort_order ASC, created_at ASC);
`;

interface DbUserRow {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  professional: Professional;
  password_hash: string;
  password_configured: number;
}

// ============================================================================
// IN-MEMORY FALLBACK STORE (used when DATABASE_URL / POSTGRES_URL is unset)
// ============================================================================
const memoryUsers = new Map<string, DbUserRow>([
  [
    'user_lais',
    {
      id: 'user_lais',
      username: 'lais',
      display_name: 'Laís',
      role: 'admin',
      professional: 'lais',
      password_hash: '',
      password_configured: 0,
    },
  ],
  [
    'user_duda',
    {
      id: 'user_duda',
      username: 'duda',
      display_name: 'Duda',
      role: 'professional',
      professional: 'duda',
      password_hash: '',
      password_configured: 0,
    },
  ],
]);

interface DbClientRow {
  id: string;
  name: string;
  normalized_name: string;
  whatsapp: string;
  whatsapp_digits: string;
  created_at: string;
  updated_at: string;
}

interface DbReturnRequestRow {
  id: string;
  source_attendance_id: string | null;
  client_id: string | null;
  professional: Professional;
  client_name: string;
  whatsapp: string;
  whatsapp_digits: string;
  service_date: string;
  return_option: ReturnOption;
  return_date: string | null;
  desired_time?: string | null;
  source?: 'attendance_form' | 'public_link';
  notes?: string | null;
  procedures_json: string;
  is_joint: number;
  joint_group_id: string | null;
  proposed_date: string | null;
  proposed_time: string | null;
  approved_by_professional: number;
  status: ReturnRequestStatus;
  appointment_id: string | null;
  created_at: string;
  updated_at: string;
}

interface MemoryPushSubscription {
  id: string;
  userId: string;
  professional: Professional;
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceLabel: string;
  createdAt: string;
  updatedAt: string;
  lastSuccessAt: string | null;
}

const memorySessions = new Map<
  string,
  { token: string; user_id: string; expires_at: string; created_at: string }
>();
const memoryClients = new Map<string, DbClientRow>();
const memoryAttendances = new Map<string, AttendanceRecord>();
const memoryAttendanceIdempotency = new Map<string, string>();
const memoryCommissionPayouts = new Map<string, DbCommissionPayoutRow>();
const memoryAgendaAppointments = new Map<string, AgendaAppointment>();
const memoryReturnRequests = new Map<string, ReturnRequest>();
const memoryPreBookingIdempotency = new Map<string, ReturnRequest[]>();
const memoryInterestedLeads = new Map<string, InterestedLead>();
const memoryInterestedIdempotency = new Map<string, InterestedLead>();
const memoryNotifications = new Map<string, StudioNotification>();
const memoryAppSettings = new Map<string, string>();
const memoryPushSubscriptions = new Map<string, MemoryPushSubscription>();

interface MemoryWorkCatalogPhoto {
  id: string;
  category: WorkCatalogCategoryId;
  caption: string;
  mimeType: WorkCatalogMimeType;
  fileSize: number;
  imageData: Buffer;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

const memoryCatalogPhotos = new Map<string, MemoryWorkCatalogPhoto>();

interface MemoryLashCatalogPhoto {
  id: string;
  model: LashCatalogModelId;
  caption: string;
  mimeType: WorkCatalogMimeType;
  fileSize: number;
  imageData: Buffer;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

const memoryLashPhotos = new Map<string, MemoryLashCatalogPhoto>();

const DEFAULT_PROCEDURE_GUIDES: Record<
  ProcedureTopicId,
  { title: string; bodyText: string }
> = {
  aplicacao: {
    title: 'Como é feita a aplicação?',
    bodyText:
      'Na extensão de cílios, cada fio ou fan sintético é cuidadosamente isolado e acoplado a um fio natural com técnica precisa, respeitando a saúde e o crescimento natural dos seus cílios.',
  },
  cuidados: {
    title: 'Cuidados em casa',
    bodyText:
      'Higienize seus cílios diariamente com shampoo neutro ou espuma própria para extensão de cílios, utilizando um pincel macio com movimentos delicados. Enxágue bem com água corrente, seque suavemente sem esfregar e penteie com a escovinha após secos.',
  },
  manutencao: {
    title: 'Como funciona a manutenção e por que ela é importante?',
    bodyText:
      'Com o ciclo natural de crescimento e renovação dos cílios, parte dos fios se solta ao longo das semanas. Na manutenção, realizamos a higienização, remoção dos fios crescidos e reposição para manter o volume e a beleza do olhar.\n\nO prazo ideal de retorno é de 15 a 20 dias. Quando houver poucos fios restantes ou ultrapassar o período de manutenção, é recomendada uma nova aplicação completa.',
  },
};

interface MemoryProcedureGuide {
  id: ProcedureTopicId;
  title: string;
  bodyText: string;
  updatedAt: string;
}

const memoryProcedureGuides = new Map<ProcedureTopicId, MemoryProcedureGuide>(
  (Object.keys(DEFAULT_PROCEDURE_GUIDES) as ProcedureTopicId[]).map((id) => [
    id,
    {
      id,
      title: DEFAULT_PROCEDURE_GUIDES[id].title,
      bodyText: DEFAULT_PROCEDURE_GUIDES[id].bodyText,
      updatedAt: new Date().toISOString(),
    },
  ]),
);

interface MemoryProcedureVideo {
  id: string;
  topicId: ProcedureTopicId;
  title: string;
  sourceType: 'upload' | 'external_url';
  externalUrl: string | null;
  mimeType: StudioVideoMimeType | null;
  fileSize: number;
  videoData: Buffer | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

const memoryProcedureVideos = new Map<string, MemoryProcedureVideo>();

interface MemoryStudioCombo {
  id: string;
  title: string;
  description: string;
  price: number;
  active: boolean;
  mimeType: WorkCatalogMimeType | null;
  fileSize: number;
  imageData: Buffer | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

const memoryStudioCombos = new Map<string, MemoryStudioCombo>();

export function normalizeClientName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

let initialization: Promise<void> | undefined;

export function initializeDatabase(): Promise<void> {
  if (!isDatabaseConfigured()) {
    return Promise.resolve();
  }
  initialization ??= prepareDatabase().catch((error) => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

async function prepareDatabase(): Promise<void> {
  const client = await getDatabase().connect();
  try {
    await client.query('BEGIN');
    // The transaction lock also works through Neon's transaction pooler.
    // It serializes schema creation across independent Vercel cold starts.
    await client.query('SELECT pg_advisory_xact_lock(20261119, 1)');
    await client.query(SCHEMA);
    const now = new Date().toISOString();
    for (const user of [
      ['user_lais', 'lais', 'Laís', 'admin', 'lais'],
      ['user_duda', 'duda', 'Duda', 'professional', 'duda'],
    ]) {
      await client.query(
        `INSERT INTO users
          (id, username, display_name, role, professional, password_hash, password_configured, created_at)
          VALUES ($1, $2, $3, $4, $5, '', 0, $6)
          ON CONFLICT (username) DO NOTHING`,
        [...user, now],
      );
    }

    // Backfill shared clients from any existing attendances without client_id.
    const unlinked = await client.query<{
      id: string;
      client_name: string;
      whatsapp: string;
      whatsapp_digits: string;
      created_at: string;
      updated_at: string;
    }>(
      'SELECT id, client_name, whatsapp, whatsapp_digits, created_at, updated_at FROM attendances WHERE client_id IS NULL ORDER BY created_at ASC',
    );
    for (const row of unlinked.rows) {
      const digits = normalizeWhatsAppDigits(
        row.whatsapp_digits || row.whatsapp,
      );
      const normName = normalizeClientName(row.client_name);
      if (!digits || !normName) continue;
      const formattedPhone = formatBrazilPhone(digits);
      const upserted = await client.query<{ id: string }>(
        `INSERT INTO clients (id, name, normalized_name, whatsapp, whatsapp_digits, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (whatsapp_digits, normalized_name)
         DO UPDATE SET updated_at = GREATEST(clients.updated_at, EXCLUDED.updated_at)
         RETURNING id`,
        [
          crypto.randomUUID(),
          row.client_name.trim(),
          normName,
          formattedPhone,
          digits,
          row.created_at,
          row.updated_at,
        ],
      );
      const clientId = upserted.rows[0]?.id;
      if (clientId) {
        await client.query(
          'UPDATE attendances SET client_id = $1, whatsapp_digits = $2, whatsapp = $3 WHERE id = $4',
          [clientId, digits, formattedPhone, row.id],
        );
      }
    }

    // Backfill return_requests from existing attendances that requested a return.
    const existingReturns = await client.query<{
      id: string;
      client_id: string | null;
      professional: Professional;
      client_name: string;
      whatsapp: string;
      whatsapp_digits: string;
      service_date: string;
      services_json: string;
      return_option: ReturnOption;
      return_date: string | null;
      return_status: ReturnStatus;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT a.id, a.client_id, a.professional, a.client_name, a.whatsapp, a.whatsapp_digits,
              a.service_date, a.services_json, a.return_option, a.return_date, a.return_status,
              a.created_at, a.updated_at
       FROM attendances a
       WHERE a.return_option <> 'no_schedule'
         AND NOT EXISTS (
           SELECT 1 FROM return_requests rr WHERE rr.source_attendance_id = a.id
         )`,
    );
    for (const row of existingReturns.rows) {
      let procNames: string[] = [];
      try {
        const parsed = JSON.parse(row.services_json) as ServiceItem[];
        procNames = parsed.map((s) => s.name);
      } catch {
        procNames = [];
      }
      const linkedAppt = await client.query<{
        id: string;
        appointment_date: string;
        appointment_time: string;
      }>(
        "SELECT id, appointment_date, appointment_time FROM agenda_appointments WHERE source_attendance_id = $1 AND professional = $2 AND status = 'confirmed' LIMIT 1",
        [row.id, row.professional],
      );
      const appt = linkedAppt.rows[0];
      const status: ReturnRequestStatus =
        row.return_status === 'confirmed' || appt ? 'confirmed' : 'waiting';
      await client.query(
        `INSERT INTO return_requests (
          id, source_attendance_id, client_id, professional, client_name, whatsapp, whatsapp_digits,
          service_date, return_option, return_date, procedures_json, is_joint, joint_group_id,
          proposed_date, proposed_time, approved_by_professional, status, appointment_id, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 0, NULL, $12, $13, $14, $15, $16, $17, $18)
        ON CONFLICT (source_attendance_id, professional) DO NOTHING`,
        [
          crypto.randomUUID(),
          row.id,
          row.client_id,
          row.professional,
          row.client_name,
          row.whatsapp,
          row.whatsapp_digits,
          row.service_date,
          row.return_option,
          row.return_date,
          JSON.stringify(procNames),
          appt ? appt.appointment_date : null,
          appt ? appt.appointment_time : null,
          status === 'confirmed' ? 1 : 0,
          status,
          appt ? appt.id : null,
          row.created_at,
          row.updated_at,
        ],
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function execute<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  args: Array<string | number | Buffer | null> = [],
  client?: PoolClient,
) {
  await initializeDatabase();
  return (client ?? getDatabase()).query<T>(sql, args);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function getSetupStatus(): Promise<SetupStatus> {
  if (!isDatabaseConfigured()) {
    const lais = Array.from(memoryUsers.values()).find(
      (r) => r.username === 'lais',
    );
    const duda = Array.from(memoryUsers.values()).find(
      (r) => r.username === 'duda',
    );
    return {
      laisConfigured: Boolean(lais && lais.password_configured === 1),
      dudaConfigured: Boolean(duda && duda.password_configured === 1),
    };
  }

  const rows = (
    await execute('SELECT username, password_configured FROM users', [])
  ).rows as unknown as Array<{ username: string; password_configured: number }>;

  const lais = rows.find((r) => r.username === 'lais');
  const duda = rows.find((r) => r.username === 'duda');

  return {
    laisConfigured: Boolean(lais && lais.password_configured === 1),
    dudaConfigured: Boolean(duda && duda.password_configured === 1),
  };
}

export async function findUserByUsername(
  username: string,
): Promise<DbUserRow | null> {
  if (!isDatabaseConfigured()) {
    const target = username.trim().toLowerCase();
    return (
      Array.from(memoryUsers.values()).find(
        (u) => u.username.toLowerCase() === target,
      ) ?? null
    );
  }

  const row = (
    await execute(
      'SELECT id, username, display_name, role, professional, password_hash, password_configured FROM users WHERE LOWER(username) = LOWER($1)',
      [username.trim()],
    )
  ).rows[0] as unknown as DbUserRow | undefined;
  return row ?? null;
}

export async function findUserById(userId: string): Promise<DbUserRow | null> {
  if (!isDatabaseConfigured()) {
    return memoryUsers.get(userId) ?? null;
  }

  const row = (
    await execute(
      'SELECT id, username, display_name, role, professional, password_hash, password_configured FROM users WHERE id = $1',
      [userId],
    )
  ).rows[0] as unknown as DbUserRow | undefined;
  return row ?? null;
}

export async function configureInitialPassword(
  userId: string,
  password: string,
): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    const user = memoryUsers.get(userId);
    if (!user || user.password_configured !== 0) return false;
    user.password_hash = hashPassword(password);
    user.password_configured = 1;
    return true;
  }

  const result = await execute(
    'UPDATE users SET password_hash = $1, password_configured = 1 WHERE id = $2 AND password_configured = 0',
    [hashPassword(password), userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function updateUserPassword(
  userId: string,
  newPassword: string,
): Promise<void> {
  if (!isDatabaseConfigured()) {
    const user = memoryUsers.get(userId);
    if (user) {
      user.password_hash = hashPassword(newPassword);
      user.password_configured = 1;
    }
    return;
  }

  await execute(
    'UPDATE users SET password_hash = $1, password_configured = 1 WHERE id = $2',
    [hashPassword(newPassword), userId],
  );
}

export async function resetUserPasswordSetup(username: 'duda'): Promise<void> {
  if (!isDatabaseConfigured()) {
    const row = await findUserByUsername(username);
    if (!row) return;
    row.password_hash = '';
    row.password_configured = 0;
    for (const [token, session] of memorySessions.entries()) {
      if (session.user_id === row.id) memorySessions.delete(token);
    }
    return;
  }

  const row = await findUserByUsername(username);
  if (!row) return;
  await execute(
    "UPDATE users SET password_hash = '', password_configured = 0 WHERE id = $1",
    [row.id],
  );
  await execute('DELETE FROM sessions WHERE user_id = $1', [row.id]);
}

export async function createSession(
  userId: string,
): Promise<{ token: string; expiresAt: string }> {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30);
  const expiresAt = expires.toISOString();

  if (!isDatabaseConfigured()) {
    memorySessions.set(token, {
      token,
      user_id: userId,
      expires_at: expiresAt,
      created_at: now.toISOString(),
    });
    return { token, expiresAt };
  }

  await execute(
    'INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES ($1, $2, $3, $4)',
    [token, userId, expiresAt, now.toISOString()],
  );

  return { token, expiresAt };
}

export async function getSessionUser(
  token: string | undefined,
): Promise<AuthUser | null> {
  if (!token) return null;

  if (!isDatabaseConfigured()) {
    const session = memorySessions.get(token);
    if (!session) return null;
    const user = memoryUsers.get(session.user_id);
    if (!user || user.password_configured !== 1) return null;
    if (new Date(session.expires_at).getTime() <= Date.now()) {
      memorySessions.delete(token);
      return null;
    }
    return {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
      professional: user.professional,
    };
  }

  const row = (
    await execute(
      `
      SELECT u.id, u.username, u.display_name, u.role, u.professional, u.password_configured, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = $1
      `,
      [token],
    )
  ).rows[0] as unknown as
    | (Omit<DbUserRow, 'password_hash'> & { expires_at: string })
    | undefined;

  if (!row || row.password_configured !== 1) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await execute('DELETE FROM sessions WHERE token = $1', [token]);
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    professional: row.professional,
  };
}

export async function deleteSession(token: string): Promise<void> {
  if (!isDatabaseConfigured()) {
    memorySessions.delete(token);
    return;
  }
  await execute('DELETE FROM sessions WHERE token = $1', [token]);
}

export async function deleteUserSessions(userId: string): Promise<void> {
  if (!isDatabaseConfigured()) {
    for (const [token, session] of memorySessions.entries()) {
      if (session.user_id === userId) {
        memorySessions.delete(token);
      }
    }
    return;
  }
  await execute('DELETE FROM sessions WHERE user_id = $1', [userId]);
}

export interface PublicRecognizedClient {
  id: string;
  name: string;
}

export async function lookupClientsByWhatsappDigits(
  rawWhatsappDigits: string,
): Promise<PublicRecognizedClient[]> {
  const digits = normalizeWhatsAppDigits(rawWhatsappDigits);
  if (digits.length < 10) return [];

  if (!isDatabaseConfigured()) {
    return Array.from(memoryClients.values())
      .filter((c) => c.whatsapp_digits === digits)
      .sort(
        (a, b) =>
          b.updated_at.localeCompare(a.updated_at) ||
          a.created_at.localeCompare(b.created_at),
      )
      .map((c) => ({ id: c.id, name: c.name }));
  }

  const { rows } = await execute<{ id: string; name: string }>(
    `SELECT id, name
     FROM clients
     WHERE whatsapp_digits = $1
     ORDER BY updated_at DESC, created_at ASC`,
    [digits],
  );
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

interface DbAttendanceRow {
  id: string;
  client_id?: string | null;
  professional: Professional;
  client_name: string;
  whatsapp: string;
  whatsapp_digits: string;
  service_date: string;
  services_json: string;
  additionals_json: string;
  extra_return_services_json?: string;
  total_paid: string | number;
  commission_rate: string | number;
  commission_amount: string | number;
  return_option: ReturnOption;
  return_days: number | null;
  return_date: string | null;
  preferred_times_json: string;
  return_status: ReturnStatus;
  created_at: string;
  updated_at: string;
}

export function mapAttendanceRow(row: DbAttendanceRow): AttendanceRecord {
  let services: ServiceItem[] = [];
  let additionals: string[] = [];
  let preferredTimes: string[] = [];
  let extraReturnServices: ExtraReturnService[] = [];

  try {
    services = JSON.parse(row.services_json) as ServiceItem[];
  } catch {
    services = [];
  }

  try {
    additionals = JSON.parse(row.additionals_json) as string[];
  } catch {
    additionals = [];
  }

  try {
    preferredTimes = JSON.parse(row.preferred_times_json) as string[];
  } catch {
    preferredTimes = [];
  }

  try {
    if (row.extra_return_services_json) {
      extraReturnServices = JSON.parse(
        row.extra_return_services_json,
      ) as ExtraReturnService[];
    }
  } catch {
    extraReturnServices = [];
  }

  return {
    id: row.id,
    clientId: row.client_id ?? null,
    professional: row.professional,
    clientName: row.client_name,
    whatsapp: row.whatsapp,
    whatsappDigits: row.whatsapp_digits,
    serviceDate: row.service_date,
    services,
    additionals,
    totalPaid: Number(row.total_paid),
    commissionRate: Number(row.commission_rate),
    commissionAmount: Number(row.commission_amount),
    returnOption: row.return_option,
    returnDays: row.return_days,
    returnDate: row.return_date,
    preferredTimes,
    returnStatus: row.return_status,
    extraReturnServices,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface InsertAttendanceInput {
  clientId?: string | null;
  professional: Professional;
  clientName: string;
  whatsapp: string;
  whatsappDigits: string;
  serviceDate: string;
  services: ServiceItem[];
  additionals: string[];
  extraReturnServices?: ExtraReturnService[];
  totalPaid: number;
  commissionRate: number;
  commissionAmount: number;
  returnOption: ReturnOption;
  returnDays: number | null;
  returnDate: string | null;
  preferredTimes: string[];
  returnStatus: ReturnStatus;
  idempotencyKey?: string | null;
  source?: 'attendance_form' | 'public_link';
}

function buildGroupedReturnProcedures(
  primaryProfessional: Professional,
  primaryServices: ServiceItem[],
  extraServices: ExtraReturnService[],
): { lais: string[]; duda: string[] } {
  const byProf: { lais: string[]; duda: string[] } = { lais: [], duda: [] };
  const addUnique = (prof: Professional, name: string) => {
    if (!byProf[prof].includes(name)) {
      byProf[prof].push(name);
    }
  };
  for (const svc of primaryServices) {
    addUnique(primaryProfessional, svc.name);
  }
  for (const extra of extraServices) {
    addUnique(extra.professional, extra.name);
  }
  return byProf;
}

type NotificationMetadataPayload = {
  requestTypeLabel?: string;
  clientName?: string;
  procedures?: string[];
  desiredDate?: string | null;
  desiredTime?: string | null;
  isJoint?: boolean;
  targetTab?: 'appointments' | 'agenda';
  targetDate?: string | null;
  targetProfessional?: Professional | null;
};

type CreateNotificationInput = Omit<StudioNotification, 'id' | 'read' | 'createdAt'> & {
  createdAt?: string;
};

function buildNotificationMetadata(input: CreateNotificationInput): NotificationMetadataPayload {
  return {
    requestTypeLabel: input.requestTypeLabel,
    clientName: input.clientName,
    procedures: input.procedures,
    desiredDate: input.desiredDate ?? null,
    desiredTime: input.desiredTime ?? null,
    isJoint: Boolean(input.isJoint),
    targetTab: input.targetTab ?? 'appointments',
    targetDate: input.targetDate ?? null,
    targetProfessional: input.targetProfessional ?? input.recipient,
  };
}

function addMemoryNotification(input: CreateNotificationInput): StudioNotification {
  const item: StudioNotification = {
    id: crypto.randomUUID(),
    recipient: input.recipient,
    type: input.type,
    title: input.title,
    message: input.message,
    requestTypeLabel: input.requestTypeLabel,
    clientName: input.clientName,
    procedures: input.procedures,
    desiredDate: input.desiredDate ?? null,
    desiredTime: input.desiredTime ?? null,
    isJoint: Boolean(input.isJoint),
    relatedReturnRequestId: input.relatedReturnRequestId,
    relatedAppointmentId: input.relatedAppointmentId ?? null,
    jointGroupId: input.jointGroupId,
    targetTab: input.targetTab ?? 'appointments',
    targetDate: input.targetDate ?? null,
    targetProfessional: input.targetProfessional ?? input.recipient,
    read: false,
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
  memoryNotifications.set(item.id, item);
  publishNotificationEvent(item);
  return item;
}

async function insertDbNotification(
  client: PoolClient,
  input: CreateNotificationInput,
  pendingPublish?: StudioNotification[],
): Promise<StudioNotification> {
  const id = crypto.randomUUID();
  const createdAt = input.createdAt ?? new Date().toISOString();
  const metadata = buildNotificationMetadata(input);
  await execute(
    `INSERT INTO studio_notifications (
      id, recipient, type, title, message, related_return_request_id, related_appointment_id,
      joint_group_id, metadata_json, is_read, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10)`,
    [
      id,
      input.recipient,
      input.type,
      input.title,
      input.message,
      input.relatedReturnRequestId,
      input.relatedAppointmentId ?? null,
      input.jointGroupId,
      JSON.stringify(metadata),
      createdAt,
    ],
    client,
  );
  const created: StudioNotification = {
    id,
    recipient: input.recipient,
    type: input.type,
    title: input.title,
    message: input.message,
    ...metadata,
    relatedReturnRequestId: input.relatedReturnRequestId,
    relatedAppointmentId: input.relatedAppointmentId ?? null,
    jointGroupId: input.jointGroupId,
    read: false,
    createdAt,
  };
  if (pendingPublish) {
    pendingPublish.push(created);
  }
  return created;
}

export async function createAndPublishStudioNotification(
  input: CreateNotificationInput,
): Promise<StudioNotification> {
  if (!isDatabaseConfigured()) {
    return addMemoryNotification(input);
  }
  const id = crypto.randomUUID();
  const createdAt = input.createdAt ?? new Date().toISOString();
  const metadata = buildNotificationMetadata(input);
  await execute(
    `INSERT INTO studio_notifications (
      id, recipient, type, title, message, related_return_request_id, related_appointment_id,
      joint_group_id, metadata_json, is_read, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10)`,
    [
      id,
      input.recipient,
      input.type,
      input.title,
      input.message,
      input.relatedReturnRequestId,
      input.relatedAppointmentId ?? null,
      input.jointGroupId,
      JSON.stringify(metadata),
      createdAt,
    ],
  );
  const created: StudioNotification = {
    id,
    recipient: input.recipient,
    type: input.type,
    title: input.title,
    message: input.message,
    ...metadata,
    relatedReturnRequestId: input.relatedReturnRequestId,
    relatedAppointmentId: input.relatedAppointmentId ?? null,
    jointGroupId: input.jointGroupId,
    read: false,
    createdAt,
  };
  publishNotificationEvent(created);
  return created;
}

export async function insertAttendance(
  input: InsertAttendanceInput,
): Promise<AttendanceRecord> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const idempotencyKey = input.idempotencyKey?.trim() || null;
  const normalizedDigits = normalizeWhatsAppDigits(input.whatsappDigits);
  const formattedWhatsapp = formatBrazilPhone(normalizedDigits);
  const cleanedName = input.clientName.trim().replace(/\s+/g, ' ');
  const normName = normalizeClientName(cleanedName);
  const extraReturnServices = input.extraReturnServices ?? [];

  if (!isDatabaseConfigured()) {
    if (idempotencyKey) {
      const existingId = memoryAttendanceIdempotency.get(idempotencyKey);
      const existing = existingId ? memoryAttendances.get(existingId) : undefined;
      if (existing) {
        return existing;
      }
    }

    let resolvedClient: DbClientRow | undefined;
    if (input.clientId) {
      const candidate = memoryClients.get(input.clientId);
      if (candidate && candidate.whatsapp_digits === normalizedDigits) {
        resolvedClient = candidate;
        candidate.updated_at = now;
      }
    }
    if (!resolvedClient) {
      resolvedClient = Array.from(memoryClients.values()).find(
        (c) =>
          c.whatsapp_digits === normalizedDigits &&
          c.normalized_name === normName,
      );
      if (resolvedClient) {
        resolvedClient.updated_at = now;
        resolvedClient.whatsapp = formattedWhatsapp;
      } else {
        resolvedClient = {
          id: crypto.randomUUID(),
          name: cleanedName,
          normalized_name: normName,
          whatsapp: formattedWhatsapp,
          whatsapp_digits: normalizedDigits,
          created_at: now,
          updated_at: now,
        };
        memoryClients.set(resolvedClient.id, resolvedClient);
      }
    }

    const record: AttendanceRecord = {
      id,
      clientId: resolvedClient.id,
      professional: input.professional,
      clientName: resolvedClient.name,
      whatsapp: formattedWhatsapp,
      whatsappDigits: normalizedDigits,
      serviceDate: input.serviceDate,
      services: input.services,
      additionals: input.additionals,
      totalPaid: input.totalPaid,
      commissionRate: input.commissionRate,
      commissionAmount: input.commissionAmount,
      returnOption: input.returnOption,
      returnDays: input.returnDays,
      returnDate: input.returnDate,
      preferredTimes: input.preferredTimes,
      returnStatus: input.returnStatus,
      extraReturnServices,
      createdAt: now,
      updatedAt: now,
    };
    memoryAttendances.set(id, record);
    if (idempotencyKey) {
      memoryAttendanceIdempotency.set(idempotencyKey, id);
    }

    if (
      input.returnOption !== 'no_schedule' &&
      (input.returnOption !== 'custom_days' || extraReturnServices.length > 0)
    ) {
      const grouped = buildGroupedReturnProcedures(
        input.professional,
        input.services,
        extraReturnServices,
      );
      const otherProf: Professional =
        input.professional === 'lais' ? 'duda' : 'lais';
      const hasOther = grouped[otherProf].length > 0;
      const jointGroupId = hasOther ? crypto.randomUUID() : null;
      const targetProfs: Professional[] = hasOther
        ? [input.professional, otherProf]
        : [input.professional];
      const preferredSummary = formatPreferredScheduleSummary(
        input.preferredTimes,
      );

      for (const prof of targetProfs) {
        const reqId = crypto.randomUUID();
        const reqItem: ReturnRequest = {
          id: reqId,
          sourceAttendanceId: id,
          clientId: resolvedClient.id,
          professional: prof,
          clientName: resolvedClient.name,
          whatsapp: formattedWhatsapp,
          whatsappDigits: normalizedDigits,
          serviceDate: input.serviceDate,
          returnOption: input.returnOption,
          returnDate: input.returnDate,
          desiredTime: preferredSummary,
          source: input.source ?? 'attendance_form',
          notes: '',
          procedures: grouped[prof],
          isJoint: hasOther,
          jointGroupId,
          proposedDate: null,
          proposedTime: null,
          approvedByProfessional: false,
          status: 'waiting',
          appointmentId: null,
          partner: null,
          createdAt: now,
          updatedAt: now,
        };
        memoryReturnRequests.set(reqId, reqItem);

        const dateLabel = input.returnDate
          ? ` para ${formatDateBR(input.returnDate)}`
          : '';
        const isPublicLink = input.source === 'public_link';
        const notifType: StudioNotificationType = hasOther
          ? 'joint_request'
          : isPublicLink
            ? 'public_pre_booking'
            : 'return_request';
        const requestTypeLabel = hasOther
          ? isPublicLink
            ? 'Pré-agendamento conjunto (link público)'
            : 'Novo agendamento conjunto'
          : isPublicLink
            ? 'Novo pré-agendamento (link público)'
            : 'Nova solicitação de retorno';
        addMemoryNotification({
          recipient: prof,
          type: notifType,
          title: hasOther
            ? `Novo agendamento conjunto · ${resolvedClient.name}`
            : isPublicLink
              ? `Novo pré-agendamento · ${resolvedClient.name}`
              : `Nova solicitação de retorno · ${resolvedClient.name}`,
          message: hasOther
            ? `${resolvedClient.name} solicitou retorno conjunto (Laís + Duda)${dateLabel}: ${grouped[prof].join(', ')}.`
            : `${resolvedClient.name} solicitou retorno${dateLabel}: ${grouped[prof].join(', ')}.`,
          requestTypeLabel,
          clientName: resolvedClient.name,
          procedures: grouped[prof],
          desiredDate: input.returnDate,
          desiredTime: preferredSummary,
          isJoint: hasOther,
          relatedReturnRequestId: reqId,
          jointGroupId,
          targetTab: 'appointments',
          targetProfessional: prof,
          createdAt: now,
        });
      }
    }

    return record;
  }

  const pendingNotifications: StudioNotification[] = [];
  const savedRecord = await withTransaction(async (client) => {
    if (idempotencyKey) {
      const existingByKey = await execute<DbAttendanceRow>(
        'SELECT * FROM attendances WHERE idempotency_key = $1',
        [idempotencyKey],
        client,
      );
      if (existingByKey.rows[0]) {
        return mapAttendanceRow(existingByKey.rows[0]);
      }
    }

    let resolvedClientId: string | null = null;
    let resolvedClientName = cleanedName;

    if (input.clientId) {
      const existingClient = await execute<{
        id: string;
        name: string;
        whatsapp_digits: string;
      }>(
        'SELECT id, name, whatsapp_digits FROM clients WHERE id = $1',
        [input.clientId],
        client,
      );
      const found = existingClient.rows[0];
      if (found && found.whatsapp_digits === normalizedDigits) {
        resolvedClientId = found.id;
        resolvedClientName = found.name;
        await execute(
          'UPDATE clients SET updated_at = $1, whatsapp = $2 WHERE id = $3',
          [now, formattedWhatsapp, found.id],
          client,
        );
      }
    }

    if (!resolvedClientId) {
      const upsertedClient = await execute<{ id: string; name: string }>(
        `INSERT INTO clients (
          id, name, normalized_name, whatsapp, whatsapp_digits, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $6)
        ON CONFLICT (whatsapp_digits, normalized_name)
        DO UPDATE SET updated_at = EXCLUDED.updated_at, whatsapp = EXCLUDED.whatsapp
        RETURNING id, name`,
        [
          crypto.randomUUID(),
          cleanedName,
          normName,
          formattedWhatsapp,
          normalizedDigits,
          now,
        ],
        client,
      );
      resolvedClientId = upsertedClient.rows[0].id;
      resolvedClientName = upsertedClient.rows[0].name;
    }

    const inserted = await execute<DbAttendanceRow>(
      `
      INSERT INTO attendances (
        id, client_id, professional, client_name, whatsapp, whatsapp_digits,
        service_date, services_json, additionals_json, extra_return_services_json, total_paid,
        commission_rate, commission_amount, return_option, return_days,
        return_date, preferred_times_json, return_status, idempotency_key, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
      ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
      RETURNING *
      `,
      [
        id,
        resolvedClientId,
        input.professional,
        resolvedClientName,
        formattedWhatsapp,
        normalizedDigits,
        input.serviceDate,
        JSON.stringify(input.services),
        JSON.stringify(input.additionals),
        JSON.stringify(extraReturnServices),
        input.totalPaid,
        input.commissionRate,
        input.commissionAmount,
        input.returnOption,
        input.returnDays,
        input.returnDate,
        JSON.stringify(input.preferredTimes),
        input.returnStatus,
        idempotencyKey,
        now,
        now,
      ],
      client,
    );

    let savedRecord: AttendanceRecord;
    if (inserted.rows[0]) {
      savedRecord = mapAttendanceRow(inserted.rows[0]);
    } else {
      if (idempotencyKey) {
        const existing = (
          await execute<DbAttendanceRow>(
            'SELECT * FROM attendances WHERE idempotency_key = $1',
            [idempotencyKey],
            client,
          )
        ).rows[0];
        if (existing) {
          return mapAttendanceRow(existing);
        }
      }
      const created = (
        await execute<DbAttendanceRow>(
          'SELECT * FROM attendances WHERE id = $1',
          [id],
          client,
        )
      ).rows[0];
      savedRecord = mapAttendanceRow(created);
    }

    if (
      input.returnOption !== 'no_schedule' &&
      (input.returnOption !== 'custom_days' || extraReturnServices.length > 0)
    ) {
      const grouped = buildGroupedReturnProcedures(
        input.professional,
        input.services,
        extraReturnServices,
      );
      const otherProf: Professional =
        input.professional === 'lais' ? 'duda' : 'lais';
      const hasOther = grouped[otherProf].length > 0;
      const jointGroupId = hasOther ? crypto.randomUUID() : null;
      const targetProfs: Professional[] = hasOther
        ? [input.professional, otherProf]
        : [input.professional];
      const preferredSummary = formatPreferredScheduleSummary(
        input.preferredTimes,
      );

      for (const prof of targetProfs) {
        const reqId = crypto.randomUUID();
        await execute(
          `INSERT INTO return_requests (
            id, source_attendance_id, client_id, professional, client_name, whatsapp, whatsapp_digits,
            service_date, return_option, return_date, desired_time, source, notes, procedures_json, is_joint, joint_group_id,
            proposed_date, proposed_time, approved_by_professional, status, appointment_id, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, '', $13, $14, $15, NULL, NULL, 0, 'waiting', NULL, $16, $16)
          ON CONFLICT (source_attendance_id, professional) WHERE source_attendance_id IS NOT NULL DO NOTHING`,
          [
            reqId,
            savedRecord.id,
            resolvedClientId,
            prof,
            resolvedClientName,
            formattedWhatsapp,
            normalizedDigits,
            input.serviceDate,
            input.returnOption,
            input.returnDate,
            preferredSummary,
            input.source ?? 'attendance_form',
            JSON.stringify(grouped[prof]),
            hasOther ? 1 : 0,
            jointGroupId,
            now,
          ],
          client,
        );

        const dateLabel = input.returnDate
          ? ` para ${formatDateBR(input.returnDate)}`
          : '';
        const isPublicLink = input.source === 'public_link';
        const notifType: StudioNotificationType = hasOther
          ? 'joint_request'
          : isPublicLink
            ? 'public_pre_booking'
            : 'return_request';
        const requestTypeLabel = hasOther
          ? isPublicLink
            ? 'Pré-agendamento conjunto (link público)'
            : 'Novo agendamento conjunto'
          : isPublicLink
            ? 'Novo pré-agendamento (link público)'
            : 'Nova solicitação de retorno';
        await insertDbNotification(
          client,
          {
            recipient: prof,
            type: notifType,
            title: hasOther
              ? `Novo agendamento conjunto · ${resolvedClientName}`
              : isPublicLink
                ? `Novo pré-agendamento · ${resolvedClientName}`
                : `Nova solicitação de retorno · ${resolvedClientName}`,
            message: hasOther
              ? `${resolvedClientName} solicitou retorno conjunto (Laís + Duda)${dateLabel}: ${grouped[prof].join(', ')}.`
              : `${resolvedClientName} solicitou retorno${dateLabel}: ${grouped[prof].join(', ')}.`,
            requestTypeLabel,
            clientName: resolvedClientName,
            procedures: grouped[prof],
            desiredDate: input.returnDate,
            desiredTime: preferredSummary,
            isJoint: hasOther,
            relatedReturnRequestId: reqId,
            jointGroupId,
            targetTab: 'appointments',
            targetProfessional: prof,
            createdAt: now,
          },
          pendingNotifications,
        );
      }
    }

    return savedRecord;
  });
  for (const notif of pendingNotifications) {
    publishNotificationEvent(notif);
  }
  return savedRecord;
}

export interface AttendanceQueryFilters {
  professional?: Professional;
  startDate?: string;
  endDate?: string;
  serviceId?: string;
  search?: string;
  returnStatus?: ReturnStatus;
  onlyReturns?: boolean;
}

export async function queryAttendances(
  filters: AttendanceQueryFilters,
): Promise<AttendanceRecord[]> {
  let records: AttendanceRecord[];

  if (!isDatabaseConfigured()) {
    records = Array.from(memoryAttendances.values())
      .filter((rec) => {
        if (filters.professional && rec.professional !== filters.professional)
          return false;
        if (filters.startDate && rec.serviceDate < filters.startDate)
          return false;
        if (filters.endDate && rec.serviceDate > filters.endDate) return false;
        if (filters.returnStatus && rec.returnStatus !== filters.returnStatus)
          return false;
        if (filters.onlyReturns && rec.returnOption === 'no_schedule')
          return false;
        return true;
      })
      .sort(
        (a, b) =>
          b.serviceDate.localeCompare(a.serviceDate) ||
          b.createdAt.localeCompare(a.createdAt),
      );
  } else {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filters.professional) {
      params.push(filters.professional);
      clauses.push(`professional = $${params.length}`);
    }

    if (filters.startDate) {
      params.push(filters.startDate);
      clauses.push(`service_date >= $${params.length}`);
    }

    if (filters.endDate) {
      params.push(filters.endDate);
      clauses.push(`service_date <= $${params.length}`);
    }

    if (filters.returnStatus) {
      params.push(filters.returnStatus);
      clauses.push(`return_status = $${params.length}`);
    }

    if (filters.onlyReturns) {
      clauses.push("return_option != 'no_schedule'");
    }

    const whereClause =
      clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const sql = `
      SELECT * FROM attendances
      ${whereClause}
      ORDER BY service_date DESC, created_at DESC
    `;

    const rows = (await execute(sql, [...params]))
      .rows as unknown as DbAttendanceRow[];
    records = rows.map(mapAttendanceRow);
  }

  if (filters.serviceId && filters.serviceId !== 'all') {
    records = records.filter((rec) =>
      rec.services.some(
        (svc) => svc.id === filters.serviceId || svc.name === filters.serviceId,
      ),
    );
  }

  if (filters.search && filters.search.trim().length > 0) {
    const q = filters.search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    records = records.filter((rec) => {
      const nameMatch = rec.clientName.toLowerCase().includes(q);
      const phoneMatch =
        qDigits.length > 0 && rec.whatsappDigits.includes(qDigits);
      const rawPhoneMatch = rec.whatsapp.toLowerCase().includes(q);
      return nameMatch || phoneMatch || rawPhoneMatch;
    });
  }

  return records;
}

export async function getAttendanceById(
  id: string,
): Promise<AttendanceRecord | null> {
  if (!isDatabaseConfigured()) {
    return memoryAttendances.get(id) ?? null;
  }
  const row = (await execute('SELECT * FROM attendances WHERE id = $1', [id]))
    .rows[0] as unknown as DbAttendanceRow | undefined;
  return row ? mapAttendanceRow(row) : null;
}

export async function updateAttendanceReturnStatus(
  id: string,
  status: 'waiting' | 'confirmed',
): Promise<AttendanceRecord | null> {
  const now = new Date().toISOString();
  if (!isDatabaseConfigured()) {
    const existing = memoryAttendances.get(id);
    if (!existing) return null;
    const updated = { ...existing, returnStatus: status, updatedAt: now };
    memoryAttendances.set(id, updated);
    return updated;
  }
  await execute(
    'UPDATE attendances SET return_status = $1, updated_at = $2 WHERE id = $3',
    [status, now, id],
  );
  return await getAttendanceById(id);
}

export async function deleteAttendanceById(id: string): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    const deleted = memoryAttendances.delete(id);
    if (deleted) {
      for (const [apptId, appt] of memoryAgendaAppointments.entries()) {
        if (appt.sourceAttendanceId === id) {
          memoryAgendaAppointments.set(apptId, {
            ...appt,
            sourceAttendanceId: null,
          });
        }
      }
    }
    return deleted;
  }
  const info = await execute('DELETE FROM attendances WHERE id = $1', [id]);
  return (info.rowCount ?? 0) > 0;
}

export interface DbCommissionPayoutRow {
  payout_date: string;
  status: PayoutStatus;
  paid_at: string | null;
  updated_by: string | null;
  updated_at: string;
}

export async function getAllCommissionPayoutsMap(): Promise<
  Map<string, DbCommissionPayoutRow>
> {
  if (!isDatabaseConfigured()) {
    return new Map(memoryCommissionPayouts);
  }
  const rows = (await execute('SELECT * FROM commission_payouts', []))
    .rows as unknown as DbCommissionPayoutRow[];
  const map = new Map<string, DbCommissionPayoutRow>();
  for (const row of rows) {
    map.set(row.payout_date, row);
  }
  return map;
}

export async function getCommissionPayoutByDate(
  date: string,
): Promise<DbCommissionPayoutRow | null> {
  if (!isDatabaseConfigured()) {
    return memoryCommissionPayouts.get(date) ?? null;
  }
  const row = (
    await execute('SELECT * FROM commission_payouts WHERE payout_date = $1', [
      date,
    ])
  ).rows[0] as unknown as DbCommissionPayoutRow | undefined;
  return row ?? null;
}

export async function upsertCommissionPayoutStatus(
  date: string,
  status: PayoutStatus,
  updatedBy: string,
): Promise<DbCommissionPayoutRow> {
  const now = new Date().toISOString();
  const paidAt = status === 'paid' ? now : null;

  if (!isDatabaseConfigured()) {
    const row: DbCommissionPayoutRow = {
      payout_date: date,
      status,
      paid_at: paidAt,
      updated_by: updatedBy,
      updated_at: now,
    };
    memoryCommissionPayouts.set(date, row);
    return row;
  }

  await execute(
    `
    INSERT INTO commission_payouts (payout_date, status, paid_at, updated_by, updated_at)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT(payout_date) DO UPDATE SET
      status = excluded.status,
      paid_at = excluded.paid_at,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at
    `,
    [date, status, paidAt, updatedBy, now],
  );

  return (await getCommissionPayoutByDate(date))!;
}

// Agenda operations share the same PostgreSQL client throughout each transaction.
async function withTransaction<T>(
  action: (client: PoolClient) => Promise<T>,
): Promise<T> {
  await initializeDatabase();
  const client = await getDatabase().connect();
  try {
    await client.query('BEGIN');
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

interface DbAgendaRow {
  id: string;
  professional: Professional;
  source_attendance_id: string | null;
  joint_group_id?: string | null;
  client_name: string;
  whatsapp: string;
  whatsapp_digits: string;
  procedure_name: string;
  appointment_date: string;
  appointment_time: string;
  notes: string;
  status: AgendaAppointmentStatus;
  created_at: string;
  updated_at: string;
}

function mapAgendaRow(row: DbAgendaRow): AgendaAppointment {
  return {
    id: row.id,
    professional: row.professional,
    sourceAttendanceId: row.source_attendance_id,
    jointGroupId: row.joint_group_id ?? null,
    clientName: row.client_name,
    whatsapp: row.whatsapp,
    whatsappDigits: row.whatsapp_digits,
    procedureName: row.procedure_name,
    appointmentDate: row.appointment_date,
    appointmentTime: row.appointment_time,
    notes: row.notes,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listAgendaAppointments(options: {
  professional: Professional;
  startDate?: string;
  endDate?: string;
  includeCancelled?: boolean;
}): Promise<AgendaAppointment[]> {
  if (!isDatabaseConfigured()) {
    return Array.from(memoryAgendaAppointments.values())
      .filter((appt) => {
        if (appt.professional !== options.professional) return false;
        if (!options.includeCancelled && appt.status !== 'confirmed')
          return false;
        if (options.startDate && appt.appointmentDate < options.startDate)
          return false;
        if (options.endDate && appt.appointmentDate > options.endDate)
          return false;
        return true;
      })
      .sort(
        (a, b) =>
          a.appointmentDate.localeCompare(b.appointmentDate) ||
          a.appointmentTime.localeCompare(b.appointmentTime) ||
          a.createdAt.localeCompare(b.createdAt),
      );
  }

  const clauses = ['professional = $1'];
  const params = [options.professional] as string[];
  if (!options.includeCancelled) clauses.push("status = 'confirmed'");
  if (options.startDate) {
    params.push(options.startDate);
    clauses.push(`appointment_date >= $${params.length}`);
  }
  if (options.endDate) {
    params.push(options.endDate);
    clauses.push(`appointment_date <= $${params.length}`);
  }
  const { rows } = await execute<DbAgendaRow>(
    `
    SELECT * FROM agenda_appointments
    WHERE ${clauses.join(' AND ')}
    ORDER BY appointment_date ASC, appointment_time ASC, created_at ASC
  `,
    params,
  );
  return rows.map(mapAgendaRow);
}

export async function getAgendaAppointmentById(
  id: string,
  client?: PoolClient,
): Promise<AgendaAppointment | null> {
  if (!isDatabaseConfigured()) {
    return memoryAgendaAppointments.get(id) ?? null;
  }
  const { rows } = await execute<DbAgendaRow>(
    'SELECT * FROM agenda_appointments WHERE id = $1',
    [id],
    client,
  );
  return rows[0] ? mapAgendaRow(rows[0]) : null;
}

export async function findConfirmedSlotOwner(
  professional: Professional,
  appointmentDate: string,
  appointmentTime: string,
  excludeId?: string,
  client?: PoolClient,
): Promise<AgendaAppointment | null> {
  if (!isDatabaseConfigured()) {
    return (
      Array.from(memoryAgendaAppointments.values()).find(
        (appt) =>
          appt.professional === professional &&
          appt.appointmentDate === appointmentDate &&
          appt.appointmentTime === appointmentTime &&
          appt.status === 'confirmed' &&
          (!excludeId || appt.id !== excludeId),
      ) ?? null
    );
  }

  const { rows } = await execute<DbAgendaRow>(
    `
    SELECT * FROM agenda_appointments
    WHERE professional = $1 AND appointment_date = $2 AND appointment_time = $3
      AND status = 'confirmed' AND ($4::text IS NULL OR id <> $4)
  `,
    [professional, appointmentDate, appointmentTime, excludeId ?? null],
    client,
  );
  return rows[0] ? mapAgendaRow(rows[0]) : null;
}

export interface CreateAgendaInput {
  professional: Professional;
  sourceAttendanceId?: string | null;
  jointGroupId?: string | null;
  clientName: string;
  whatsapp: string;
  whatsappDigits: string;
  procedureName: string;
  appointmentDate: string;
  appointmentTime: string;
  notes: string;
}

export async function createAgendaAppointment(
  input: CreateAgendaInput,
  client?: PoolClient,
): Promise<AgendaAppointment> {
  const now = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    const appt: AgendaAppointment = {
      id: crypto.randomUUID(),
      professional: input.professional,
      sourceAttendanceId: input.sourceAttendanceId ?? null,
      jointGroupId: input.jointGroupId ?? null,
      clientName: input.clientName,
      whatsapp: input.whatsapp,
      whatsappDigits: input.whatsappDigits,
      procedureName: input.procedureName,
      appointmentDate: input.appointmentDate,
      appointmentTime: input.appointmentTime,
      notes: input.notes,
      status: 'confirmed',
      createdAt: now,
      updatedAt: now,
    };
    memoryAgendaAppointments.set(appt.id, appt);
    return appt;
  }

  const { rows } = await execute<DbAgendaRow>(
    `
    INSERT INTO agenda_appointments (
      id, professional, source_attendance_id, joint_group_id, client_name, whatsapp, whatsapp_digits,
      procedure_name, appointment_date, appointment_time, notes, status, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'confirmed', $12, $12)
    RETURNING *
  `,
    [
      crypto.randomUUID(),
      input.professional,
      input.sourceAttendanceId ?? null,
      input.jointGroupId ?? null,
      input.clientName,
      input.whatsapp,
      input.whatsappDigits,
      input.procedureName,
      input.appointmentDate,
      input.appointmentTime,
      input.notes,
      now,
    ],
    client,
  );
  return mapAgendaRow(rows[0]);
}

export async function confirmAttendanceReturnToAgenda(input: {
  attendanceId: string;
  expectedProfessional?: Professional;
  actorProfessional?: Professional;
  appointmentDate: string;
  appointmentTime: string;
  procedureName: string;
  notes?: string;
}): Promise<{ appointment: AgendaAppointment; attendance: AttendanceRecord }> {
  if (!isDatabaseConfigured()) {
    const source = memoryAttendances.get(input.attendanceId);
    if (!source) {
      throw new Error('NOT_FOUND:Solicitação de retorno não encontrada.');
    }
    if (
      input.expectedProfessional &&
      source.professional !== input.expectedProfessional
    ) {
      throw new Error(
        'FORBIDDEN:Você só pode adicionar à agenda os retornos das suas próprias clientes.',
      );
    }
    if (source.returnOption === 'no_schedule') {
      throw new Error(
        'BAD_REQUEST:Este atendimento não possui solicitação de retorno.',
      );
    }
    const alreadyBooked = Array.from(memoryAgendaAppointments.values()).some(
      (a) =>
        a.sourceAttendanceId === source.id &&
        a.professional === source.professional &&
        a.status === 'confirmed',
    );
    if (alreadyBooked) {
      throw new Error(
        'CONFLICT:Esta solicitação já foi confirmada e adicionada à agenda.',
      );
    }
    const owner = await findConfirmedSlotOwner(
      source.professional,
      input.appointmentDate,
      input.appointmentTime,
    );
    if (owner) {
      throw new Error(
        `CONFLICT:Já existe um agendamento confirmado para ${owner.clientName} neste dia e horário (${input.appointmentTime}).`,
      );
    }
    const now = new Date().toISOString();
    const appointment = await createAgendaAppointment({
      professional: source.professional,
      sourceAttendanceId: source.id,
      clientName: source.clientName,
      whatsapp: source.whatsapp,
      whatsappDigits: source.whatsappDigits,
      procedureName: input.procedureName.trim(),
      appointmentDate: input.appointmentDate,
      appointmentTime: input.appointmentTime,
      notes: input.notes?.trim() ?? '',
    });
    const updatedAttendance: AttendanceRecord = {
      ...source,
      returnStatus: 'confirmed',
      updatedAt: now,
    };
    memoryAttendances.set(source.id, updatedAttendance);

    let matchedReqId: string | null = null;
    for (const [reqId, rr] of memoryReturnRequests.entries()) {
      if (
        rr.sourceAttendanceId === source.id &&
        rr.professional === source.professional
      ) {
        matchedReqId = reqId;
        memoryReturnRequests.set(reqId, {
          ...rr,
          proposedDate: input.appointmentDate,
          proposedTime: input.appointmentTime,
          approvedByProfessional: true,
          status: 'confirmed',
          appointmentId: appointment.id,
          updatedAt: now,
        });
      }
    }

    if (input.actorProfessional && input.actorProfessional !== source.professional) {
      addMemoryNotification({
        recipient: source.professional,
        type: 'appointment_updated',
        title: `Retorno confirmado na agenda · ${source.clientName}`,
        message: `${source.clientName} foi confirmada na agenda para ${formatDateBR(input.appointmentDate)} às ${input.appointmentTime}: ${input.procedureName.trim()}.`,
        requestTypeLabel: 'Retorno confirmado na agenda',
        clientName: source.clientName,
        procedures: [input.procedureName.trim()],
        desiredDate: input.appointmentDate,
        desiredTime: input.appointmentTime,
        isJoint: false,
        relatedReturnRequestId: matchedReqId,
        relatedAppointmentId: appointment.id,
        jointGroupId: null,
        targetTab: 'agenda',
        targetDate: input.appointmentDate,
        targetProfessional: source.professional,
        createdAt: now,
      });
    }

    return { appointment, attendance: updatedAttendance };
  }

  const pendingNotifications: StudioNotification[] = [];
  const result = await withTransaction(async (client) => {
    const { rows } = await execute<DbAttendanceRow>(
      'SELECT * FROM attendances WHERE id = $1 FOR UPDATE',
      [input.attendanceId],
      client,
    );
    const source = rows[0];
    if (!source)
      throw new Error('NOT_FOUND:Solicitação de retorno não encontrada.');
    if (
      input.expectedProfessional &&
      source.professional !== input.expectedProfessional
    ) {
      throw new Error(
        'FORBIDDEN:Você só pode adicionar à agenda os retornos das suas próprias clientes.',
      );
    }
    if (source.return_option === 'no_schedule') {
      throw new Error(
        'BAD_REQUEST:Este atendimento não possui solicitação de retorno.',
      );
    }
    const existing = await execute<DbAgendaRow>(
      "SELECT * FROM agenda_appointments WHERE source_attendance_id = $1 AND professional = $2 AND status = 'confirmed'",
      [source.id, source.professional],
      client,
    );
    if (existing.rows.length) {
      throw new Error(
        'CONFLICT:Esta solicitação já foi confirmada e adicionada à agenda.',
      );
    }
    const owner = await findConfirmedSlotOwner(
      source.professional,
      input.appointmentDate,
      input.appointmentTime,
      undefined,
      client,
    );
    if (owner) {
      throw new Error(
        `CONFLICT:Já existe um agendamento confirmado para ${owner.clientName} neste dia e horário (${input.appointmentTime}).`,
      );
    }
    const now = new Date().toISOString();
    const appointment = await createAgendaAppointment(
      {
        professional: source.professional,
        sourceAttendanceId: source.id,
        clientName: source.client_name,
        whatsapp: source.whatsapp,
        whatsappDigits: source.whatsapp_digits,
        procedureName: input.procedureName.trim(),
        appointmentDate: input.appointmentDate,
        appointmentTime: input.appointmentTime,
        notes: input.notes?.trim() ?? '',
      },
      client,
    );
    const updated = await execute<DbAttendanceRow>(
      "UPDATE attendances SET return_status = 'confirmed', updated_at = $1 WHERE id = $2 RETURNING *",
      [now, source.id],
      client,
    );
    const updatedRr = await execute<{ id: string }>(
      `UPDATE return_requests
       SET proposed_date = $1, proposed_time = $2, approved_by_professional = 1,
           status = 'confirmed', appointment_id = $3, updated_at = $4
       WHERE source_attendance_id = $5 AND professional = $6
       RETURNING id`,
      [
        input.appointmentDate,
        input.appointmentTime,
        appointment.id,
        now,
        source.id,
        source.professional,
      ],
      client,
    );

    if (input.actorProfessional && input.actorProfessional !== source.professional) {
      await insertDbNotification(
        client,
        {
          recipient: source.professional,
          type: 'appointment_updated',
          title: `Retorno confirmado na agenda · ${source.client_name}`,
          message: `${source.client_name} foi confirmada na agenda para ${formatDateBR(input.appointmentDate)} às ${input.appointmentTime}: ${input.procedureName.trim()}.`,
          requestTypeLabel: 'Retorno confirmado na agenda',
          clientName: source.client_name,
          procedures: [input.procedureName.trim()],
          desiredDate: input.appointmentDate,
          desiredTime: input.appointmentTime,
          isJoint: false,
          relatedReturnRequestId: updatedRr.rows[0]?.id ?? null,
          relatedAppointmentId: appointment.id,
          jointGroupId: null,
          targetTab: 'agenda',
          targetDate: input.appointmentDate,
          targetProfessional: source.professional,
          createdAt: now,
        },
        pendingNotifications,
      );
    }

    return { appointment, attendance: mapAttendanceRow(updated.rows[0]) };
  });
  for (const notif of pendingNotifications) {
    publishNotificationEvent(notif);
  }
  return result;
}

function mapReturnRequestRow(
  row: DbReturnRequestRow,
  partnerRow?: DbReturnRequestRow | null,
): ReturnRequest {
  let procedures: string[] = [];
  try {
    procedures = JSON.parse(row.procedures_json) as string[];
  } catch {
    procedures = [];
  }

  let partner: ReturnRequest['partner'] = null;
  if (partnerRow) {
    let partnerProcs: string[] = [];
    try {
      partnerProcs = JSON.parse(partnerRow.procedures_json) as string[];
    } catch {
      partnerProcs = [];
    }
    partner = {
      id: partnerRow.id,
      professional: partnerRow.professional,
      procedures: partnerProcs,
      status: partnerRow.status,
      approvedByProfessional: partnerRow.approved_by_professional === 1,
      proposedDate: partnerRow.proposed_date,
      proposedTime: partnerRow.proposed_time,
    };
  }

  return {
    id: row.id,
    sourceAttendanceId: row.source_attendance_id ?? null,
    clientId: row.client_id,
    professional: row.professional,
    clientName: row.client_name,
    whatsapp: row.whatsapp,
    whatsappDigits: row.whatsapp_digits,
    serviceDate: row.service_date,
    returnOption: row.return_option,
    returnDate: row.return_date,
    desiredTime: row.desired_time ?? null,
    source: row.source === 'public_link' ? 'public_link' : 'attendance_form',
    notes: row.notes ?? '',
    procedures,
    isJoint: row.is_joint === 1,
    jointGroupId: row.joint_group_id,
    proposedDate: row.proposed_date,
    proposedTime: row.proposed_time,
    approvedByProfessional: row.approved_by_professional === 1,
    status: row.status,
    appointmentId: row.appointment_id,
    partner,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listReturnRequests(filters: {
  professional?: Professional;
  search?: string;
  status?: ReturnRequestStatus;
}): Promise<ReturnRequest[]> {
  if (!isDatabaseConfigured()) {
    const all = Array.from(memoryReturnRequests.values());
    let items = all
      .filter((item) => {
        if (filters.professional && item.professional !== filters.professional)
          return false;
        if (filters.status && item.status !== filters.status) return false;
        return true;
      })
      .map((item) => {
        const partner =
          item.isJoint && item.jointGroupId
            ? all.find(
                (other) =>
                  other.jointGroupId === item.jointGroupId &&
                  other.id !== item.id,
              )
            : undefined;
        return {
          ...item,
          partner: partner
            ? {
                id: partner.id,
                professional: partner.professional,
                procedures: partner.procedures,
                status: partner.status,
                approvedByProfessional: partner.approvedByProfessional,
                proposedDate: partner.proposedDate,
                proposedTime: partner.proposedTime,
              }
            : null,
        };
      });

    if (filters.search && filters.search.trim().length > 0) {
      const q = filters.search.trim().toLowerCase();
      const qDigits = q.replace(/\D/g, '');
      items = items.filter(
        (item) =>
          item.clientName.toLowerCase().includes(q) ||
          (qDigits.length > 0 && item.whatsappDigits.includes(qDigits)) ||
          item.whatsapp.toLowerCase().includes(q),
      );
    }

    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const clauses: string[] = [];
  const params: Array<string> = [];
  if (filters.professional) {
    params.push(filters.professional);
    clauses.push(`professional = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    clauses.push(`status = $${params.length}`);
  }
  const whereClause = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const { rows } = await execute<DbReturnRequestRow>(
    `SELECT * FROM return_requests ${whereClause} ORDER BY created_at DESC`,
    params,
  );

  const jointIds = Array.from(
    new Set(rows.map((r) => r.joint_group_id).filter((id): id is string => Boolean(id))),
  );
  const partnersByGroup = new Map<string, DbReturnRequestRow[]>();
  if (jointIds.length > 0) {
    const placeholders = jointIds.map((_, idx) => `$${idx + 1}`).join(', ');
    const partnerRes = await execute<DbReturnRequestRow>(
      `SELECT * FROM return_requests WHERE joint_group_id IN (${placeholders})`,
      jointIds,
    );
    for (const pRow of partnerRes.rows) {
      if (!pRow.joint_group_id) continue;
      const bucket = partnersByGroup.get(pRow.joint_group_id) ?? [];
      bucket.push(pRow);
      partnersByGroup.set(pRow.joint_group_id, bucket);
    }
  }

  let items = rows.map((row) => {
    const partnerRow =
      row.joint_group_id
        ? (partnersByGroup.get(row.joint_group_id) ?? []).find(
            (p) => p.id !== row.id,
          ) ?? null
        : null;
    return mapReturnRequestRow(row, partnerRow);
  });

  if (filters.search && filters.search.trim().length > 0) {
    const q = filters.search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    items = items.filter(
      (item) =>
        item.clientName.toLowerCase().includes(q) ||
        (qDigits.length > 0 && item.whatsappDigits.includes(qDigits)) ||
        item.whatsapp.toLowerCase().includes(q),
    );
  }

  return items;
}

export async function getReturnRequestById(
  id: string,
): Promise<ReturnRequest | null> {
  if (!isDatabaseConfigured()) {
    const item = memoryReturnRequests.get(id);
    if (!item) return null;
    const partner =
      item.isJoint && item.jointGroupId
        ? Array.from(memoryReturnRequests.values()).find(
            (other) =>
              other.jointGroupId === item.jointGroupId && other.id !== item.id,
          )
        : undefined;
    return {
      ...item,
      partner: partner
        ? {
            id: partner.id,
            professional: partner.professional,
            procedures: partner.procedures,
            status: partner.status,
            approvedByProfessional: partner.approvedByProfessional,
            proposedDate: partner.proposedDate,
            proposedTime: partner.proposedTime,
          }
        : null,
    };
  }

  const { rows } = await execute<DbReturnRequestRow>(
    'SELECT * FROM return_requests WHERE id = $1',
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  let partnerRow: DbReturnRequestRow | null = null;
  if (row.joint_group_id) {
    const partnerRes = await execute<DbReturnRequestRow>(
      'SELECT * FROM return_requests WHERE joint_group_id = $1 AND id <> $2',
      [row.joint_group_id, row.id],
    );
    partnerRow = partnerRes.rows[0] ?? null;
  }
  return mapReturnRequestRow(row, partnerRow);
}

export async function approveReturnRequest(input: {
  returnRequestId: string;
  expectedProfessional?: Professional;
  actorProfessional?: Professional;
  appointmentDate: string;
  appointmentTime: string;
  procedureName: string;
  notes?: string;
}): Promise<{
  status: ReturnRequestStatus;
  request: ReturnRequest;
  appointment: AgendaAppointment | null;
}> {
  const actorProfLabel = (p: Professional) => (p === 'lais' ? 'Laís' : 'Duda');

  if (!isDatabaseConfigured()) {
    const current = memoryReturnRequests.get(input.returnRequestId);
    if (!current) {
      throw new Error('NOT_FOUND:Solicitação de retorno não encontrada.');
    }
    if (
      input.expectedProfessional &&
      current.professional !== input.expectedProfessional
    ) {
      throw new Error(
        'FORBIDDEN:Você só pode aprovar os atendimentos da sua própria agenda.',
      );
    }
    if (current.status === 'confirmed') {
      throw new Error(
        'CONFLICT:Esta solicitação já foi confirmada e adicionada à agenda.',
      );
    }

    const ownOwner = await findConfirmedSlotOwner(
      current.professional,
      input.appointmentDate,
      input.appointmentTime,
    );
    if (ownOwner) {
      throw new Error(
        `CONFLICT:Já existe um agendamento confirmado para ${ownOwner.clientName} neste dia e horário (${input.appointmentTime}).`,
      );
    }

    const now = new Date().toISOString();

    if (!current.isJoint || !current.jointGroupId) {
      const appointment = await createAgendaAppointment({
        professional: current.professional,
        sourceAttendanceId: current.sourceAttendanceId,
        clientName: current.clientName,
        whatsapp: current.whatsapp,
        whatsappDigits: current.whatsappDigits,
        procedureName: input.procedureName.trim(),
        appointmentDate: input.appointmentDate,
        appointmentTime: input.appointmentTime,
        notes: input.notes?.trim() ?? '',
      });
      const cleanedProcedures = input.procedureName
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const updatedReq: ReturnRequest = {
        ...current,
        procedures: cleanedProcedures,
        proposedDate: input.appointmentDate,
        proposedTime: input.appointmentTime,
        approvedByProfessional: true,
        status: 'confirmed',
        appointmentId: appointment.id,
        updatedAt: now,
      };
      memoryReturnRequests.set(current.id, updatedReq);
      if (current.sourceAttendanceId) {
        const sourceAtt = memoryAttendances.get(current.sourceAttendanceId);
        if (sourceAtt) {
          memoryAttendances.set(sourceAtt.id, {
            ...sourceAtt,
            returnStatus: 'confirmed',
            updatedAt: now,
          });
        }
      }
      if (input.actorProfessional && input.actorProfessional !== current.professional) {
        addMemoryNotification({
          recipient: current.professional,
          type: 'appointment_updated',
          title: `Retorno confirmado na agenda · ${current.clientName}`,
          message: `${current.clientName} foi confirmada na agenda para ${formatDateBR(input.appointmentDate)} às ${input.appointmentTime}.`,
          requestTypeLabel: 'Retorno confirmado na agenda',
          clientName: current.clientName,
          procedures: cleanedProcedures,
          desiredDate: input.appointmentDate,
          desiredTime: input.appointmentTime,
          isJoint: false,
          relatedReturnRequestId: current.id,
          relatedAppointmentId: appointment.id,
          jointGroupId: null,
          targetTab: 'agenda',
          targetDate: input.appointmentDate,
          targetProfessional: current.professional,
          createdAt: now,
        });
      }
      return { status: 'confirmed', request: updatedReq, appointment };
    }

    const partner = Array.from(memoryReturnRequests.values()).find(
      (r) => r.jointGroupId === current.jointGroupId && r.id !== current.id,
    );
    if (!partner) {
      throw new Error(
        'NOT_FOUND:Solicitação conjunta da outra profissional não encontrada.',
      );
    }

    const ownAppt = await createAgendaAppointment({
      professional: current.professional,
      sourceAttendanceId: current.sourceAttendanceId,
      jointGroupId: current.jointGroupId,
      clientName: current.clientName,
      whatsapp: current.whatsapp,
      whatsappDigits: current.whatsappDigits,
      procedureName: input.procedureName.trim(),
      appointmentDate: input.appointmentDate,
      appointmentTime: input.appointmentTime,
      notes: input.notes?.trim() ?? '',
    });

    const updatedCurrent: ReturnRequest = {
      ...current,
      procedures: input.procedureName
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      proposedDate: input.appointmentDate,
      proposedTime: input.appointmentTime,
      approvedByProfessional: true,
      status: 'confirmed',
      appointmentId: ownAppt.id,
      updatedAt: now,
    };
    memoryReturnRequests.set(current.id, updatedCurrent);

    const partnerConfirmed = partner.status === 'confirmed';
    if (current.sourceAttendanceId && partnerConfirmed) {
      const sourceAtt = memoryAttendances.get(current.sourceAttendanceId);
      if (sourceAtt) {
        memoryAttendances.set(sourceAtt.id, {
          ...sourceAtt,
          returnStatus: 'confirmed',
          updatedAt: now,
        });
      }
    }

    addMemoryNotification({
      recipient: partner.professional,
      type: 'joint_approved',
      title: partnerConfirmed
        ? `Agendamento conjunto confirmado · ${current.clientName}`
        : `Horário confirmado (${actorProfLabel(current.professional)}) · ${current.clientName}`,
      message: partnerConfirmed
        ? `${actorProfLabel(current.professional)} confirmou o horário dela para ${current.clientName} em ${formatDateBR(input.appointmentDate)} às ${input.appointmentTime}. As duas agendas estão confirmadas.`
        : `${actorProfLabel(current.professional)} confirmou o horário dela para ${current.clientName} em ${formatDateBR(input.appointmentDate)} às ${input.appointmentTime}. Combine e confirme o seu horário na agenda.`,
      requestTypeLabel: partnerConfirmed
        ? 'Confirmação de agendamento conjunto'
        : `Horário confirmado pela ${actorProfLabel(current.professional)}`,
      clientName: current.clientName,
      procedures: partner.procedures,
      desiredDate: input.appointmentDate,
      desiredTime: input.appointmentTime,
      isJoint: true,
      relatedReturnRequestId: partner.id,
      relatedAppointmentId: ownAppt.id,
      jointGroupId: current.jointGroupId,
      targetTab: partnerConfirmed ? 'agenda' : 'appointments',
      targetDate: input.appointmentDate,
      targetProfessional: partner.professional,
      createdAt: now,
    });

    return {
      status: 'confirmed',
      request: {
        ...updatedCurrent,
        partner: {
          id: partner.id,
          professional: partner.professional,
          procedures: partner.procedures,
          status: partner.status,
          approvedByProfessional: partner.approvedByProfessional,
          proposedDate: partner.proposedDate,
          proposedTime: partner.proposedTime,
        },
      },
      appointment: ownAppt,
    };
  }

  const pendingNotifications: StudioNotification[] = [];
  const result = await withTransaction(async (client) => {
    const { rows } = await execute<DbReturnRequestRow>(
      'SELECT * FROM return_requests WHERE id = $1 FOR UPDATE',
      [input.returnRequestId],
      client,
    );
    const current = rows[0];
    if (!current) {
      throw new Error('NOT_FOUND:Solicitação de retorno não encontrada.');
    }
    if (
      input.expectedProfessional &&
      current.professional !== input.expectedProfessional
    ) {
      throw new Error(
        'FORBIDDEN:Você só pode aprovar os atendimentos da sua própria agenda.',
      );
    }
    if (current.status === 'confirmed') {
      throw new Error(
        'CONFLICT:Esta solicitação já foi confirmada e adicionada à agenda.',
      );
    }

    const ownOwner = await findConfirmedSlotOwner(
      current.professional,
      input.appointmentDate,
      input.appointmentTime,
      undefined,
      client,
    );
    if (ownOwner) {
      throw new Error(
        `CONFLICT:Já existe um agendamento confirmado para ${ownOwner.clientName} neste dia e horário (${input.appointmentTime}).`,
      );
    }

    const now = new Date().toISOString();
    const cleanedProcedures = input.procedureName
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (current.is_joint === 0 || !current.joint_group_id) {
      const appointment = await createAgendaAppointment(
        {
          professional: current.professional,
          sourceAttendanceId: current.source_attendance_id,
          clientName: current.client_name,
          whatsapp: current.whatsapp,
          whatsappDigits: current.whatsapp_digits,
          procedureName: input.procedureName.trim(),
          appointmentDate: input.appointmentDate,
          appointmentTime: input.appointmentTime,
          notes: input.notes?.trim() ?? '',
        },
        client,
      );
      const updated = (
        await execute<DbReturnRequestRow>(
          `UPDATE return_requests
           SET procedures_json = $1, proposed_date = $2, proposed_time = $3,
               approved_by_professional = 1, status = 'confirmed', appointment_id = $4, updated_at = $5
           WHERE id = $6 RETURNING *`,
          [
            JSON.stringify(cleanedProcedures),
            input.appointmentDate,
            input.appointmentTime,
            appointment.id,
            now,
            current.id,
          ],
          client,
        )
      ).rows[0];
      if (current.source_attendance_id) {
        await execute(
          "UPDATE attendances SET return_status = 'confirmed', updated_at = $1 WHERE id = $2",
          [now, current.source_attendance_id],
          client,
        );
      }
      if (input.actorProfessional && input.actorProfessional !== current.professional) {
        await insertDbNotification(
          client,
          {
            recipient: current.professional,
            type: 'appointment_updated',
            title: `Retorno confirmado na agenda · ${current.client_name}`,
            message: `${current.client_name} foi confirmada na agenda para ${formatDateBR(input.appointmentDate)} às ${input.appointmentTime}.`,
            requestTypeLabel: 'Retorno confirmado na agenda',
            clientName: current.client_name,
            procedures: cleanedProcedures,
            desiredDate: input.appointmentDate,
            desiredTime: input.appointmentTime,
            isJoint: false,
            relatedReturnRequestId: current.id,
            relatedAppointmentId: appointment.id,
            jointGroupId: null,
            targetTab: 'agenda',
            targetDate: input.appointmentDate,
            targetProfessional: current.professional,
            createdAt: now,
          },
          pendingNotifications,
        );
      }
      return {
        status: 'confirmed' as ReturnRequestStatus,
        request: mapReturnRequestRow(updated),
        appointment,
      };
    }

    const partnerRes = await execute<DbReturnRequestRow>(
      'SELECT * FROM return_requests WHERE joint_group_id = $1 AND id <> $2 FOR UPDATE',
      [current.joint_group_id, current.id],
      client,
    );
    const partner = partnerRes.rows[0];
    if (!partner) {
      throw new Error(
        'NOT_FOUND:Solicitação conjunta da outra profissional não encontrada.',
      );
    }

    let partnerProcs: string[] = [];
    try {
      partnerProcs = JSON.parse(partner.procedures_json) as string[];
    } catch {
      partnerProcs = [];
    }

    const ownAppt = await createAgendaAppointment(
      {
        professional: current.professional,
        sourceAttendanceId: current.source_attendance_id,
        jointGroupId: current.joint_group_id,
        clientName: current.client_name,
        whatsapp: current.whatsapp,
        whatsappDigits: current.whatsapp_digits,
        procedureName: input.procedureName.trim(),
        appointmentDate: input.appointmentDate,
        appointmentTime: input.appointmentTime,
        notes: input.notes?.trim() ?? '',
      },
      client,
    );

    const updatedCurrent = (
      await execute<DbReturnRequestRow>(
        `UPDATE return_requests
         SET procedures_json = $1, proposed_date = $2, proposed_time = $3,
             approved_by_professional = 1, status = 'confirmed', appointment_id = $4, updated_at = $5
         WHERE id = $6 RETURNING *`,
        [
          JSON.stringify(cleanedProcedures),
          input.appointmentDate,
          input.appointmentTime,
          ownAppt.id,
          now,
          current.id,
        ],
        client,
      )
    ).rows[0];

    const partnerConfirmed = partner.status === 'confirmed';
    if (current.source_attendance_id && partnerConfirmed) {
      await execute(
        "UPDATE attendances SET return_status = 'confirmed', updated_at = $1 WHERE id = $2",
        [now, current.source_attendance_id],
        client,
      );
    }

    await insertDbNotification(
      client,
      {
        recipient: partner.professional,
        type: 'joint_approved',
        title: partnerConfirmed
          ? `Agendamento conjunto confirmado · ${current.client_name}`
          : `Horário confirmado (${actorProfLabel(current.professional)}) · ${current.client_name}`,
        message: partnerConfirmed
          ? `${actorProfLabel(current.professional)} confirmou o horário dela para ${current.client_name} em ${formatDateBR(input.appointmentDate)} às ${input.appointmentTime}. As duas agendas estão confirmadas.`
          : `${actorProfLabel(current.professional)} confirmou o horário dela para ${current.client_name} em ${formatDateBR(input.appointmentDate)} às ${input.appointmentTime}. Combine e confirme o seu horário na agenda.`,
        requestTypeLabel: partnerConfirmed
          ? 'Confirmação de agendamento conjunto'
          : `Horário confirmado pela ${actorProfLabel(current.professional)}`,
        clientName: current.client_name,
        procedures: partnerProcs,
        desiredDate: input.appointmentDate,
        desiredTime: input.appointmentTime,
        isJoint: true,
        relatedReturnRequestId: partner.id,
        relatedAppointmentId: ownAppt.id,
        jointGroupId: current.joint_group_id,
        targetTab: partnerConfirmed ? 'agenda' : 'appointments',
        targetDate: input.appointmentDate,
        targetProfessional: partner.professional,
        createdAt: now,
      },
      pendingNotifications,
    );

    return {
      status: 'confirmed' as ReturnRequestStatus,
      request: mapReturnRequestRow(updatedCurrent, partner),
      appointment: ownAppt,
    };
  });

  for (const notif of pendingNotifications) {
    publishNotificationEvent(notif);
  }
  return result;
}

export async function listStudioNotifications(
  recipient: Professional,
): Promise<StudioNotification[]> {
  if (!isDatabaseConfigured()) {
    return Array.from(memoryNotifications.values())
      .filter((n) => n.recipient === recipient)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 40);
  }

  const { rows } = await execute<{
    id: string;
    recipient: Professional;
    type: StudioNotification['type'];
    title: string;
    message: string;
    related_return_request_id: string | null;
    related_appointment_id: string | null;
    joint_group_id: string | null;
    metadata_json: string | null;
    is_read: number;
    created_at: string;
  }>(
    `SELECT * FROM studio_notifications
     WHERE recipient = $1
     ORDER BY created_at DESC
     LIMIT 40`,
    [recipient],
  );
  return rows.map((row) => {
    let meta: NotificationMetadataPayload = {};
    if (row.metadata_json) {
      try {
        meta = JSON.parse(row.metadata_json) as NotificationMetadataPayload;
      } catch {
        meta = {};
      }
    }
    return {
      id: row.id,
      recipient: row.recipient,
      type: row.type,
      title: row.title,
      message: row.message,
      requestTypeLabel: meta.requestTypeLabel,
      clientName: meta.clientName,
      procedures: meta.procedures,
      desiredDate: meta.desiredDate ?? null,
      desiredTime: meta.desiredTime ?? null,
      isJoint: Boolean(meta.isJoint || row.joint_group_id),
      relatedReturnRequestId: row.related_return_request_id,
      relatedAppointmentId: row.related_appointment_id ?? null,
      jointGroupId: row.joint_group_id,
      targetTab: meta.targetTab ?? 'appointments',
      targetDate: meta.targetDate ?? null,
      targetProfessional: meta.targetProfessional ?? row.recipient,
      read: row.is_read === 1,
      createdAt: row.created_at,
    };
  });
}

export async function markStudioNotificationsRead(
  recipient: Professional,
  notificationId?: string,
): Promise<void> {
  if (!isDatabaseConfigured()) {
    for (const [id, n] of memoryNotifications.entries()) {
      if (
        n.recipient === recipient &&
        (!notificationId || n.id === notificationId)
      ) {
        memoryNotifications.set(id, { ...n, read: true });
      }
    }
    return;
  }

  if (notificationId) {
    await execute(
      'UPDATE studio_notifications SET is_read = 1 WHERE recipient = $1 AND id = $2',
      [recipient, notificationId],
    );
  } else {
    await execute(
      'UPDATE studio_notifications SET is_read = 1 WHERE recipient = $1 AND is_read = 0',
      [recipient],
    );
  }
}

export async function updateAgendaAppointment(
  id: string,
  updates: Omit<
    CreateAgendaInput,
    'professional' | 'sourceAttendanceId' | 'jointGroupId'
  >,
  actorProfessional?: Professional,
): Promise<AgendaAppointment | null> {
  const now = new Date().toISOString();
  const actorProfLabel = (p: Professional) => (p === 'lais' ? 'Laís' : 'Duda');

  if (!isDatabaseConfigured()) {
    const existing = memoryAgendaAppointments.get(id);
    if (!existing || existing.status !== 'confirmed') return null;
    const dateOrTimeChanged =
      existing.appointmentDate !== updates.appointmentDate ||
      existing.appointmentTime !== updates.appointmentTime;

    let notifiedPartner = false;
    if (existing.jointGroupId && dateOrTimeChanged) {
      const partnerAppt = Array.from(memoryAgendaAppointments.values()).find(
        (a) =>
          a.jointGroupId === existing.jointGroupId &&
          a.id !== existing.id &&
          a.status === 'confirmed',
      );
      if (partnerAppt) {
        notifiedPartner = true;
        addMemoryNotification({
          recipient: partnerAppt.professional,
          type: 'joint_updated',
          title: `Horário conjunto atualizado · ${existing.clientName}`,
          message: `${actorProfLabel(existing.professional)} atualizou o horário dela no atendimento conjunto de ${existing.clientName} para ${formatDateBR(updates.appointmentDate)} às ${updates.appointmentTime}.`,
          requestTypeLabel: 'Alteração de data/horário (conjunto)',
          clientName: updates.clientName,
          procedures: [partnerAppt.procedureName],
          desiredDate: updates.appointmentDate,
          desiredTime: updates.appointmentTime,
          isJoint: true,
          relatedReturnRequestId: null,
          relatedAppointmentId: partnerAppt.id,
          jointGroupId: existing.jointGroupId,
          targetTab: 'agenda',
          targetDate: updates.appointmentDate,
          targetProfessional: partnerAppt.professional,
          createdAt: now,
        });
      }
    }

    const updated: AgendaAppointment = {
      ...existing,
      clientName: updates.clientName,
      whatsapp: updates.whatsapp,
      whatsappDigits: updates.whatsappDigits,
      procedureName: updates.procedureName,
      appointmentDate: updates.appointmentDate,
      appointmentTime: updates.appointmentTime,
      notes: updates.notes,
      updatedAt: now,
    };
    memoryAgendaAppointments.set(id, updated);

    if (
      dateOrTimeChanged &&
      (!notifiedPartner ||
        (actorProfessional && actorProfessional !== existing.professional))
    ) {
      addMemoryNotification({
        recipient: existing.professional,
        type: 'appointment_updated',
        title: `Data ou horário alterado · ${updates.clientName}`,
        message: `O agendamento de ${updates.clientName} (${updates.procedureName}) foi alterado para ${formatDateBR(updates.appointmentDate)} às ${updates.appointmentTime}.`,
        requestTypeLabel: 'Alteração de data ou horário',
        clientName: updates.clientName,
        procedures: [updates.procedureName],
        desiredDate: updates.appointmentDate,
        desiredTime: updates.appointmentTime,
        isJoint: Boolean(existing.jointGroupId),
        relatedReturnRequestId: null,
        relatedAppointmentId: existing.id,
        jointGroupId: existing.jointGroupId ?? null,
        targetTab: 'agenda',
        targetDate: updates.appointmentDate,
        targetProfessional: existing.professional,
        createdAt: now,
      });
    }

    return updated;
  }

  const pendingNotifications: StudioNotification[] = [];
  const updated = await withTransaction(async (client) => {
    const existing = await lockAgendaAppointment(id, client);
    if (!existing || existing.status !== 'confirmed') return null;

    const dateOrTimeChanged =
      existing.appointmentDate !== updates.appointmentDate ||
      existing.appointmentTime !== updates.appointmentTime;

    let notifiedPartner = false;
    if (existing.jointGroupId && dateOrTimeChanged) {
      const partnerRes = await execute<DbAgendaRow>(
        "SELECT * FROM agenda_appointments WHERE joint_group_id = $1 AND id <> $2 AND status = 'confirmed' FOR UPDATE",
        [existing.jointGroupId, existing.id],
        client,
      );
      const partnerRow = partnerRes.rows[0];
      if (partnerRow) {
        notifiedPartner = true;
        await insertDbNotification(
          client,
          {
            recipient: partnerRow.professional,
            type: 'joint_updated',
            title: `Horário conjunto atualizado · ${existing.clientName}`,
            message: `${actorProfLabel(existing.professional)} atualizou o horário dela no atendimento conjunto de ${existing.clientName} para ${formatDateBR(updates.appointmentDate)} às ${updates.appointmentTime}.`,
            requestTypeLabel: 'Alteração de data/horário (conjunto)',
            clientName: updates.clientName,
            procedures: [partnerRow.procedure_name],
            desiredDate: updates.appointmentDate,
            desiredTime: updates.appointmentTime,
            isJoint: true,
            relatedReturnRequestId: null,
            relatedAppointmentId: partnerRow.id,
            jointGroupId: existing.jointGroupId,
            targetTab: 'agenda',
            targetDate: updates.appointmentDate,
            targetProfessional: partnerRow.professional,
            createdAt: now,
          },
          pendingNotifications,
        );
      }
    }

    const { rows } = await execute<DbAgendaRow>(
      `
      UPDATE agenda_appointments
      SET client_name = $1, whatsapp = $2, whatsapp_digits = $3, procedure_name = $4,
          appointment_date = $5, appointment_time = $6, notes = $7, updated_at = $8
      WHERE id = $9 AND status = 'confirmed'
      RETURNING *
    `,
      [
        updates.clientName,
        updates.whatsapp,
        updates.whatsappDigits,
        updates.procedureName,
        updates.appointmentDate,
        updates.appointmentTime,
        updates.notes,
        now,
        id,
      ],
      client,
    );

    if (
      rows[0] &&
      dateOrTimeChanged &&
      (!notifiedPartner ||
        (actorProfessional && actorProfessional !== existing.professional))
    ) {
      await insertDbNotification(
        client,
        {
          recipient: existing.professional,
          type: 'appointment_updated',
          title: `Data ou horário alterado · ${updates.clientName}`,
          message: `O agendamento de ${updates.clientName} (${updates.procedureName}) foi alterado para ${formatDateBR(updates.appointmentDate)} às ${updates.appointmentTime}.`,
          requestTypeLabel: 'Alteração de data ou horário',
          clientName: updates.clientName,
          procedures: [updates.procedureName],
          desiredDate: updates.appointmentDate,
          desiredTime: updates.appointmentTime,
          isJoint: Boolean(existing.jointGroupId),
          relatedReturnRequestId: null,
          relatedAppointmentId: existing.id,
          jointGroupId: existing.jointGroupId ?? null,
          targetTab: 'agenda',
          targetDate: updates.appointmentDate,
          targetProfessional: existing.professional,
          createdAt: now,
        },
        pendingNotifications,
      );
    }

    return rows[0] ? mapAgendaRow(rows[0]) : null;
  });

  for (const notif of pendingNotifications) {
    publishNotificationEvent(notif);
  }
  return updated;
}

async function lockAgendaAppointment(
  id: string,
  client: PoolClient,
): Promise<AgendaAppointment | null> {
  const existing = await getAgendaAppointmentById(id, client);
  if (!existing) return null;
  // Keep the same lock order as confirmation: attendance, then appointment.
  if (existing.sourceAttendanceId) {
    await execute(
      'SELECT id FROM attendances WHERE id = $1 FOR UPDATE',
      [existing.sourceAttendanceId],
      client,
    );
  }
  const { rows } = await execute<DbAgendaRow>(
    'SELECT * FROM agenda_appointments WHERE id = $1 FOR UPDATE',
    [id],
    client,
  );
  return rows[0] ? mapAgendaRow(rows[0]) : null;
}

async function reopenUnbookedReturn(
  sourceId: string | null,
  appointmentId?: string,
  client?: PoolClient,
): Promise<void> {
  const now = new Date().toISOString();
  if (!isDatabaseConfigured()) {
    if (appointmentId) {
      for (const [reqId, rr] of memoryReturnRequests.entries()) {
        if (rr.appointmentId === appointmentId) {
          memoryReturnRequests.set(reqId, {
            ...rr,
            appointmentId: null,
            approvedByProfessional: false,
            proposedDate: null,
            proposedTime: null,
            status: 'waiting',
            updatedAt: now,
          });
        }
      }
    }
    if (!sourceId) return;
    const source = memoryAttendances.get(sourceId);
    if (!source || source.returnOption === 'no_schedule') return;
    const hasConfirmed = Array.from(memoryAgendaAppointments.values()).some(
      (a) => a.sourceAttendanceId === sourceId && a.status === 'confirmed',
    );
    if (!hasConfirmed) {
      memoryAttendances.set(sourceId, {
        ...source,
        returnStatus: 'waiting',
        updatedAt: now,
      });
    }
    return;
  }

  if (appointmentId) {
    await execute(
      `UPDATE return_requests
       SET appointment_id = NULL, approved_by_professional = 0, proposed_date = NULL,
           proposed_time = NULL, status = 'waiting', updated_at = $1
       WHERE appointment_id = $2`,
      [now, appointmentId],
      client,
    );
  }

  if (!sourceId) return;

  await execute(
    `
    UPDATE attendances SET return_status = 'waiting', updated_at = $1
    WHERE id = $2 AND return_option <> 'no_schedule'
      AND NOT EXISTS (
        SELECT 1 FROM agenda_appointments
        WHERE source_attendance_id = $2 AND status = 'confirmed'
      )
  `,
    [now, sourceId],
    client,
  );
}

export async function cancelAgendaAppointment(
  id: string,
  actorProfessional?: Professional,
): Promise<AgendaAppointment | null> {
  const now = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    const existing = memoryAgendaAppointments.get(id);
    if (!existing) return null;
    const cancelled: AgendaAppointment = {
      ...existing,
      status: 'cancelled',
      updatedAt: now,
    };
    memoryAgendaAppointments.set(id, cancelled);
    await reopenUnbookedReturn(existing.sourceAttendanceId ?? null, id);

    if (existing.status === 'confirmed') {
      const partnerAppt = existing.jointGroupId
        ? Array.from(memoryAgendaAppointments.values()).find(
            (a) =>
              a.jointGroupId === existing.jointGroupId &&
              a.id !== existing.id &&
              a.status === 'confirmed',
          )
        : undefined;

      if (!partnerAppt || (actorProfessional && actorProfessional !== existing.professional)) {
        addMemoryNotification({
          recipient: existing.professional,
          type: 'appointment_cancelled',
          title: `Agendamento cancelado · ${existing.clientName}`,
          message: `O agendamento de ${existing.clientName} (${existing.procedureName}) em ${formatDateBR(existing.appointmentDate)} às ${existing.appointmentTime} foi cancelado.`,
          requestTypeLabel: 'Cancelamento de agendamento',
          clientName: existing.clientName,
          procedures: [existing.procedureName],
          desiredDate: existing.appointmentDate,
          desiredTime: existing.appointmentTime,
          isJoint: Boolean(existing.jointGroupId),
          relatedReturnRequestId: null,
          relatedAppointmentId: existing.id,
          jointGroupId: existing.jointGroupId ?? null,
          targetTab: 'agenda',
          targetDate: existing.appointmentDate,
          targetProfessional: existing.professional,
          createdAt: now,
        });
      }

      if (partnerAppt) {
        addMemoryNotification({
          recipient: partnerAppt.professional,
          type: 'appointment_cancelled',
          title: `Agendamento conjunto cancelado · ${existing.clientName}`,
          message: `A parte de ${existing.professional === 'lais' ? 'Laís' : 'Duda'} no agendamento conjunto de ${existing.clientName} (${formatDateBR(existing.appointmentDate)} às ${existing.appointmentTime}) foi cancelada.`,
          requestTypeLabel: 'Cancelamento de agendamento (conjunto)',
          clientName: existing.clientName,
          procedures: [partnerAppt.procedureName],
          desiredDate: existing.appointmentDate,
          desiredTime: existing.appointmentTime,
          isJoint: true,
          relatedReturnRequestId: null,
          relatedAppointmentId: partnerAppt.id,
          jointGroupId: existing.jointGroupId ?? null,
          targetTab: 'agenda',
          targetDate: existing.appointmentDate,
          targetProfessional: partnerAppt.professional,
          createdAt: now,
        });
      }
    }

    return cancelled;
  }

  const pendingNotifications: StudioNotification[] = [];
  const cancelled = await withTransaction(async (client) => {
    const existing = await lockAgendaAppointment(id, client);
    if (!existing) return null;
    const { rows } = await execute<DbAgendaRow>(
      "UPDATE agenda_appointments SET status = 'cancelled', updated_at = $1 WHERE id = $2 RETURNING *",
      [now, id],
      client,
    );
    await reopenUnbookedReturn(existing.sourceAttendanceId ?? null, id, client);

    if (existing.status === 'confirmed') {
      let partnerRow: DbAgendaRow | undefined;
      if (existing.jointGroupId) {
        const partnerRes = await execute<DbAgendaRow>(
          "SELECT * FROM agenda_appointments WHERE joint_group_id = $1 AND id <> $2 AND status = 'confirmed'",
          [existing.jointGroupId, existing.id],
          client,
        );
        partnerRow = partnerRes.rows[0];
      }

      if (!partnerRow || (actorProfessional && actorProfessional !== existing.professional)) {
        await insertDbNotification(
          client,
          {
            recipient: existing.professional,
            type: 'appointment_cancelled',
            title: `Agendamento cancelado · ${existing.clientName}`,
            message: `O agendamento de ${existing.clientName} (${existing.procedureName}) em ${formatDateBR(existing.appointmentDate)} às ${existing.appointmentTime} foi cancelado.`,
            requestTypeLabel: 'Cancelamento de agendamento',
            clientName: existing.clientName,
            procedures: [existing.procedureName],
            desiredDate: existing.appointmentDate,
            desiredTime: existing.appointmentTime,
            isJoint: Boolean(existing.jointGroupId),
            relatedReturnRequestId: null,
            relatedAppointmentId: existing.id,
            jointGroupId: existing.jointGroupId ?? null,
            targetTab: 'agenda',
            targetDate: existing.appointmentDate,
            targetProfessional: existing.professional,
            createdAt: now,
          },
          pendingNotifications,
        );
      }

      if (partnerRow) {
        await insertDbNotification(
          client,
          {
            recipient: partnerRow.professional,
            type: 'appointment_cancelled',
            title: `Agendamento conjunto cancelado · ${existing.clientName}`,
            message: `A parte de ${existing.professional === 'lais' ? 'Laís' : 'Duda'} no agendamento conjunto de ${existing.clientName} (${formatDateBR(existing.appointmentDate)} às ${existing.appointmentTime}) foi cancelada.`,
            requestTypeLabel: 'Cancelamento de agendamento (conjunto)',
            clientName: existing.clientName,
            procedures: [partnerRow.procedure_name],
            desiredDate: existing.appointmentDate,
            desiredTime: existing.appointmentTime,
            isJoint: true,
            relatedReturnRequestId: null,
            relatedAppointmentId: partnerRow.id,
            jointGroupId: existing.jointGroupId ?? null,
            targetTab: 'agenda',
            targetDate: existing.appointmentDate,
            targetProfessional: partnerRow.professional,
            createdAt: now,
          },
          pendingNotifications,
        );
      }
    }

    return mapAgendaRow(rows[0]);
  });

  for (const notif of pendingNotifications) {
    publishNotificationEvent(notif);
  }
  return cancelled;
}

export async function deleteAgendaAppointment(
  id: string,
  actorProfessional?: Professional,
): Promise<boolean> {
  const now = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    const existing = memoryAgendaAppointments.get(id);
    if (!existing) return false;
    memoryAgendaAppointments.delete(id);
    await reopenUnbookedReturn(existing.sourceAttendanceId ?? null, id);
    if (existing.status === 'confirmed') {
      const partnerAppt = existing.jointGroupId
        ? Array.from(memoryAgendaAppointments.values()).find(
            (a) =>
              a.jointGroupId === existing.jointGroupId &&
              a.id !== existing.id &&
              a.status === 'confirmed',
          )
        : undefined;
      if (!partnerAppt || (actorProfessional && actorProfessional !== existing.professional)) {
        addMemoryNotification({
          recipient: existing.professional,
          type: 'appointment_cancelled',
          title: `Agendamento cancelado · ${existing.clientName}`,
          message: `O agendamento de ${existing.clientName} (${existing.procedureName}) em ${formatDateBR(existing.appointmentDate)} às ${existing.appointmentTime} foi removido da agenda.`,
          requestTypeLabel: 'Cancelamento de agendamento',
          clientName: existing.clientName,
          procedures: [existing.procedureName],
          desiredDate: existing.appointmentDate,
          desiredTime: existing.appointmentTime,
          isJoint: Boolean(existing.jointGroupId),
          relatedReturnRequestId: null,
          relatedAppointmentId: existing.id,
          jointGroupId: existing.jointGroupId ?? null,
          targetTab: 'agenda',
          targetDate: existing.appointmentDate,
          targetProfessional: existing.professional,
          createdAt: now,
        });
      }
      if (partnerAppt) {
        addMemoryNotification({
          recipient: partnerAppt.professional,
          type: 'appointment_cancelled',
          title: `Agendamento conjunto cancelado · ${existing.clientName}`,
          message: `A parte de ${existing.professional === 'lais' ? 'Laís' : 'Duda'} no agendamento conjunto de ${existing.clientName} foi removida da agenda.`,
          requestTypeLabel: 'Cancelamento de agendamento (conjunto)',
          clientName: existing.clientName,
          procedures: [partnerAppt.procedureName],
          desiredDate: existing.appointmentDate,
          desiredTime: existing.appointmentTime,
          isJoint: true,
          relatedReturnRequestId: null,
          relatedAppointmentId: partnerAppt.id,
          jointGroupId: existing.jointGroupId ?? null,
          targetTab: 'agenda',
          targetDate: existing.appointmentDate,
          targetProfessional: partnerAppt.professional,
          createdAt: now,
        });
      }
    }
    return true;
  }

  const pendingNotifications: StudioNotification[] = [];
  const removed = await withTransaction(async (client) => {
    const existing = await lockAgendaAppointment(id, client);
    if (!existing) return false;
    await execute(
      'DELETE FROM agenda_appointments WHERE id = $1',
      [id],
      client,
    );
    await reopenUnbookedReturn(existing.sourceAttendanceId ?? null, id, client);

    if (existing.status === 'confirmed') {
      let partnerRow: DbAgendaRow | undefined;
      if (existing.jointGroupId) {
        const partnerRes = await execute<DbAgendaRow>(
          "SELECT * FROM agenda_appointments WHERE joint_group_id = $1 AND id <> $2 AND status = 'confirmed'",
          [existing.jointGroupId, existing.id],
          client,
        );
        partnerRow = partnerRes.rows[0];
      }
      if (!partnerRow || (actorProfessional && actorProfessional !== existing.professional)) {
        await insertDbNotification(
          client,
          {
            recipient: existing.professional,
            type: 'appointment_cancelled',
            title: `Agendamento cancelado · ${existing.clientName}`,
            message: `O agendamento de ${existing.clientName} (${existing.procedureName}) em ${formatDateBR(existing.appointmentDate)} às ${existing.appointmentTime} foi removido da agenda.`,
            requestTypeLabel: 'Cancelamento de agendamento',
            clientName: existing.clientName,
            procedures: [existing.procedureName],
            desiredDate: existing.appointmentDate,
            desiredTime: existing.appointmentTime,
            isJoint: Boolean(existing.jointGroupId),
            relatedReturnRequestId: null,
            relatedAppointmentId: existing.id,
            jointGroupId: existing.jointGroupId ?? null,
            targetTab: 'agenda',
            targetDate: existing.appointmentDate,
            targetProfessional: existing.professional,
            createdAt: now,
          },
          pendingNotifications,
        );
      }
      if (partnerRow) {
        await insertDbNotification(
          client,
          {
            recipient: partnerRow.professional,
            type: 'appointment_cancelled',
            title: `Agendamento conjunto cancelado · ${existing.clientName}`,
            message: `A parte de ${existing.professional === 'lais' ? 'Laís' : 'Duda'} no agendamento conjunto de ${existing.clientName} foi removida da agenda.`,
            requestTypeLabel: 'Cancelamento de agendamento (conjunto)',
            clientName: existing.clientName,
            procedures: [partnerRow.procedure_name],
            desiredDate: existing.appointmentDate,
            desiredTime: existing.appointmentTime,
            isJoint: true,
            relatedReturnRequestId: null,
            relatedAppointmentId: partnerRow.id,
            jointGroupId: existing.jointGroupId ?? null,
            targetTab: 'agenda',
            targetDate: existing.appointmentDate,
            targetProfessional: partnerRow.professional,
            createdAt: now,
          },
          pendingNotifications,
        );
      }
    }

    return true;
  });

  for (const notif of pendingNotifications) {
    publishNotificationEvent(notif);
  }
  return removed;
}

// ============================================================================
// APP SETTINGS & WEB PUSH SUBSCRIPTIONS
// ============================================================================

export async function getOrCreateAppSetting<T>(
  key: string,
  createValue: () => T,
): Promise<T> {
  if (!isDatabaseConfigured()) {
    const existing = memoryAppSettings.get(key);
    if (existing) {
      return JSON.parse(existing) as T;
    }
    const created = createValue();
    memoryAppSettings.set(key, JSON.stringify(created));
    return created;
  }

  const existing = (
    await execute<{ value_json: string }>(
      'SELECT value_json FROM app_settings WHERE key = $1',
      [key],
    )
  ).rows[0];
  if (existing) {
    return JSON.parse(existing.value_json) as T;
  }

  const created = createValue();
  const now = new Date().toISOString();
  await execute(
    `INSERT INTO app_settings (key, value_json, updated_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (key) DO NOTHING`,
    [key, JSON.stringify(created), now],
  );
  const reread = (
    await execute<{ value_json: string }>(
      'SELECT value_json FROM app_settings WHERE key = $1',
      [key],
    )
  ).rows[0];
  return reread ? (JSON.parse(reread.value_json) as T) : created;
}

export async function upsertPushSubscription(input: {
  userId: string;
  professional: Professional;
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceLabel: string;
}): Promise<PushSubscriptionInfo> {
  const now = new Date().toISOString();
  const label = input.deviceLabel.trim().slice(0, 120) || 'Dispositivo';

  if (!isDatabaseConfigured()) {
    const existing = Array.from(memoryPushSubscriptions.values()).find(
      (item) => item.endpoint === input.endpoint,
    );
    const id = existing?.id ?? crypto.randomUUID();
    const record: MemoryPushSubscription = {
      id,
      userId: input.userId,
      professional: input.professional,
      endpoint: input.endpoint,
      p256dh: input.p256dh,
      auth: input.auth,
      deviceLabel: label,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      lastSuccessAt: existing?.lastSuccessAt ?? null,
    };
    memoryPushSubscriptions.set(id, record);
    return {
      id: record.id,
      deviceLabel: record.deviceLabel,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      lastSuccessAt: record.lastSuccessAt,
    };
  }

  const id = crypto.randomUUID();
  const { rows } = await execute<{
    id: string;
    device_label: string;
    created_at: string;
    updated_at: string;
    last_success_at: string | null;
  }>(
    `INSERT INTO push_subscriptions (
      id, user_id, professional, endpoint, p256dh, auth, device_label, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
    ON CONFLICT (endpoint) DO UPDATE SET
      user_id = EXCLUDED.user_id,
      professional = EXCLUDED.professional,
      p256dh = EXCLUDED.p256dh,
      auth = EXCLUDED.auth,
      device_label = EXCLUDED.device_label,
      updated_at = EXCLUDED.updated_at
    RETURNING id, device_label, created_at, updated_at, last_success_at`,
    [
      id,
      input.userId,
      input.professional,
      input.endpoint,
      input.p256dh,
      input.auth,
      label,
      now,
    ],
  );
  const row = rows[0];
  return {
    id: row.id,
    deviceLabel: row.device_label,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastSuccessAt: row.last_success_at,
  };
}

export async function deletePushSubscriptionForUser(
  userId: string,
  endpoint?: string,
): Promise<number> {
  if (!isDatabaseConfigured()) {
    let deleted = 0;
    for (const [id, sub] of memoryPushSubscriptions.entries()) {
      if (sub.userId === userId && (!endpoint || sub.endpoint === endpoint)) {
        memoryPushSubscriptions.delete(id);
        deleted += 1;
      }
    }
    return deleted;
  }

  if (endpoint) {
    const res = await execute(
      'DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2',
      [userId, endpoint],
    );
    return res.rowCount ?? 0;
  }

  const res = await execute(
    'DELETE FROM push_subscriptions WHERE user_id = $1',
    [userId],
  );
  return res.rowCount ?? 0;
}

export async function deletePushSubscriptionByEndpoint(
  endpoint: string,
): Promise<void> {
  if (!isDatabaseConfigured()) {
    for (const [id, sub] of memoryPushSubscriptions.entries()) {
      if (sub.endpoint === endpoint) {
        memoryPushSubscriptions.delete(id);
      }
    }
    return;
  }

  await execute('DELETE FROM push_subscriptions WHERE endpoint = $1', [
    endpoint,
  ]);
}

export async function listPushSubscriptionsForUser(
  userId: string,
): Promise<PushSubscriptionInfo[]> {
  if (!isDatabaseConfigured()) {
    return Array.from(memoryPushSubscriptions.values())
      .filter((s) => s.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((s) => ({
        id: s.id,
        deviceLabel: s.deviceLabel,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        lastSuccessAt: s.lastSuccessAt,
      }));
  }

  const { rows } = await execute<{
    id: string;
    device_label: string;
    created_at: string;
    updated_at: string;
    last_success_at: string | null;
  }>(
    `SELECT id, device_label, created_at, updated_at, last_success_at
     FROM push_subscriptions
     WHERE user_id = $1
     ORDER BY updated_at DESC`,
    [userId],
  );
  return rows.map((row) => ({
    id: row.id,
    deviceLabel: row.device_label,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastSuccessAt: row.last_success_at,
  }));
}

export async function listPushSubscriptionsForProfessional(
  professional: Professional,
): Promise<
  Array<{ id: string; endpoint: string; p256dh: string; auth: string }>
> {
  if (!isDatabaseConfigured()) {
    return Array.from(memoryPushSubscriptions.values())
      .filter((s) => s.professional === professional)
      .map((s) => ({
        id: s.id,
        endpoint: s.endpoint,
        p256dh: s.p256dh,
        auth: s.auth,
      }));
  }

  const { rows } = await execute<{
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }>(
    `SELECT id, endpoint, p256dh, auth
     FROM push_subscriptions
     WHERE professional = $1`,
    [professional],
  );
  return rows;
}

export async function markPushSubscriptionSuccess(id: string): Promise<void> {
  const now = new Date().toISOString();
  if (!isDatabaseConfigured()) {
    const existing = memoryPushSubscriptions.get(id);
    if (existing) {
      memoryPushSubscriptions.set(id, {
        ...existing,
        lastSuccessAt: now,
        updatedAt: now,
      });
    }
    return;
  }

  await execute(
    'UPDATE push_subscriptions SET last_success_at = $1, updated_at = $1 WHERE id = $2',
    [now, id],
  );
}

// ============================================================================
// STANDALONE PUBLIC PRE-BOOKINGS (NO ATTENDANCE / REVENUE / COMMISSION IMPACT)
// ============================================================================

export interface InsertPublicPreBookingInput {
  clientId?: string | null;
  clientName: string;
  whatsapp: string;
  whatsappDigits: string;
  laisProcedures: string[];
  dudaProcedures: string[];
  desiredDate: string;
  desiredTime: string;
  notes?: string;
  idempotencyKey?: string | null;
}

export async function insertPublicPreBooking(
  input: InsertPublicPreBookingInput,
): Promise<{
  requests: ReturnRequest[];
  isJoint: boolean;
  clientName: string;
  desiredDate: string;
  desiredTime: string;
}> {
  const now = new Date().toISOString();
  const todayISO = getBrazilTodayISO();
  const idempotencyKey = input.idempotencyKey?.trim() || null;
  const normalizedDigits = normalizeWhatsAppDigits(input.whatsappDigits);
  const formattedWhatsapp = formatBrazilPhone(normalizedDigits);
  const cleanedName = input.clientName.trim().replace(/\s+/g, ' ');
  const normName = normalizeClientName(cleanedName);
  const notes = input.notes?.trim().slice(0, 500) ?? '';

  const grouped: { lais: string[]; duda: string[] } = {
    lais: input.laisProcedures,
    duda: input.dudaProcedures,
  };
  const targetProfs: Professional[] = [];
  if (grouped.lais.length > 0) targetProfs.push('lais');
  if (grouped.duda.length > 0) targetProfs.push('duda');

  const isJoint = targetProfs.length === 2;
  const jointGroupId = isJoint ? crypto.randomUUID() : null;

  if (!isDatabaseConfigured()) {
    if (idempotencyKey) {
      const cached = memoryPreBookingIdempotency.get(idempotencyKey);
      if (cached && cached.length > 0) {
        return {
          requests: cached,
          isJoint: cached[0].isJoint,
          clientName: cached[0].clientName,
          desiredDate: cached[0].returnDate ?? input.desiredDate,
          desiredTime: cached[0].desiredTime ?? input.desiredTime,
        };
      }
    }

    let resolvedClient: DbClientRow | undefined;
    if (input.clientId) {
      const candidate = memoryClients.get(input.clientId);
      if (candidate && candidate.whatsapp_digits === normalizedDigits) {
        resolvedClient = candidate;
        candidate.updated_at = now;
      }
    }
    if (!resolvedClient) {
      resolvedClient = Array.from(memoryClients.values()).find(
        (c) =>
          c.whatsapp_digits === normalizedDigits &&
          c.normalized_name === normName,
      );
      if (resolvedClient) {
        resolvedClient.updated_at = now;
        resolvedClient.whatsapp = formattedWhatsapp;
      } else {
        resolvedClient = {
          id: crypto.randomUUID(),
          name: cleanedName,
          normalized_name: normName,
          whatsapp: formattedWhatsapp,
          whatsapp_digits: normalizedDigits,
          created_at: now,
          updated_at: now,
        };
        memoryClients.set(resolvedClient.id, resolvedClient);
      }
    }

    const createdRequests: ReturnRequest[] = [];
    for (const prof of targetProfs) {
      const reqId = crypto.randomUUID();
      const item: ReturnRequest = {
        id: reqId,
        sourceAttendanceId: null,
        clientId: resolvedClient.id,
        professional: prof,
        clientName: resolvedClient.name,
        whatsapp: formattedWhatsapp,
        whatsappDigits: normalizedDigits,
        serviceDate: todayISO,
        returnOption: 'specific_date',
        returnDate: input.desiredDate,
        desiredTime: input.desiredTime,
        source: 'public_link',
        notes,
        procedures: grouped[prof],
        isJoint,
        jointGroupId,
        proposedDate: null,
        proposedTime: null,
        approvedByProfessional: false,
        status: 'waiting',
        appointmentId: null,
        partner: null,
        createdAt: now,
        updatedAt: now,
      };
      memoryReturnRequests.set(reqId, item);
      createdRequests.push(item);

      const dateTimeLabel = `${formatDateBR(input.desiredDate)} às ${input.desiredTime}`;
      addMemoryNotification({
        recipient: prof,
        type: isJoint ? 'joint_request' : 'public_pre_booking',
        title: isJoint
          ? `Novo pré-agendamento conjunto · ${resolvedClient.name}`
          : `Novo pré-agendamento · ${resolvedClient.name}`,
        message: isJoint
          ? `${resolvedClient.name} solicitou pré-agendamento conjunto (Laís + Duda) para ${dateTimeLabel}: ${grouped[prof].join(', ')}.`
          : `${resolvedClient.name} solicitou pré-agendamento para ${dateTimeLabel}: ${grouped[prof].join(', ')}.`,
        requestTypeLabel: isJoint
          ? 'Pré-agendamento conjunto'
          : 'Novo pré-agendamento',
        clientName: resolvedClient.name,
        procedures: grouped[prof],
        desiredDate: input.desiredDate,
        desiredTime: input.desiredTime,
        isJoint,
        relatedReturnRequestId: reqId,
        jointGroupId,
        targetTab: 'appointments',
        targetProfessional: prof,
        createdAt: now,
      });
    }

    if (idempotencyKey && createdRequests.length > 0) {
      memoryPreBookingIdempotency.set(idempotencyKey, createdRequests);
    }

    return {
      requests: createdRequests,
      isJoint,
      clientName: resolvedClient.name,
      desiredDate: input.desiredDate,
      desiredTime: input.desiredTime,
    };
  }

  const pendingNotifications: StudioNotification[] = [];
  const saved = await withTransaction(async (client) => {
    if (idempotencyKey) {
      const existing = await execute<DbReturnRequestRow>(
        'SELECT * FROM return_requests WHERE idempotency_key = $1 ORDER BY created_at ASC',
        [idempotencyKey],
        client,
      );
      if (existing.rows.length > 0) {
        const mapped = existing.rows.map((r) => mapReturnRequestRow(r));
        return {
          requests: mapped,
          isJoint: mapped[0].isJoint,
          clientName: mapped[0].clientName,
          desiredDate: mapped[0].returnDate ?? input.desiredDate,
          desiredTime: mapped[0].desiredTime ?? input.desiredTime,
        };
      }
    }

    let resolvedClientId: string | null = null;
    let resolvedClientName = cleanedName;

    if (input.clientId) {
      const existingClient = await execute<{
        id: string;
        name: string;
        whatsapp_digits: string;
      }>(
        'SELECT id, name, whatsapp_digits FROM clients WHERE id = $1',
        [input.clientId],
        client,
      );
      const found = existingClient.rows[0];
      if (found && found.whatsapp_digits === normalizedDigits) {
        resolvedClientId = found.id;
        resolvedClientName = found.name;
        await execute(
          'UPDATE clients SET updated_at = $1, whatsapp = $2 WHERE id = $3',
          [now, formattedWhatsapp, found.id],
          client,
        );
      }
    }

    if (!resolvedClientId) {
      const upsertedClient = await execute<{ id: string; name: string }>(
        `INSERT INTO clients (
          id, name, normalized_name, whatsapp, whatsapp_digits, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $6)
        ON CONFLICT (whatsapp_digits, normalized_name)
        DO UPDATE SET updated_at = EXCLUDED.updated_at, whatsapp = EXCLUDED.whatsapp
        RETURNING id, name`,
        [
          crypto.randomUUID(),
          cleanedName,
          normName,
          formattedWhatsapp,
          normalizedDigits,
          now,
        ],
        client,
      );
      resolvedClientId = upsertedClient.rows[0].id;
      resolvedClientName = upsertedClient.rows[0].name;
    }

    const createdRequests: ReturnRequest[] = [];
    for (const prof of targetProfs) {
      const reqId = crypto.randomUUID();
      const inserted = await execute<DbReturnRequestRow>(
        `INSERT INTO return_requests (
          id, source_attendance_id, client_id, professional, client_name, whatsapp, whatsapp_digits,
          service_date, return_option, return_date, desired_time, source, notes, idempotency_key,
          procedures_json, is_joint, joint_group_id, proposed_date, proposed_time,
          approved_by_professional, status, appointment_id, created_at, updated_at
        ) VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, 'specific_date', $8, $9, 'public_link', $10, $11, $12, $13, $14, NULL, NULL, 0, 'waiting', NULL, $15, $15)
        RETURNING *`,
        [
          reqId,
          resolvedClientId,
          prof,
          resolvedClientName,
          formattedWhatsapp,
          normalizedDigits,
          todayISO,
          input.desiredDate,
          input.desiredTime,
          notes,
          idempotencyKey,
          JSON.stringify(grouped[prof]),
          isJoint ? 1 : 0,
          jointGroupId,
          now,
        ],
        client,
      );
      createdRequests.push(mapReturnRequestRow(inserted.rows[0]));

      const dateTimeLabel = `${formatDateBR(input.desiredDate)} às ${input.desiredTime}`;
      await insertDbNotification(
        client,
        {
          recipient: prof,
          type: isJoint ? 'joint_request' : 'public_pre_booking',
          title: isJoint
            ? `Novo pré-agendamento conjunto · ${resolvedClientName}`
            : `Novo pré-agendamento · ${resolvedClientName}`,
          message: isJoint
            ? `${resolvedClientName} solicitou pré-agendamento conjunto (Laís + Duda) para ${dateTimeLabel}: ${grouped[prof].join(', ')}.`
            : `${resolvedClientName} solicitou pré-agendamento para ${dateTimeLabel}: ${grouped[prof].join(', ')}.`,
          requestTypeLabel: isJoint
            ? 'Pré-agendamento conjunto'
            : 'Novo pré-agendamento',
          clientName: resolvedClientName,
          procedures: grouped[prof],
          desiredDate: input.desiredDate,
          desiredTime: input.desiredTime,
          isJoint,
          relatedReturnRequestId: reqId,
          jointGroupId,
          targetTab: 'appointments',
          targetProfessional: prof,
          createdAt: now,
        },
        pendingNotifications,
      );
    }

    return {
      requests: createdRequests,
      isJoint,
      clientName: resolvedClientName,
      desiredDate: input.desiredDate,
      desiredTime: input.desiredTime,
    };
  });

  for (const notif of pendingNotifications) {
    publishNotificationEvent(notif);
  }
  return saved;
}

// ============================================================================
// INTERESTED LEADS ("INTERESSADAS")
// ============================================================================

interface DbInterestedLeadRow {
  id: string;
  name: string;
  whatsapp: string;
  whatsapp_digits: string;
  interested_services_json: string;
  service_categories_json: string;
  accepts_promotions: number;
  created_at: string;
  updated_at: string;
}

function mapInterestedLeadRow(row: DbInterestedLeadRow): InterestedLead {
  let services: InterestedLeadService[] = [];
  let serviceCategories: ServiceCategoryId[] = [];
  try {
    services = JSON.parse(row.interested_services_json) as InterestedLeadService[];
  } catch {
    services = [];
  }
  try {
    serviceCategories = JSON.parse(
      row.service_categories_json,
    ) as ServiceCategoryId[];
  } catch {
    serviceCategories = [];
  }
  return {
    id: row.id,
    name: row.name,
    whatsapp: row.whatsapp,
    whatsappDigits: row.whatsapp_digits,
    services,
    serviceCategories,
    acceptsPromotions: row.accepts_promotions === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function insertInterestedLead(input: {
  name: string;
  whatsapp: string;
  whatsappDigits: string;
  services: InterestedLeadService[];
  serviceCategories: ServiceCategoryId[];
  acceptsPromotions: boolean;
  idempotencyKey?: string | null;
}): Promise<InterestedLead> {
  const now = new Date().toISOString();
  const idempotencyKey = input.idempotencyKey?.trim() || null;
  const normalizedDigits = normalizeWhatsAppDigits(input.whatsappDigits);
  const formattedWhatsapp = formatBrazilPhone(normalizedDigits);
  const cleanedName = input.name.trim().replace(/\s+/g, ' ');

  if (!isDatabaseConfigured()) {
    if (idempotencyKey) {
      const existing = memoryInterestedIdempotency.get(idempotencyKey);
      if (existing) return existing;
    }
    const lead: InterestedLead = {
      id: crypto.randomUUID(),
      name: cleanedName,
      whatsapp: formattedWhatsapp,
      whatsappDigits: normalizedDigits,
      services: input.services,
      serviceCategories: input.serviceCategories,
      acceptsPromotions: input.acceptsPromotions,
      createdAt: now,
      updatedAt: now,
    };
    memoryInterestedLeads.set(lead.id, lead);
    if (idempotencyKey) {
      memoryInterestedIdempotency.set(idempotencyKey, lead);
    }
    return lead;
  }

  if (idempotencyKey) {
    const existing = (
      await execute<DbInterestedLeadRow>(
        'SELECT * FROM interested_leads WHERE idempotency_key = $1',
        [idempotencyKey],
      )
    ).rows[0];
    if (existing) {
      return mapInterestedLeadRow(existing);
    }
  }

  const id = crypto.randomUUID();
  const inserted = await execute<DbInterestedLeadRow>(
    `INSERT INTO interested_leads (
      id, name, whatsapp, whatsapp_digits, interested_services_json,
      service_categories_json, accepts_promotions, idempotency_key, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
    ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
    RETURNING *`,
    [
      id,
      cleanedName,
      formattedWhatsapp,
      normalizedDigits,
      JSON.stringify(input.services),
      JSON.stringify(input.serviceCategories),
      input.acceptsPromotions ? 1 : 0,
      idempotencyKey,
      now,
    ],
  );

  if (inserted.rows[0]) {
    return mapInterestedLeadRow(inserted.rows[0]);
  }
  if (idempotencyKey) {
    const existing = (
      await execute<DbInterestedLeadRow>(
        'SELECT * FROM interested_leads WHERE idempotency_key = $1',
        [idempotencyKey],
      )
    ).rows[0];
    if (existing) return mapInterestedLeadRow(existing);
  }
  const fallback = (
    await execute<DbInterestedLeadRow>(
      'SELECT * FROM interested_leads WHERE id = $1',
      [id],
    )
  ).rows[0];
  return mapInterestedLeadRow(fallback);
}

export async function listInterestedLeads(filters?: {
  search?: string;
  serviceId?: string;
  category?: ServiceCategoryId;
  acceptsPromotions?: boolean;
}): Promise<InterestedLead[]> {
  let leads: InterestedLead[];
  if (!isDatabaseConfigured()) {
    leads = Array.from(memoryInterestedLeads.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  } else {
    const { rows } = await execute<DbInterestedLeadRow>(
      'SELECT * FROM interested_leads ORDER BY created_at DESC',
    );
    leads = rows.map(mapInterestedLeadRow);
  }

  if (filters?.serviceId && filters.serviceId !== 'all') {
    leads = leads.filter((lead) =>
      lead.services.some((svc) => svc.id === filters.serviceId),
    );
  }
  if (filters?.category) {
    leads = leads.filter((lead) =>
      lead.serviceCategories.includes(filters.category!),
    );
  }
  if (typeof filters?.acceptsPromotions === 'boolean') {
    leads = leads.filter(
      (lead) => lead.acceptsPromotions === filters.acceptsPromotions,
    );
  }
  if (filters?.search && filters.search.trim().length > 0) {
    const q = filters.search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    leads = leads.filter(
      (lead) =>
        lead.name.toLowerCase().includes(q) ||
        lead.whatsapp.toLowerCase().includes(q) ||
        (qDigits.length > 0 && lead.whatsappDigits.includes(qDigits)),
    );
  }

  return leads;
}

export async function deleteInterestedLead(id: string): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    return memoryInterestedLeads.delete(id);
  }
  const res = await execute('DELETE FROM interested_leads WHERE id = $1', [id]);
  return (res.rowCount ?? 0) > 0;
}

// ============================================================================
// WORK CATALOG PHOTOS
// ============================================================================

interface DbWorkCatalogPhotoRow extends QueryResultRow {
  id: string;
  category: WorkCatalogCategoryId;
  caption: string;
  mime_type: WorkCatalogMimeType;
  file_size: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface DbWorkCatalogPhotoBinaryRow extends QueryResultRow {
  id: string;
  mime_type: WorkCatalogMimeType;
  image_data: Buffer;
  updated_at: string;
}

function buildCatalogPhotoUrl(id: string, updatedAt: string): string {
  return `/api/catalog/photos/${encodeURIComponent(id)}/image?v=${encodeURIComponent(updatedAt)}`;
}

function mapWorkCatalogPhotoRow(row: DbWorkCatalogPhotoRow): WorkCatalogPhoto {
  return {
    id: row.id,
    category: row.category,
    caption: row.caption ?? '',
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    imageUrl: buildCatalogPhotoUrl(row.id, row.updated_at),
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listWorkCatalogPhotos(
  category?: WorkCatalogCategoryId,
): Promise<WorkCatalogPhoto[]> {
  if (!isDatabaseConfigured()) {
    return Array.from(memoryCatalogPhotos.values())
      .filter((item) => !category || item.category === category)
      .sort(
        (a, b) =>
          a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
      )
      .map((item) => ({
        id: item.id,
        category: item.category,
        caption: item.caption,
        mimeType: item.mimeType,
        fileSize: item.fileSize,
        imageUrl: buildCatalogPhotoUrl(item.id, item.updatedAt),
        sortOrder: item.sortOrder,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      }));
  }

  const { rows } = category
    ? await execute<DbWorkCatalogPhotoRow>(
        `SELECT id, category, caption, mime_type, file_size, sort_order, created_at, updated_at
         FROM work_catalog_photos
         WHERE category = $1
         ORDER BY sort_order ASC, created_at ASC`,
        [category],
      )
    : await execute<DbWorkCatalogPhotoRow>(
        `SELECT id, category, caption, mime_type, file_size, sort_order, created_at, updated_at
         FROM work_catalog_photos
         ORDER BY sort_order ASC, created_at ASC`,
      );
  return rows.map(mapWorkCatalogPhotoRow);
}

export async function getWorkCatalogPhotoBinary(id: string): Promise<{
  id: string;
  mimeType: WorkCatalogMimeType;
  imageData: Buffer;
  updatedAt: string;
} | null> {
  if (!isDatabaseConfigured()) {
    const found = memoryCatalogPhotos.get(id);
    if (!found) return null;
    return {
      id: found.id,
      mimeType: found.mimeType,
      imageData: found.imageData,
      updatedAt: found.updatedAt,
    };
  }

  const { rows } = await execute<DbWorkCatalogPhotoBinaryRow>(
    `SELECT id, mime_type, image_data, updated_at
     FROM work_catalog_photos
     WHERE id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    mimeType: row.mime_type,
    imageData: Buffer.isBuffer(row.image_data)
      ? row.image_data
      : Buffer.from(row.image_data),
    updatedAt: row.updated_at,
  };
}

export async function insertWorkCatalogPhoto(input: {
  category: WorkCatalogCategoryId;
  caption?: string;
  mimeType: WorkCatalogMimeType;
  imageData: Buffer;
}): Promise<WorkCatalogPhoto> {
  const id = `cat_${crypto.randomUUID().replace(/-/g, '')}`;
  const now = new Date().toISOString();
  const caption = (input.caption ?? '').trim().slice(0, 140);
  const fileSize = input.imageData.byteLength;

  if (!isDatabaseConfigured()) {
    let maxOrder = -1;
    for (const item of memoryCatalogPhotos.values()) {
      if (item.category === input.category && item.sortOrder > maxOrder) {
        maxOrder = item.sortOrder;
      }
    }
    const record: MemoryWorkCatalogPhoto = {
      id,
      category: input.category,
      caption,
      mimeType: input.mimeType,
      fileSize,
      imageData: Buffer.from(input.imageData),
      sortOrder: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    memoryCatalogPhotos.set(id, record);
    return {
      id: record.id,
      category: record.category,
      caption: record.caption,
      mimeType: record.mimeType,
      fileSize: record.fileSize,
      imageUrl: buildCatalogPhotoUrl(record.id, record.updatedAt),
      sortOrder: record.sortOrder,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  const orderRes = await execute<{ next_order: number }>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM work_catalog_photos
     WHERE category = $1`,
    [input.category],
  );
  const sortOrder = Number(orderRes.rows[0]?.next_order ?? 0);

  const { rows } = await execute<DbWorkCatalogPhotoRow>(
    `INSERT INTO work_catalog_photos
       (id, category, caption, mime_type, file_size, image_data, sort_order, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, category, caption, mime_type, file_size, sort_order, created_at, updated_at`,
    [
      id,
      input.category,
      caption,
      input.mimeType,
      fileSize,
      input.imageData,
      sortOrder,
      now,
      now,
    ],
  );
  return mapWorkCatalogPhotoRow(rows[0]);
}

export async function replaceWorkCatalogPhotoImage(
  id: string,
  input: {
    mimeType: WorkCatalogMimeType;
    imageData: Buffer;
    caption?: string;
  },
): Promise<WorkCatalogPhoto | null> {
  const now = new Date().toISOString();
  const fileSize = input.imageData.byteLength;
  const hasCaption = typeof input.caption === 'string';
  const normalizedCaption = hasCaption ? input.caption!.trim().slice(0, 140) : '';

  if (!isDatabaseConfigured()) {
    const existing = memoryCatalogPhotos.get(id);
    if (!existing) return null;
    existing.mimeType = input.mimeType;
    existing.imageData = Buffer.from(input.imageData);
    existing.fileSize = fileSize;
    if (hasCaption) {
      existing.caption = normalizedCaption;
    }
    existing.updatedAt = now;
    return {
      id: existing.id,
      category: existing.category,
      caption: existing.caption,
      mimeType: existing.mimeType,
      fileSize: existing.fileSize,
      imageUrl: buildCatalogPhotoUrl(existing.id, existing.updatedAt),
      sortOrder: existing.sortOrder,
      createdAt: existing.createdAt,
      updatedAt: existing.updatedAt,
    };
  }

  const { rows } = hasCaption
    ? await execute<DbWorkCatalogPhotoRow>(
        `UPDATE work_catalog_photos
         SET mime_type = $1, file_size = $2, image_data = $3, caption = $4, updated_at = $5
         WHERE id = $6
         RETURNING id, category, caption, mime_type, file_size, sort_order, created_at, updated_at`,
        [input.mimeType, fileSize, input.imageData, normalizedCaption, now, id],
      )
    : await execute<DbWorkCatalogPhotoRow>(
        `UPDATE work_catalog_photos
         SET mime_type = $1, file_size = $2, image_data = $3, updated_at = $4
         WHERE id = $5
         RETURNING id, category, caption, mime_type, file_size, sort_order, created_at, updated_at`,
        [input.mimeType, fileSize, input.imageData, now, id],
      );
  return rows[0] ? mapWorkCatalogPhotoRow(rows[0]) : null;
}

export async function deleteWorkCatalogPhoto(id: string): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    return memoryCatalogPhotos.delete(id);
  }
  const res = await execute('DELETE FROM work_catalog_photos WHERE id = $1', [id]);
  return (res.rowCount ?? 0) > 0;
}

// ============================================================================
// MAIS CÍLIOS — CATÁLOGO DE CÍLIOS (6 MODELOS)
// ============================================================================

interface DbLashCatalogPhotoRow extends QueryResultRow {
  id: string;
  model: LashCatalogModelId;
  caption: string;
  mime_type: WorkCatalogMimeType;
  file_size: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

function buildLashPhotoUrl(id: string, updatedAt: string): string {
  return `/api/mais-cilios/lash-photos/${encodeURIComponent(id)}/image?v=${encodeURIComponent(updatedAt)}`;
}

function mapLashPhotoRow(row: DbLashCatalogPhotoRow): LashCatalogPhoto {
  return {
    id: row.id,
    model: row.model,
    caption: row.caption ?? '',
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    imageUrl: buildLashPhotoUrl(row.id, row.updated_at),
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listLashCatalogPhotos(
  model?: LashCatalogModelId,
): Promise<LashCatalogPhoto[]> {
  if (!isDatabaseConfigured()) {
    return Array.from(memoryLashPhotos.values())
      .filter((item) => !model || item.model === model)
      .sort(
        (a, b) =>
          a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
      )
      .map((item) => ({
        id: item.id,
        model: item.model,
        caption: item.caption,
        mimeType: item.mimeType,
        fileSize: item.fileSize,
        imageUrl: buildLashPhotoUrl(item.id, item.updatedAt),
        sortOrder: item.sortOrder,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      }));
  }

  const { rows } = model
    ? await execute<DbLashCatalogPhotoRow>(
        `SELECT id, model, caption, mime_type, file_size, sort_order, created_at, updated_at
         FROM lash_catalog_photos
         WHERE model = $1
         ORDER BY sort_order ASC, created_at ASC`,
        [model],
      )
    : await execute<DbLashCatalogPhotoRow>(
        `SELECT id, model, caption, mime_type, file_size, sort_order, created_at, updated_at
         FROM lash_catalog_photos
         ORDER BY sort_order ASC, created_at ASC`,
      );
  return rows.map(mapLashPhotoRow);
}

export async function getLashCatalogPhotoBinary(id: string): Promise<{
  id: string;
  mimeType: WorkCatalogMimeType;
  imageData: Buffer;
  updatedAt: string;
} | null> {
  if (!isDatabaseConfigured()) {
    const found = memoryLashPhotos.get(id);
    if (!found) return null;
    return {
      id: found.id,
      mimeType: found.mimeType,
      imageData: found.imageData,
      updatedAt: found.updatedAt,
    };
  }

  const { rows } = await execute<DbWorkCatalogPhotoBinaryRow>(
    `SELECT id, mime_type, image_data, updated_at
     FROM lash_catalog_photos
     WHERE id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    mimeType: row.mime_type,
    imageData: Buffer.isBuffer(row.image_data)
      ? row.image_data
      : Buffer.from(row.image_data),
    updatedAt: row.updated_at,
  };
}

export async function insertLashCatalogPhoto(input: {
  model: LashCatalogModelId;
  caption?: string;
  mimeType: WorkCatalogMimeType;
  imageData: Buffer;
}): Promise<LashCatalogPhoto> {
  const id = `lash_${crypto.randomUUID().replace(/-/g, '')}`;
  const now = new Date().toISOString();
  const caption = (input.caption ?? '').trim().slice(0, 140);
  const fileSize = input.imageData.byteLength;

  if (!isDatabaseConfigured()) {
    let maxOrder = -1;
    for (const item of memoryLashPhotos.values()) {
      if (item.model === input.model && item.sortOrder > maxOrder) {
        maxOrder = item.sortOrder;
      }
    }
    const record: MemoryLashCatalogPhoto = {
      id,
      model: input.model,
      caption,
      mimeType: input.mimeType,
      fileSize,
      imageData: Buffer.from(input.imageData),
      sortOrder: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    memoryLashPhotos.set(id, record);
    return {
      id: record.id,
      model: record.model,
      caption: record.caption,
      mimeType: record.mimeType,
      fileSize: record.fileSize,
      imageUrl: buildLashPhotoUrl(record.id, record.updatedAt),
      sortOrder: record.sortOrder,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  const orderRes = await execute<{ next_order: number }>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM lash_catalog_photos
     WHERE model = $1`,
    [input.model],
  );
  const sortOrder = Number(orderRes.rows[0]?.next_order ?? 0);

  const { rows } = await execute<DbLashCatalogPhotoRow>(
    `INSERT INTO lash_catalog_photos
       (id, model, caption, mime_type, file_size, image_data, sort_order, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, model, caption, mime_type, file_size, sort_order, created_at, updated_at`,
    [
      id,
      input.model,
      caption,
      input.mimeType,
      fileSize,
      input.imageData,
      sortOrder,
      now,
      now,
    ],
  );
  return mapLashPhotoRow(rows[0]);
}

export async function updateLashCatalogPhotoMeta(
  id: string,
  input: { caption?: string; model?: LashCatalogModelId },
): Promise<LashCatalogPhoto | null> {
  const now = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    const existing = memoryLashPhotos.get(id);
    if (!existing) return null;
    if (typeof input.caption === 'string') {
      existing.caption = input.caption.trim().slice(0, 140);
    }
    if (input.model) {
      existing.model = input.model;
    }
    existing.updatedAt = now;
    return {
      id: existing.id,
      model: existing.model,
      caption: existing.caption,
      mimeType: existing.mimeType,
      fileSize: existing.fileSize,
      imageUrl: buildLashPhotoUrl(existing.id, existing.updatedAt),
      sortOrder: existing.sortOrder,
      createdAt: existing.createdAt,
      updatedAt: existing.updatedAt,
    };
  }

  const existingRes = await execute<DbLashCatalogPhotoRow>(
    `SELECT id, model, caption, mime_type, file_size, sort_order, created_at, updated_at
     FROM lash_catalog_photos WHERE id = $1`,
    [id],
  );
  const current = existingRes.rows[0];
  if (!current) return null;

  const nextCaption =
    typeof input.caption === 'string'
      ? input.caption.trim().slice(0, 140)
      : current.caption;
  const nextModel = input.model ?? current.model;

  const { rows } = await execute<DbLashCatalogPhotoRow>(
    `UPDATE lash_catalog_photos
     SET caption = $1, model = $2, updated_at = $3
     WHERE id = $4
     RETURNING id, model, caption, mime_type, file_size, sort_order, created_at, updated_at`,
    [nextCaption, nextModel, now, id],
  );
  return rows[0] ? mapLashPhotoRow(rows[0]) : null;
}

export async function replaceLashCatalogPhotoImage(
  id: string,
  input: {
    mimeType: WorkCatalogMimeType;
    imageData: Buffer;
    caption?: string;
  },
): Promise<LashCatalogPhoto | null> {
  const now = new Date().toISOString();
  const fileSize = input.imageData.byteLength;
  const hasCaption = typeof input.caption === 'string';
  const normalizedCaption = hasCaption ? input.caption!.trim().slice(0, 140) : '';

  if (!isDatabaseConfigured()) {
    const existing = memoryLashPhotos.get(id);
    if (!existing) return null;
    existing.mimeType = input.mimeType;
    existing.imageData = Buffer.from(input.imageData);
    existing.fileSize = fileSize;
    if (hasCaption) existing.caption = normalizedCaption;
    existing.updatedAt = now;
    return {
      id: existing.id,
      model: existing.model,
      caption: existing.caption,
      mimeType: existing.mimeType,
      fileSize: existing.fileSize,
      imageUrl: buildLashPhotoUrl(existing.id, existing.updatedAt),
      sortOrder: existing.sortOrder,
      createdAt: existing.createdAt,
      updatedAt: existing.updatedAt,
    };
  }

  const { rows } = hasCaption
    ? await execute<DbLashCatalogPhotoRow>(
        `UPDATE lash_catalog_photos
         SET mime_type = $1, file_size = $2, image_data = $3, caption = $4, updated_at = $5
         WHERE id = $6
         RETURNING id, model, caption, mime_type, file_size, sort_order, created_at, updated_at`,
        [input.mimeType, fileSize, input.imageData, normalizedCaption, now, id],
      )
    : await execute<DbLashCatalogPhotoRow>(
        `UPDATE lash_catalog_photos
         SET mime_type = $1, file_size = $2, image_data = $3, updated_at = $4
         WHERE id = $5
         RETURNING id, model, caption, mime_type, file_size, sort_order, created_at, updated_at`,
        [input.mimeType, fileSize, input.imageData, now, id],
      );
  return rows[0] ? mapLashPhotoRow(rows[0]) : null;
}

export async function deleteLashCatalogPhoto(id: string): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    return memoryLashPhotos.delete(id);
  }
  const res = await execute('DELETE FROM lash_catalog_photos WHERE id = $1', [id]);
  return (res.rowCount ?? 0) > 0;
}

// ============================================================================
// MAIS CÍLIOS — CONHEÇA O PROCEDIMENTO (TEXTOS E VÍDEOS)
// ============================================================================

interface DbProcedureGuideRow extends QueryResultRow {
  id: ProcedureTopicId;
  title: string;
  body_text: string;
  updated_at: string;
}

interface DbProcedureVideoRow extends QueryResultRow {
  id: string;
  topic_id: ProcedureTopicId;
  title: string;
  source_type: 'upload' | 'external_url';
  external_url: string | null;
  mime_type: StudioVideoMimeType | null;
  file_size: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface DbProcedureVideoBinaryRow extends QueryResultRow {
  id: string;
  mime_type: StudioVideoMimeType;
  video_data: Buffer;
  updated_at: string;
}

function buildProcedureVideoUrl(id: string, updatedAt: string): string {
  return `/api/mais-cilios/videos/${encodeURIComponent(id)}/stream?v=${encodeURIComponent(updatedAt)}`;
}

function mapProcedureVideoRow(row: DbProcedureVideoRow): ProcedureVideo {
  return {
    id: row.id,
    topicId: row.topic_id,
    title: row.title ?? '',
    sourceType: row.source_type,
    externalUrl: row.external_url ?? null,
    videoUrl:
      row.source_type === 'upload'
        ? buildProcedureVideoUrl(row.id, row.updated_at)
        : null,
    mimeType: row.mime_type ?? null,
    fileSize: Number(row.file_size ?? 0),
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listProcedureGuides(): Promise<ProcedureGuide[]> {
  const orderedIds: ProcedureTopicId[] = ['aplicacao', 'cuidados', 'manutencao'];

  if (!isDatabaseConfigured()) {
    const allVideos = Array.from(memoryProcedureVideos.values()).sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
    );
    return orderedIds.map((id) => {
      const guide = memoryProcedureGuides.get(id)!;
      const videos: ProcedureVideo[] = allVideos
        .filter((v) => v.topicId === id)
        .map((v) => ({
          id: v.id,
          topicId: v.topicId,
          title: v.title,
          sourceType: v.sourceType,
          externalUrl: v.externalUrl,
          videoUrl:
            v.sourceType === 'upload'
              ? buildProcedureVideoUrl(v.id, v.updatedAt)
              : null,
          mimeType: v.mimeType,
          fileSize: v.fileSize,
          sortOrder: v.sortOrder,
          createdAt: v.createdAt,
          updatedAt: v.updatedAt,
        }));
      return {
        id: guide.id,
        title: guide.title,
        bodyText: guide.bodyText,
        updatedAt: guide.updatedAt,
        videos,
      };
    });
  }

  // Ensure default editable guides exist in PostgreSQL
  const now = new Date().toISOString();
  for (const id of orderedIds) {
    const defaults = DEFAULT_PROCEDURE_GUIDES[id];
    await execute(
      `INSERT INTO procedure_guides (id, title, body_text, updated_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [id, defaults.title, defaults.bodyText, now],
    );
  }

  const [guideRes, videoRes] = await Promise.all([
    execute<DbProcedureGuideRow>(
      `SELECT id, title, body_text, updated_at FROM procedure_guides`,
    ),
    execute<DbProcedureVideoRow>(
      `SELECT id, topic_id, title, source_type, external_url, mime_type, file_size, sort_order, created_at, updated_at
       FROM procedure_videos
       ORDER BY sort_order ASC, created_at ASC`,
    ),
  ]);

  const guideMap = new Map(guideRes.rows.map((row) => [row.id, row]));
  const mappedVideos = videoRes.rows.map(mapProcedureVideoRow);

  return orderedIds.map((id) => {
    const row = guideMap.get(id);
    return {
      id,
      title: row?.title ?? DEFAULT_PROCEDURE_GUIDES[id].title,
      bodyText: row?.body_text ?? DEFAULT_PROCEDURE_GUIDES[id].bodyText,
      updatedAt: row?.updated_at ?? now,
      videos: mappedVideos.filter((v) => v.topicId === id),
    };
  });
}

export async function updateProcedureGuide(
  id: ProcedureTopicId,
  input: { title: string; bodyText: string },
): Promise<ProcedureGuide> {
  const now = new Date().toISOString();
  const title = input.title.trim().slice(0, 160);
  const bodyText = input.bodyText.trim().slice(0, 10000);

  if (!isDatabaseConfigured()) {
    memoryProcedureGuides.set(id, { id, title, bodyText, updatedAt: now });
    const all = await listProcedureGuides();
    return all.find((g) => g.id === id)!;
  }

  await execute(
    `INSERT INTO procedure_guides (id, title, body_text, updated_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE
       SET title = EXCLUDED.title,
           body_text = EXCLUDED.body_text,
           updated_at = EXCLUDED.updated_at`,
    [id, title, bodyText, now],
  );
  const all = await listProcedureGuides();
  return all.find((g) => g.id === id)!;
}

export async function insertProcedureUploadedVideo(input: {
  topicId: ProcedureTopicId;
  title?: string;
  mimeType: StudioVideoMimeType;
  videoData: Buffer;
}): Promise<ProcedureVideo> {
  const id = `vid_${crypto.randomUUID().replace(/-/g, '')}`;
  const now = new Date().toISOString();
  const title = (input.title ?? '').trim().slice(0, 140);
  const fileSize = input.videoData.byteLength;

  if (!isDatabaseConfigured()) {
    let maxOrder = -1;
    for (const item of memoryProcedureVideos.values()) {
      if (item.topicId === input.topicId && item.sortOrder > maxOrder) {
        maxOrder = item.sortOrder;
      }
    }
    const record: MemoryProcedureVideo = {
      id,
      topicId: input.topicId,
      title,
      sourceType: 'upload',
      externalUrl: null,
      mimeType: input.mimeType,
      fileSize,
      videoData: Buffer.from(input.videoData),
      sortOrder: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    memoryProcedureVideos.set(id, record);
    return {
      id: record.id,
      topicId: record.topicId,
      title: record.title,
      sourceType: record.sourceType,
      externalUrl: null,
      videoUrl: buildProcedureVideoUrl(record.id, record.updatedAt),
      mimeType: record.mimeType,
      fileSize: record.fileSize,
      sortOrder: record.sortOrder,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  const orderRes = await execute<{ next_order: number }>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM procedure_videos WHERE topic_id = $1`,
    [input.topicId],
  );
  const sortOrder = Number(orderRes.rows[0]?.next_order ?? 0);

  const { rows } = await execute<DbProcedureVideoRow>(
    `INSERT INTO procedure_videos
       (id, topic_id, title, source_type, external_url, mime_type, file_size, video_data, sort_order, created_at, updated_at)
     VALUES ($1, $2, $3, 'upload', NULL, $4, $5, $6, $7, $8, $9)
     RETURNING id, topic_id, title, source_type, external_url, mime_type, file_size, sort_order, created_at, updated_at`,
    [
      id,
      input.topicId,
      title,
      input.mimeType,
      fileSize,
      input.videoData,
      sortOrder,
      now,
      now,
    ],
  );
  return mapProcedureVideoRow(rows[0]);
}

export async function insertProcedureExternalVideo(input: {
  topicId: ProcedureTopicId;
  title?: string;
  externalUrl: string;
}): Promise<ProcedureVideo> {
  const id = `vid_${crypto.randomUUID().replace(/-/g, '')}`;
  const now = new Date().toISOString();
  const title = (input.title ?? '').trim().slice(0, 140);

  if (!isDatabaseConfigured()) {
    let maxOrder = -1;
    for (const item of memoryProcedureVideos.values()) {
      if (item.topicId === input.topicId && item.sortOrder > maxOrder) {
        maxOrder = item.sortOrder;
      }
    }
    const record: MemoryProcedureVideo = {
      id,
      topicId: input.topicId,
      title,
      sourceType: 'external_url',
      externalUrl: input.externalUrl,
      mimeType: null,
      fileSize: 0,
      videoData: null,
      sortOrder: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    memoryProcedureVideos.set(id, record);
    return {
      id: record.id,
      topicId: record.topicId,
      title: record.title,
      sourceType: record.sourceType,
      externalUrl: record.externalUrl,
      videoUrl: null,
      mimeType: null,
      fileSize: 0,
      sortOrder: record.sortOrder,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  const orderRes = await execute<{ next_order: number }>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
     FROM procedure_videos WHERE topic_id = $1`,
    [input.topicId],
  );
  const sortOrder = Number(orderRes.rows[0]?.next_order ?? 0);

  const { rows } = await execute<DbProcedureVideoRow>(
    `INSERT INTO procedure_videos
       (id, topic_id, title, source_type, external_url, mime_type, file_size, video_data, sort_order, created_at, updated_at)
     VALUES ($1, $2, $3, 'external_url', $4, NULL, 0, NULL, $5, $6, $7)
     RETURNING id, topic_id, title, source_type, external_url, mime_type, file_size, sort_order, created_at, updated_at`,
    [id, input.topicId, title, input.externalUrl, sortOrder, now, now],
  );
  return mapProcedureVideoRow(rows[0]);
}

export async function replaceProcedureVideoFile(
  id: string,
  input: { mimeType: StudioVideoMimeType; videoData: Buffer; title?: string },
): Promise<ProcedureVideo | null> {
  const now = new Date().toISOString();
  const fileSize = input.videoData.byteLength;
  const hasTitle = typeof input.title === 'string';
  const normalizedTitle = hasTitle ? input.title!.trim().slice(0, 140) : '';

  if (!isDatabaseConfigured()) {
    const existing = memoryProcedureVideos.get(id);
    if (!existing) return null;
    existing.sourceType = 'upload';
    existing.externalUrl = null;
    existing.mimeType = input.mimeType;
    existing.fileSize = fileSize;
    existing.videoData = Buffer.from(input.videoData);
    if (hasTitle) existing.title = normalizedTitle;
    existing.updatedAt = now;
    return {
      id: existing.id,
      topicId: existing.topicId,
      title: existing.title,
      sourceType: 'upload',
      externalUrl: null,
      videoUrl: buildProcedureVideoUrl(existing.id, existing.updatedAt),
      mimeType: existing.mimeType,
      fileSize: existing.fileSize,
      sortOrder: existing.sortOrder,
      createdAt: existing.createdAt,
      updatedAt: existing.updatedAt,
    };
  }

  const { rows } = hasTitle
    ? await execute<DbProcedureVideoRow>(
        `UPDATE procedure_videos
         SET source_type = 'upload', external_url = NULL, mime_type = $1, file_size = $2, video_data = $3, title = $4, updated_at = $5
         WHERE id = $6
         RETURNING id, topic_id, title, source_type, external_url, mime_type, file_size, sort_order, created_at, updated_at`,
        [input.mimeType, fileSize, input.videoData, normalizedTitle, now, id],
      )
    : await execute<DbProcedureVideoRow>(
        `UPDATE procedure_videos
         SET source_type = 'upload', external_url = NULL, mime_type = $1, file_size = $2, video_data = $3, updated_at = $4
         WHERE id = $5
         RETURNING id, topic_id, title, source_type, external_url, mime_type, file_size, sort_order, created_at, updated_at`,
        [input.mimeType, fileSize, input.videoData, now, id],
      );
  return rows[0] ? mapProcedureVideoRow(rows[0]) : null;
}

export async function updateProcedureVideoMeta(
  id: string,
  input: { title?: string; externalUrl?: string },
): Promise<ProcedureVideo | null> {
  const now = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    const existing = memoryProcedureVideos.get(id);
    if (!existing) return null;
    if (typeof input.title === 'string') {
      existing.title = input.title.trim().slice(0, 140);
    }
    if (typeof input.externalUrl === 'string') {
      existing.sourceType = 'external_url';
      existing.externalUrl = input.externalUrl;
      existing.mimeType = null;
      existing.fileSize = 0;
      existing.videoData = null;
    }
    existing.updatedAt = now;
    return {
      id: existing.id,
      topicId: existing.topicId,
      title: existing.title,
      sourceType: existing.sourceType,
      externalUrl: existing.externalUrl,
      videoUrl:
        existing.sourceType === 'upload'
          ? buildProcedureVideoUrl(existing.id, existing.updatedAt)
          : null,
      mimeType: existing.mimeType,
      fileSize: existing.fileSize,
      sortOrder: existing.sortOrder,
      createdAt: existing.createdAt,
      updatedAt: existing.updatedAt,
    };
  }

  const currentRes = await execute<DbProcedureVideoRow>(
    `SELECT id, topic_id, title, source_type, external_url, mime_type, file_size, sort_order, created_at, updated_at
     FROM procedure_videos WHERE id = $1`,
    [id],
  );
  const current = currentRes.rows[0];
  if (!current) return null;

  const nextTitle =
    typeof input.title === 'string'
      ? input.title.trim().slice(0, 140)
      : current.title;

  if (typeof input.externalUrl === 'string') {
    const { rows } = await execute<DbProcedureVideoRow>(
      `UPDATE procedure_videos
       SET title = $1, source_type = 'external_url', external_url = $2, mime_type = NULL, file_size = 0, video_data = NULL, updated_at = $3
       WHERE id = $4
       RETURNING id, topic_id, title, source_type, external_url, mime_type, file_size, sort_order, created_at, updated_at`,
      [nextTitle, input.externalUrl, now, id],
    );
    return rows[0] ? mapProcedureVideoRow(rows[0]) : null;
  }

  const { rows } = await execute<DbProcedureVideoRow>(
    `UPDATE procedure_videos
     SET title = $1, updated_at = $2
     WHERE id = $3
     RETURNING id, topic_id, title, source_type, external_url, mime_type, file_size, sort_order, created_at, updated_at`,
    [nextTitle, now, id],
  );
  return rows[0] ? mapProcedureVideoRow(rows[0]) : null;
}

export async function getProcedureVideoBinary(id: string): Promise<{
  id: string;
  mimeType: StudioVideoMimeType;
  videoData: Buffer;
  updatedAt: string;
} | null> {
  if (!isDatabaseConfigured()) {
    const found = memoryProcedureVideos.get(id);
    if (!found || found.sourceType !== 'upload' || !found.videoData || !found.mimeType) {
      return null;
    }
    return {
      id: found.id,
      mimeType: found.mimeType,
      videoData: found.videoData,
      updatedAt: found.updatedAt,
    };
  }

  const { rows } = await execute<DbProcedureVideoBinaryRow>(
    `SELECT id, mime_type, video_data, updated_at
     FROM procedure_videos
     WHERE id = $1 AND source_type = 'upload' AND video_data IS NOT NULL`,
    [id],
  );
  const row = rows[0];
  if (!row || !row.video_data || !row.mime_type) return null;
  return {
    id: row.id,
    mimeType: row.mime_type,
    videoData: Buffer.isBuffer(row.video_data)
      ? row.video_data
      : Buffer.from(row.video_data),
    updatedAt: row.updated_at,
  };
}

export async function deleteProcedureVideo(id: string): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    return memoryProcedureVideos.delete(id);
  }
  const res = await execute('DELETE FROM procedure_videos WHERE id = $1', [id]);
  return (res.rowCount ?? 0) > 0;
}

// ============================================================================
// MAIS CÍLIOS — COMBOS
// ============================================================================

interface DbStudioComboRow extends QueryResultRow {
  id: string;
  title: string;
  description: string;
  price: string | number;
  active: number;
  mime_type: WorkCatalogMimeType | null;
  file_size: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

function buildComboImageUrl(id: string, updatedAt: string): string {
  return `/api/mais-cilios/combos/${encodeURIComponent(id)}/image?v=${encodeURIComponent(updatedAt)}`;
}

function mapStudioComboRow(row: DbStudioComboRow): StudioCombo {
  const hasImage = Boolean(row.mime_type && Number(row.file_size) > 0);
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    price: Number(row.price),
    active: Number(row.active) === 1,
    hasImage,
    imageUrl: hasImage ? buildComboImageUrl(row.id, row.updated_at) : null,
    mimeType: row.mime_type ?? null,
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listStudioCombos(options?: {
  onlyActive?: boolean;
}): Promise<StudioCombo[]> {
  if (!isDatabaseConfigured()) {
    return Array.from(memoryStudioCombos.values())
      .filter((item) => !options?.onlyActive || item.active)
      .sort(
        (a, b) =>
          a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
      )
      .map((item) => {
        const hasImage = Boolean(item.imageData && item.mimeType);
        return {
          id: item.id,
          title: item.title,
          description: item.description,
          price: item.price,
          active: item.active,
          hasImage,
          imageUrl: hasImage
            ? buildComboImageUrl(item.id, item.updatedAt)
            : null,
          mimeType: item.mimeType,
          sortOrder: item.sortOrder,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        };
      });
  }

  const { rows } = options?.onlyActive
    ? await execute<DbStudioComboRow>(
        `SELECT id, title, description, price, active, mime_type, file_size, sort_order, created_at, updated_at
         FROM studio_combos
         WHERE active = 1
         ORDER BY sort_order ASC, created_at ASC`,
      )
    : await execute<DbStudioComboRow>(
        `SELECT id, title, description, price, active, mime_type, file_size, sort_order, created_at, updated_at
         FROM studio_combos
         ORDER BY sort_order ASC, created_at ASC`,
      );
  return rows.map(mapStudioComboRow);
}

export async function insertStudioCombo(input: {
  title: string;
  description: string;
  price: number;
  active?: boolean;
}): Promise<StudioCombo> {
  const id = `cmb_${crypto.randomUUID().replace(/-/g, '')}`;
  const now = new Date().toISOString();
  const title = input.title.trim().slice(0, 140);
  const description = input.description.trim().slice(0, 2000);
  const price = Math.max(0, Math.round(input.price * 100) / 100);
  const active = input.active !== false;

  if (!isDatabaseConfigured()) {
    let maxOrder = -1;
    for (const item of memoryStudioCombos.values()) {
      if (item.sortOrder > maxOrder) maxOrder = item.sortOrder;
    }
    const record: MemoryStudioCombo = {
      id,
      title,
      description,
      price,
      active,
      mimeType: null,
      fileSize: 0,
      imageData: null,
      sortOrder: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    memoryStudioCombos.set(id, record);
    return {
      id,
      title,
      description,
      price,
      active,
      hasImage: false,
      imageUrl: null,
      mimeType: null,
      sortOrder: record.sortOrder,
      createdAt: now,
      updatedAt: now,
    };
  }

  const orderRes = await execute<{ next_order: number }>(
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM studio_combos`,
  );
  const sortOrder = Number(orderRes.rows[0]?.next_order ?? 0);

  const { rows } = await execute<DbStudioComboRow>(
    `INSERT INTO studio_combos
       (id, title, description, price, active, mime_type, file_size, image_data, sort_order, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, NULL, 0, NULL, $6, $7, $8)
     RETURNING id, title, description, price, active, mime_type, file_size, sort_order, created_at, updated_at`,
    [id, title, description, price, active ? 1 : 0, sortOrder, now, now],
  );
  return mapStudioComboRow(rows[0]);
}

export async function updateStudioCombo(
  id: string,
  input: {
    title?: string;
    description?: string;
    price?: number;
    active?: boolean;
  },
): Promise<StudioCombo | null> {
  const now = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    const existing = memoryStudioCombos.get(id);
    if (!existing) return null;
    if (typeof input.title === 'string') {
      existing.title = input.title.trim().slice(0, 140);
    }
    if (typeof input.description === 'string') {
      existing.description = input.description.trim().slice(0, 2000);
    }
    if (typeof input.price === 'number' && Number.isFinite(input.price)) {
      existing.price = Math.max(0, Math.round(input.price * 100) / 100);
    }
    if (typeof input.active === 'boolean') {
      existing.active = input.active;
    }
    existing.updatedAt = now;
    const hasImage = Boolean(existing.imageData && existing.mimeType);
    return {
      id: existing.id,
      title: existing.title,
      description: existing.description,
      price: existing.price,
      active: existing.active,
      hasImage,
      imageUrl: hasImage
        ? buildComboImageUrl(existing.id, existing.updatedAt)
        : null,
      mimeType: existing.mimeType,
      sortOrder: existing.sortOrder,
      createdAt: existing.createdAt,
      updatedAt: existing.updatedAt,
    };
  }

  const currentRes = await execute<DbStudioComboRow>(
    `SELECT id, title, description, price, active, mime_type, file_size, sort_order, created_at, updated_at
     FROM studio_combos WHERE id = $1`,
    [id],
  );
  const current = currentRes.rows[0];
  if (!current) return null;

  const title =
    typeof input.title === 'string'
      ? input.title.trim().slice(0, 140)
      : current.title;
  const description =
    typeof input.description === 'string'
      ? input.description.trim().slice(0, 2000)
      : current.description;
  const price =
    typeof input.price === 'number' && Number.isFinite(input.price)
      ? Math.max(0, Math.round(input.price * 100) / 100)
      : Number(current.price);
  const active =
    typeof input.active === 'boolean'
      ? input.active
        ? 1
        : 0
      : Number(current.active);

  const { rows } = await execute<DbStudioComboRow>(
    `UPDATE studio_combos
     SET title = $1, description = $2, price = $3, active = $4, updated_at = $5
     WHERE id = $6
     RETURNING id, title, description, price, active, mime_type, file_size, sort_order, created_at, updated_at`,
    [title, description, price, active, now, id],
  );
  return rows[0] ? mapStudioComboRow(rows[0]) : null;
}

export async function setStudioComboImage(
  id: string,
  input: { mimeType: WorkCatalogMimeType; imageData: Buffer } | null,
): Promise<StudioCombo | null> {
  const now = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    const existing = memoryStudioCombos.get(id);
    if (!existing) return null;
    if (input === null) {
      existing.mimeType = null;
      existing.fileSize = 0;
      existing.imageData = null;
    } else {
      existing.mimeType = input.mimeType;
      existing.fileSize = input.imageData.byteLength;
      existing.imageData = Buffer.from(input.imageData);
    }
    existing.updatedAt = now;
    const hasImage = Boolean(existing.imageData && existing.mimeType);
    return {
      id: existing.id,
      title: existing.title,
      description: existing.description,
      price: existing.price,
      active: existing.active,
      hasImage,
      imageUrl: hasImage
        ? buildComboImageUrl(existing.id, existing.updatedAt)
        : null,
      mimeType: existing.mimeType,
      sortOrder: existing.sortOrder,
      createdAt: existing.createdAt,
      updatedAt: existing.updatedAt,
    };
  }

  const { rows } =
    input === null
      ? await execute<DbStudioComboRow>(
          `UPDATE studio_combos
           SET mime_type = NULL, file_size = 0, image_data = NULL, updated_at = $1
           WHERE id = $2
           RETURNING id, title, description, price, active, mime_type, file_size, sort_order, created_at, updated_at`,
          [now, id],
        )
      : await execute<DbStudioComboRow>(
          `UPDATE studio_combos
           SET mime_type = $1, file_size = $2, image_data = $3, updated_at = $4
           WHERE id = $5
           RETURNING id, title, description, price, active, mime_type, file_size, sort_order, created_at, updated_at`,
          [input.mimeType, input.imageData.byteLength, input.imageData, now, id],
        );
  return rows[0] ? mapStudioComboRow(rows[0]) : null;
}

export async function getStudioComboImageBinary(id: string): Promise<{
  id: string;
  mimeType: WorkCatalogMimeType;
  imageData: Buffer;
  updatedAt: string;
} | null> {
  if (!isDatabaseConfigured()) {
    const found = memoryStudioCombos.get(id);
    if (!found || !found.imageData || !found.mimeType) return null;
    return {
      id: found.id,
      mimeType: found.mimeType,
      imageData: found.imageData,
      updatedAt: found.updatedAt,
    };
  }

  const { rows } = await execute<DbWorkCatalogPhotoBinaryRow>(
    `SELECT id, mime_type, image_data, updated_at
     FROM studio_combos
     WHERE id = $1 AND image_data IS NOT NULL`,
    [id],
  );
  const row = rows[0];
  if (!row || !row.image_data || !row.mime_type) return null;
  return {
    id: row.id,
    mimeType: row.mime_type,
    imageData: Buffer.isBuffer(row.image_data)
      ? row.image_data
      : Buffer.from(row.image_data),
    updatedAt: row.updated_at,
  };
}

export async function deleteStudioCombo(id: string): Promise<boolean> {
  if (!isDatabaseConfigured()) {
    return memoryStudioCombos.delete(id);
  }
  const res = await execute('DELETE FROM studio_combos WHERE id = $1', [id]);
  return (res.rowCount ?? 0) > 0;
}

