import { getSupabase } from '../supabase';
import { ReportHeader, AnalysisRow, Fazenda, TipoPlantio } from '../types';

export const supabaseService = {
  // Fazendas
  async getFazendas() {
    const { data, error } = await getSupabase()
      .from('fazendas')
      .select('*')
      .order('nome');
    if (error) throw error;
    return data;
  },

  async addFazenda(fazenda: Omit<Fazenda, 'createdAt'>) {
    const { data, error } = await getSupabase()
      .from('fazendas')
      .insert([{ ...fazenda, created_at: new Date().toISOString() }])
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  // Tipos de Plantio
  async getTiposPlantio() {
    const { data, error } = await getSupabase()
      .from('tipos_plantio')
      .select('*')
      .order('nome');
    if (error) throw error;
    return data;
  },

  async addTipoPlantio(tipo: Omit<TipoPlantio, 'createdAt'>) {
    const { data, error } = await getSupabase()
      .from('tipos_plantio')
      .insert([{ ...tipo, created_at: new Date().toISOString() }])
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  // Análises
  async saveAnalysis(header: ReportHeader, rows: AnalysisRow[]) {
    // 1. Save Header
    const { error: headerError } = await getSupabase()
      .from('cabecalho_analise')
      .upsert([{
        ...header,
        created_at: header.createdAt || new Date().toISOString()
      }]);
    
    if (headerError) throw headerError;

    // 2. Save Rows
    const { error: rowsError } = await getSupabase()
      .from('controle_qualidade_plantio')
      .upsert(rows.map(row => ({
        ...row,
        id_analise: header.id_analise
      })));

    if (rowsError) throw rowsError;
  },

  async getAnalysisHistory() {
    const { data: headers, error: headersError } = await getSupabase()
      .from('cabecalho_analise')
      .select('*')
      .order('data', { ascending: false });

    if (headersError) throw headersError;

    const fullReports = [];
    for (const header of headers) {
      const { data: rows, error: rowsError } = await getSupabase()
        .from('controle_qualidade_plantio')
        .select('*')
        .eq('id_analise', header.id_analise);
      
      if (rowsError) throw rowsError;
      fullReports.push({ header, rows });
    }

    return fullReports;
  }
};
