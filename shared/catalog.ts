export type Professional = 'lais' | 'duda';

export type UserRole = 'admin' | 'professional';

export type ReturnOption =
  | '15_days'
  | '20_days'
  | '25_days'
  | '30_days'
  | 'custom_days'
  | 'to_arrange'
  | 'specific_date'
  | 'no_schedule';

export type ReturnStatus = 'waiting' | 'confirmed' | 'not_applicable';

export interface ServiceItem {
  id: string;
  name: string;
  price: number;
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  professional: Professional;
}

export interface AttendanceRecord {
  id: string;
  clientId?: string | null;
  professional: Professional;
  clientName: string;
  whatsapp: string;
  whatsappDigits: string;
  serviceDate: string;
  services: ServiceItem[];
  additionals: string[];
  totalPaid: number;
  commissionRate: number;
  commissionAmount: number;
  returnOption: ReturnOption;
  returnDays: number | null;
  returnDate: string | null;
  preferredTimes: string[];
  returnStatus: ReturnStatus;
  extraReturnServices?: ExtraReturnService[];
  createdAt: string;
  updatedAt: string;
}

export interface ExtraReturnService {
  id: string;
  name: string;
  price: number;
  professional: Professional;
}

export interface ClientSummary {
  key: string;
  clientName: string;
  whatsapp: string;
  whatsappDigits: string;
  totalVisits: number;
  lastVisitDate: string;
  professionals: Professional[];
  attendances: AttendanceRecord[];
}

export const DUDA_SERVICES: ServiceItem[] = [
  { id: 'duda_manutencao', name: 'Manutenção', price: 135 },
  { id: 'duda_alongamento_fibra', name: 'Alongamento em fibra', price: 195 },
  { id: 'duda_alongamento_f1', name: 'Alongamento molde F1', price: 175 },
  { id: 'duda_banho_gel', name: 'Banho de gel', price: 140 },
  { id: 'duda_blindagem', name: 'Blindagem / esmaltação em gel', price: 115 },
  { id: 'duda_manicure_pedicure', name: 'Manicure e pedicure', price: 75 },
  { id: 'duda_manicure', name: 'Manicure', price: 40 },
  { id: 'duda_pedicure', name: 'Pedicure', price: 45 },
  { id: 'duda_spa_pes', name: 'Spa dos pés', price: 95 },
  { id: 'duda_remocao', name: 'Remoção', price: 70 },
];

export const DUDA_ADDITIONALS: string[] = [
  'Reposição de unha faltando',
  'Desenho / decoração',
];

export const DUDA_NAIL_REPLACEMENT_QUANTITIES = [1, 2, 3, 4] as const;
export type NailReplacementQuantity =
  (typeof DUDA_NAIL_REPLACEMENT_QUANTITIES)[number];

export function formatNailReplacementLabel(
  quantity: NailReplacementQuantity,
): string {
  return quantity === 1
    ? 'Reposição de 1 unha'
    : `Reposição de ${quantity} unhas`;
}

export const DUDA_NAIL_REPLACEMENT_LABELS: string[] =
  DUDA_NAIL_REPLACEMENT_QUANTITIES.map((qty) => formatNailReplacementLabel(qty));

export const DUDA_NAIL_DECORATION_OPTIONS = [
  { id: 'none', label: 'Não', storedLabel: null },
  {
    id: 'free',
    label: 'Sim, grátis',
    storedLabel: 'Decoração: sem cobrança',
  },
  {
    id: 'paid',
    label: 'Sim, paga',
    storedLabel: 'Decoração: com cobrança adicional',
  },
] as const;

export type NailDecorationOption =
  (typeof DUDA_NAIL_DECORATION_OPTIONS)[number]['id'];

export const WORK_CATALOG_CATEGORIES = [
  { id: 'volume_brasileiro', label: 'Volume Brasileiro' },
  { id: 'volume_5d', label: 'Volume 5D' },
  { id: 'fox_express', label: 'Fox Express' },
  { id: '5d_express', label: '5D Express' },
  { id: '6d_express', label: '6D Express' },
] as const;

export type WorkCatalogCategoryId =
  (typeof WORK_CATALOG_CATEGORIES)[number]['id'];

export function isWorkCatalogCategoryId(
  value: unknown,
): value is WorkCatalogCategoryId {
  return (
    typeof value === 'string' &&
    WORK_CATALOG_CATEGORIES.some((cat) => cat.id === value)
  );
}

export function getWorkCatalogCategoryLabel(
  categoryId: WorkCatalogCategoryId,
): string {
  return (
    WORK_CATALOG_CATEGORIES.find((cat) => cat.id === categoryId)?.label ??
    categoryId
  );
}

export const LASH_CATALOG_MODELS = [
  { id: 'volume_brasileiro', label: 'Volume Brasileiro' },
  { id: 'volume_brasileiro_express', label: 'Volume Brasileiro Express' },
  { id: 'volume_5d', label: 'Volume 5D' },
  { id: 'volume_5d_express', label: 'Volume 5D Express' },
  { id: 'volume_6d_express', label: 'Volume 6D Express' },
  { id: 'fox', label: 'Fox' },
] as const;

export type LashCatalogModelId = (typeof LASH_CATALOG_MODELS)[number]['id'];

export function isLashCatalogModelId(
  value: unknown,
): value is LashCatalogModelId {
  return (
    typeof value === 'string' &&
    LASH_CATALOG_MODELS.some((model) => model.id === value)
  );
}

export function getLashCatalogModelLabel(modelId: LashCatalogModelId): string {
  return (
    LASH_CATALOG_MODELS.find((model) => model.id === modelId)?.label ?? modelId
  );
}

export const PROCEDURE_TOPICS = [
  {
    id: 'aplicacao',
    title: 'Como é feita a aplicação?',
    shortDescription:
      'Entenda como os fios são acoplados delicadamente aos cílios naturais.',
  },
  {
    id: 'cuidados',
    title: 'Cuidados em casa',
    shortDescription:
      'Como higienizar, qual shampoo usar, como lavar, secar e pentear.',
  },
  {
    id: 'manutencao',
    title: 'Como funciona a manutenção e por que ela é importante?',
    shortDescription:
      'Prazo ideal de retorno (15 a 20 dias) e quando fazer uma nova aplicação.',
  },
] as const;

export type ProcedureTopicId = (typeof PROCEDURE_TOPICS)[number]['id'];

export function isProcedureTopicId(value: unknown): value is ProcedureTopicId {
  return (
    typeof value === 'string' &&
    PROCEDURE_TOPICS.some((topic) => topic.id === value)
  );
}

export const DUDA_NAIL_DECORATION_LABELS: string[] =
  DUDA_NAIL_DECORATION_OPTIONS.flatMap((opt) =>
    opt.storedLabel ? [opt.storedLabel] : [],
  );

export type LashAttendanceType = 'Aplicação' | 'Manutenção';

export const LAIS_LASH_TYPE_SERVICE_IDS: string[] = [
  'lais_volume_brasileiro',
  'lais_volume_brasileiro_express',
  'lais_5d',
  'lais_5d_express',
  'lais_volume_6d',
  'lais_fox',
];

export const LAIS_SERVICES: ServiceItem[] = [
  { id: 'lais_volume_brasileiro', name: 'Volume Brasileiro', price: 150 },
  { id: 'lais_volume_brasileiro_express', name: 'Volume Brasileiro Expresso', price: 100 },
  { id: 'lais_5d', name: '5D', price: 160 },
  { id: 'lais_5d_express', name: '5D Expresso', price: 135 },
  { id: 'lais_volume_6d', name: 'Volume 6D', price: 170 },
  { id: 'lais_fox', name: 'Fox', price: 160 },
  { id: 'lais_efeito_sirena', name: 'Efeito sirena', price: 135 },
  { id: 'lais_sobrancelha', name: 'Sobrancelha', price: 35 },
  { id: 'lais_henna', name: 'Henna', price: 50 },
  { id: 'lais_buco', name: 'Buço', price: 15 },
  { id: 'lais_epilacao_facial', name: 'Epilação facial', price: 50 },
];

export const TIME_SLOTS: string[] = ['Manhã', 'Tarde', 'Noite'];

export const RETURN_PERIOD_OPTIONS = [
  'Manhã',
  'Tarde',
  'Noite',
  'Qualquer período',
] as const;

export type ReturnPeriod = (typeof RETURN_PERIOD_OPTIONS)[number];

export const RETURN_ANY_TIME_LABEL = 'Qualquer horário';
export const RETURN_WHATSAPP_TIME_LABEL = 'Combinar pelo WhatsApp';

export const RETURN_AVAILABLE_HOURS: string[] = [
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
  '13:00',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
  '18:00',
  '18:30',
  '19:00',
  '19:30',
  '20:00',
];

export const RETURN_HOUR_OPTIONS_BY_PERIOD: Record<ReturnPeriod, string[]> = {
  Manhã: ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30'],
  Tarde: [
    '12:00',
    '12:30',
    '13:00',
    '13:30',
    '14:00',
    '14:30',
    '15:00',
    '15:30',
    '16:00',
    '16:30',
    '17:00',
    '17:30',
  ],
  Noite: ['18:00', '18:30', '19:00', '19:30', '20:00'],
  'Qualquer período': RETURN_AVAILABLE_HOURS,
};

export function isValidHHMMTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

export function formatPreferredScheduleSummary(
  preferredTimes: string[],
): string | null {
  if (!Array.isArray(preferredTimes) || preferredTimes.length === 0) {
    return null;
  }
  const hasAnyTime = preferredTimes.some(
    (item) => item.trim() === RETURN_ANY_TIME_LABEL,
  );
  const hasWhatsappTime = preferredTimes.some(
    (item) => item.trim() === RETURN_WHATSAPP_TIME_LABEL,
  );
  const period = preferredTimes.find((item) =>
    (RETURN_PERIOD_OPTIONS as readonly string[]).includes(item),
  );
  const hours = preferredTimes.filter((item) => isValidHHMMTime(item));
  if (hasWhatsappTime && hours.length === 0 && !period) {
    return RETURN_WHATSAPP_TIME_LABEL;
  }
  if (hasAnyTime && hours.length === 0 && !period) {
    return RETURN_ANY_TIME_LABEL;
  }
  const parts: string[] = [];
  if (period) parts.push(period);
  if (hours.length > 0) parts.push(hours.join(', '));
  if (parts.length === 0) {
    const fallback = preferredTimes.map((s) => s.trim()).filter(Boolean);
    return fallback.length > 0 ? fallback.join(', ') : null;
  }
  return parts.join(' · ');
}

export interface ReturnOptionMeta {
  value: ReturnOption;
  label: string;
  days: number | null;
}

export const STUDIO_RETURN_OPTIONS: ReturnOptionMeta[] = [
  { value: '15_days', label: '15 dias', days: 15 },
  { value: '20_days', label: '20 dias', days: 20 },
  { value: '25_days', label: '25 dias', days: 25 },
  { value: '30_days', label: '30 dias', days: 30 },
  { value: 'custom_days', label: 'Quantidade de dias', days: null },
  {
    value: 'specific_date',
    label: 'Escolher uma data específica',
    days: null,
  },
  {
    value: 'to_arrange',
    label: 'Confirme sua data pelo WhatsApp',
    days: null,
  },
  { value: 'no_schedule', label: 'Não desejo agendar no momento', days: null },
];

export const DUDA_RETURN_OPTIONS: ReturnOptionMeta[] = STUDIO_RETURN_OPTIONS;

export const LAIS_RETURN_OPTIONS: ReturnOptionMeta[] = STUDIO_RETURN_OPTIONS;

export type ServiceCategoryId =
  | 'extensao_cilios'
  | 'sobrancelhas'
  | 'epilacao_facial_buco'
  | 'alongamento_unhas'
  | 'manicure_pedicure'
  | 'procedimentos_gel'
  | 'spa_pes';

export interface ServiceCategoryMeta {
  id: ServiceCategoryId;
  label: string;
  professional: Professional;
}

export const SERVICE_CATEGORIES: ServiceCategoryMeta[] = [
  { id: 'extensao_cilios', label: 'Extensão de cílios', professional: 'lais' },
  { id: 'sobrancelhas', label: 'Sobrancelhas', professional: 'lais' },
  {
    id: 'epilacao_facial_buco',
    label: 'Epilação facial e buço',
    professional: 'lais',
  },
  { id: 'alongamento_unhas', label: 'Alongamento de unhas', professional: 'duda' },
  { id: 'manicure_pedicure', label: 'Manicure e pedicure', professional: 'duda' },
  { id: 'procedimentos_gel', label: 'Procedimentos em gel', professional: 'duda' },
  { id: 'spa_pes', label: 'Spa dos pés', professional: 'duda' },
];

export function getServiceCategoriesForProfessional(
  professional?: Professional,
): ServiceCategoryMeta[] {
  if (!professional) return SERVICE_CATEGORIES;
  return SERVICE_CATEGORIES.filter((cat) => cat.professional === professional);
}

const CATEGORY_PROFESSIONAL_MAP: Record<ServiceCategoryId, Professional> = {
  extensao_cilios: 'lais',
  sobrancelhas: 'lais',
  epilacao_facial_buco: 'lais',
  alongamento_unhas: 'duda',
  manicure_pedicure: 'duda',
  procedimentos_gel: 'duda',
  spa_pes: 'duda',
};

const SERVICE_ID_CATEGORY_MAP: Record<string, ServiceCategoryId> = {
  lais_volume_brasileiro: 'extensao_cilios',
  lais_volume_brasileiro_express: 'extensao_cilios',
  lais_5d: 'extensao_cilios',
  lais_5d_express: 'extensao_cilios',
  lais_volume_6d: 'extensao_cilios',
  lais_fox: 'extensao_cilios',
  lais_efeito_sirena: 'extensao_cilios',
  lais_sobrancelha: 'sobrancelhas',
  lais_henna: 'sobrancelhas',
  lais_buco: 'epilacao_facial_buco',
  lais_epilacao_facial: 'epilacao_facial_buco',
  duda_alongamento_fibra: 'alongamento_unhas',
  duda_alongamento_f1: 'alongamento_unhas',
  duda_manutencao: 'alongamento_unhas',
  duda_remocao: 'alongamento_unhas',
  duda_manicure_pedicure: 'manicure_pedicure',
  duda_manicure: 'manicure_pedicure',
  duda_pedicure: 'manicure_pedicure',
  duda_banho_gel: 'procedimentos_gel',
  duda_blindagem: 'procedimentos_gel',
  duda_spa_pes: 'spa_pes',
};

export function classifyServiceCategory(
  service: { id?: string; name?: string },
  professional?: Professional,
): ServiceCategoryId | null {
  let resolved: ServiceCategoryId | null = null;

  if (service.id && SERVICE_ID_CATEGORY_MAP[service.id]) {
    resolved = SERVICE_ID_CATEGORY_MAP[service.id];
  } else {
    const norm = (service.name ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (!norm) return null;

    if (
      norm.includes('volume brasileiro') ||
      norm.includes('5d') ||
      norm.includes('6d') ||
      norm.includes('fox') ||
      norm.includes('sirena') ||
      norm.includes('cilios')
    ) {
      resolved = 'extensao_cilios';
    } else if (norm.includes('sobrancelha') || norm.includes('henna')) {
      resolved = 'sobrancelhas';
    } else if (norm.includes('epilacao') || norm.includes('buco')) {
      resolved = 'epilacao_facial_buco';
    } else if (norm.includes('spa dos pes') || norm.includes('spa')) {
      resolved = 'spa_pes';
    } else if (
      norm.includes('banho de gel') ||
      norm.includes('blindagem') ||
      norm.includes('esmaltacao em gel')
    ) {
      resolved = 'procedimentos_gel';
    } else if (norm.includes('manicure') || norm.includes('pedicure')) {
      resolved = 'manicure_pedicure';
    } else if (
      norm.includes('alongamento') ||
      norm.includes('fibra') ||
      norm.includes('molde f1') ||
      norm.includes('remocao') ||
      (norm.includes('manutencao') && professional !== 'lais')
    ) {
      resolved = 'alongamento_unhas';
    } else if (norm.includes('manutencao') && professional === 'lais') {
      resolved = 'extensao_cilios';
    }
  }

  if (!resolved) return null;
  if (professional && CATEGORY_PROFESSIONAL_MAP[resolved] !== professional) {
    return null;
  }

  return resolved;
}

export function getServicesCatalog(professional: Professional): ServiceItem[] {
  return professional === 'duda' ? DUDA_SERVICES : LAIS_SERVICES;
}

export function findStudioServiceById(
  serviceId: string,
): ExtraReturnService | null {
  const laisMatch = LAIS_SERVICES.find((item) => item.id === serviceId);
  if (laisMatch) {
    return { ...laisMatch, professional: 'lais' };
  }
  const dudaMatch = DUDA_SERVICES.find((item) => item.id === serviceId);
  if (dudaMatch) {
    return { ...dudaMatch, professional: 'duda' };
  }
  return null;
}

export function getReturnOptionLabel(
  option: ReturnOption,
  professional?: Professional,
): string {
  if (option === 'custom_days') {
    return 'Data calculada';
  }
  if (option === 'specific_date') {
    return 'Data específica';
  }
  const list =
    professional === 'lais' ? LAIS_RETURN_OPTIONS : DUDA_RETURN_OPTIONS;
  const found = list.find((item) => item.value === option);
  return found ? found.label : option;
}

export function getReturnStatusLabel(status: ReturnStatus): string {
  switch (status) {
    case 'waiting':
      return 'Aguardando confirmação';
    case 'confirmed':
      return 'Confirmado';
    default:
      return 'Sem retorno agendado';
  }
}

export function getLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getBrazilTodayISO(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

export function addDaysToISO(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const dt = new Date(year, month - 1, day + days);
  return getLocalDateISO(dt);
}

export function calculateReturnDateISO(serviceDate: string, days: number): string {
  const parts = serviceDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return serviceDate;
  }
  const [year, month, day] = parts;
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  if (dt.getUTCDay() === 0) {
    dt.setUTCDate(dt.getUTCDate() - 1);
  }
  const outYear = dt.getUTCFullYear();
  const outMonth = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const outDay = String(dt.getUTCDate()).padStart(2, '0');
  return `${outYear}-${outMonth}-${outDay}`;
}

export function formatDateBR(isoDate: string | null): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatBrazilTimeBR(
  isoTimestamp: string | null | undefined,
): string {
  if (!isoTimestamp) return '—';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function extractDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function normalizeWhatsAppDigits(value: string): string {
  let digits = extractDigits(value);
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  if ((digits.length === 11 || digits.length === 12) && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits;
}

export function formatBrazilPhone(value: string): string {
  let digits = extractDigits(value);
  if (digits.length >= 12 && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  if (digits.length >= 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  digits = digits.slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function buildWhatsAppLink(phone: string, message?: string): string {
  let digits = extractDigits(phone);
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  const base = `https://wa.me/${digits}`;
  if (message && message.trim().length > 0) {
    return `${base}?text=${encodeURIComponent(message)}`;
  }
  return base;
}

export function parseCurrencyInput(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return 0;

  // Handle Brazilian formatting like "1.250,50" or "200,00" or "200.50"
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let normalized = cleaned;
  if (lastComma > lastDot) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma && lastComma !== -1) {
    normalized = cleaned.replace(/,/g, '');
  } else {
    normalized = cleaned.replace(',', '.');
  }

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100) / 100;
}
