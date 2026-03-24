export interface AnalysisRow {
  id_analise: string;
  row_index: number;
  // PARALELISMO
  entrelinha_m: number | null;
  sulco_m_1: number | null;
  sulco_m_2: number | null;
  // PROFUNDIDADE
  espacamento_rebolo_m: number | null;
  menor_rebolo_m: number | null;
  // TAMANHO DO REBOLO
  tamanho_rebolo_1: number | null;
  tamanho_rebolo_2: number | null;
  tamanho_rebolo_3: number | null;
  tamanho_rebolo_4: number | null;
  // GEMAS
  gemas_por_rebolo: number | null;
  total_gemas_metro: number | null;
  // GEMAS INVIÁVEIS
  enraizada: number | null;
  brotada: number | null;
  brocada: number | null;
  danificada: number | null;
  esmagada: number | null;
  outras: number | null;
  // RESULTADO FINAL
  gemas_viaveis_metro: number | null;
}

export interface ReportHeader {
  id_analise: string;
  data: string;
  fazenda: string;
  talhao: string;
  turno: string;
  tipo_plantio: string;
  safra: string;
  createdBy?: string;
  createdAt?: string;
}

export interface Report {
  header: ReportHeader;
  rows: AnalysisRow[];
  createdAt?: string;
}

export interface Fazenda {
  id: string;
  nome: string;
  createdBy?: string;
  createdAt?: string;
}

export interface TipoPlantio {
  id: string;
  nome: string;
  createdBy?: string;
  createdAt?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'admin' | 'user';
  lastSafra?: string;
}

export interface User {
  id: number;
  email: string;
  name: string;
}

export interface Friend {
  id: number;
  email: string;
  name: string;
  status: 'pending' | 'accepted';
  action_user_id: number;
}

export const METAS = {
  entrelinha: 1.50,
  sulco_paralelismo: 0.70,
  sulco_profundidade: 0.50,
  espacamento: 0.30,
  menor_rebolo: 0.50,
  gemas_viaveis: 8.00,
  gemas_rebolo: 4.00,
  total_gemas: 16.00,
};
