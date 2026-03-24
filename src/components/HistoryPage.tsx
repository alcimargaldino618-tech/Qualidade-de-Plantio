import React, { useEffect, useState, useRef } from 'react';
import { db } from '../firebase';
import { collection, query, getDocs, orderBy, where } from 'firebase/firestore';
import { ReportHeader, AnalysisRow, Report } from '../types';
import { Search, FileText, Copy, Download, Calendar, MapPin, ArrowRight, X, CheckCircle, AlertCircle, Loader2, Cloud, ShieldCheck } from 'lucide-react';
import { useAuth } from '../FirebaseProvider';
import { generateAnalysisPDF } from '../utils/pdfGenerator';
import { handleFirestoreError, OperationType } from '../utils/firestoreErrorHandler';
import { supabaseService } from '../services/supabaseService';
import { getSupabase } from '../supabase';

interface HistoryPageProps {
  onOpen: (report: Report) => void;
  onDuplicate: (report: Report) => void;
  compactMode?: boolean;
}

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error';
}

export const HistoryPage: React.FC<HistoryPageProps> = ({ onOpen, onDuplicate, compactMode = false }) => {
  const { user } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [isGoogleConfigured, setIsGoogleConfigured] = useState(true);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isSyncingSupabase, setIsSyncingSupabase] = useState(false);
  const [isSupabaseConfigured, setIsSupabaseConfigured] = useState(false);

  const addToast = (message: string, type: 'success' | 'error') => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  const fetchHistory = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const q = query(
        collection(db, 'cabecalho_analise'),
        orderBy('createdAt', 'desc')
      );
      const querySnapshot = await getDocs(q);
      const headers = querySnapshot.docs.map(doc => doc.data() as ReportHeader);
      
      const fullReports: Report[] = [];
      for (const header of headers) {
        const rowsQ = query(
          collection(db, 'controle_qualidade_plantio'),
          where('id_analise', '==', header.id_analise)
        );
        const rowsSnapshot = await getDocs(rowsQ);
        const rows = rowsSnapshot.docs
          .map(doc => doc.data() as AnalysisRow)
          .sort((a, b) => a.row_index - b.row_index);
        
        fullReports.push({ header, rows });
      }
      
      setReports(fullReports);
    } catch (error) {
      console.error('Erro ao buscar histórico:', error);
      try {
        handleFirestoreError(error, OperationType.LIST, 'cabecalho_analise');
      } catch (e) {
        addToast('Erro de permissão ao carregar histórico.', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
    checkGoogleStatus();
    checkSupabaseStatus();
  }, [user]);

  const checkSupabaseStatus = () => {
    try {
      const url = import.meta.env.VITE_SUPABASE_URL;
      const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
      setIsSupabaseConfigured(!!url && !!key && !url.includes('placeholder'));
    } catch (e) {
      setIsSupabaseConfigured(false);
    }
  };

  const checkGoogleStatus = async () => {
    if (!user) return;
    try {
      const response = await fetch('/api/auth/google/status', {
        headers: { 'x-user-email': user.email || '' }
      });
      const data = await response.json();
      setIsGoogleConnected(data.connected);
      setIsGoogleConfigured(data.configured);
    } catch (error) {
      console.error('Erro ao verificar status Google:', error);
    }
  };

  const handleGoogleConnect = async () => {
    if (!user) return;
    try {
      const response = await fetch('/api/auth/google/url');
      const { url } = await response.json();
      
      const width = 600;
      const height = 700;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;
      
      const authWindow = window.open(
        url,
        'google_auth',
        `width=${width},height=${height},left=${left},top=${top}`
      );

      const handleMessage = async (event: MessageEvent) => {
        if (event.data?.type === 'GOOGLE_AUTH_SUCCESS') {
          const { code } = event.data;
          await fetch('/api/auth/google/token', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'x-user-email': user?.email || ''
            },
            body: JSON.stringify({ code })
          });
          setIsGoogleConnected(true);
          addToast('Google Drive conectado com sucesso!', 'success');
          window.removeEventListener('message', handleMessage);
        }
      };

      window.addEventListener('message', handleMessage);
    } catch (error) {
      console.error('Erro ao conectar Google:', error);
      addToast('Erro ao conectar com Google Drive.', 'error');
    }
  };

  const handleBackupToDrive = async () => {
    if (!isGoogleConfigured) {
      addToast('Erro: GOOGLE_CLIENT_ID ou GOOGLE_CLIENT_SECRET não configurados nos Secrets.', 'error');
      return;
    }

    if (!isGoogleConnected) {
      handleGoogleConnect();
      return;
    }

    setIsBackingUp(true);
    addToast('Iniciando backup para Google Drive...', 'success');

    try {
      const response = await fetch('/api/backup/drive', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-email': user?.email || '' 
        },
        body: JSON.stringify({
          data: reports,
          filename: `backup_estivas_completo_${new Date().toISOString().split('T')[0]}.json`
        })
      });
      
      if (response.ok) {
        addToast('Backup concluído com sucesso no Google Drive!', 'success');
      } else {
        const contentType = response.headers.get('content-type');
        let errorMessage = 'Falha no backup';
        
        if (contentType && contentType.includes('application/json')) {
          const errData = await response.json();
          errorMessage = errData.error || errorMessage;
        } else {
          const text = await response.text();
          console.error('Resposta não-JSON do servidor:', text);
          errorMessage = `Erro do servidor (${response.status})`;
        }
        
        throw new Error(errorMessage);
      }
    } catch (error: any) {
      console.error('Erro no backup:', error);
      addToast(`Erro ao realizar backup: ${error.message}`, 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleGoogleDisconnect = async () => {
    if (!window.confirm('Deseja realmente desconectar sua conta do Google Drive?')) return;
    
    try {
      const response = await fetch('/api/auth/google/disconnect', {
        method: 'POST',
        headers: { 'x-user-email': user?.email || '' }
      });
      
      if (response.ok) {
        setIsGoogleConnected(false);
        addToast('Google Drive desconectado.', 'success');
      }
    } catch (error) {
      console.error('Erro ao desconectar Google:', error);
      addToast('Erro ao desconectar Google Drive.', 'error');
    }
  };

  const handleSyncToSupabase = async () => {
    if (!isSupabaseConfigured) {
      addToast('Supabase não configurado. Verifique VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.', 'error');
      return;
    }

    if (reports.length === 0) {
      addToast('Nenhum relatório para sincronizar.', 'error');
      return;
    }

    setIsSyncingSupabase(true);
    addToast('Iniciando sincronização com Supabase...', 'success');

    let successCount = 0;
    let errorCount = 0;

    try {
      for (const report of reports) {
        try {
          await supabaseService.saveAnalysis(report.header, report.rows);
          successCount++;
        } catch (err) {
          console.error(`Erro ao sincronizar relatório ${report.header.id_analise}:`, err);
          errorCount++;
        }
      }

      if (errorCount === 0) {
        addToast(`${successCount} relatórios sincronizados com sucesso!`, 'success');
      } else {
        addToast(`${successCount} sincronizados, ${errorCount} falharam.`, 'error');
      }
    } catch (error: any) {
      console.error('Erro na sincronização Supabase:', error);
      addToast(`Erro crítico na sincronização: ${error.message}`, 'error');
    } finally {
      setIsSyncingSupabase(false);
    }
  };

  const handleExportPDF = async (report: Report) => {
    setExportingId(report.header.id_analise);
    addToast('Gerando PDF...', 'success');
    
    try {
      generateAnalysisPDF(report.header, report.rows);
      addToast('PDF gerado com sucesso!', 'success');
    } catch (error) {
      console.error('Erro ao exportar PDF:', error);
      addToast('Erro ao gerar PDF.', 'error');
    } finally {
      setExportingId(null);
    }
  };

  const filteredReports = reports.filter(r => {
    const matchesSearch = r.header.fazenda.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         r.header.talhao.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDate = dateFilter ? r.header.data === dateFilter : true;
    return matchesSearch && matchesDate;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-900"></div>
      </div>
    );
  }

  if (compactMode) {
    return (
      <div className="flex flex-col items-center gap-6">
        {/* Toasts */}
        <div className="fixed top-4 right-4 z-50 space-y-2">
          {toasts.map(toast => (
            <div 
              key={toast.id} 
              className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border animate-in slide-in-from-right duration-300 ${
                toast.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {toast.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
              <span className="text-sm font-bold">{toast.message}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col items-center gap-4">
          {/* Supabase Sync Button */}
          <button
            onClick={handleSyncToSupabase}
            disabled={isSyncingSupabase}
            className={`flex items-center gap-3 px-8 py-4 rounded-2xl text-lg font-black transition-all shadow-xl hover:scale-105 active:scale-95 w-full max-w-sm ${
              !isSupabaseConfigured
                ? 'bg-rose-50 text-rose-700 border border-rose-200 cursor-not-allowed'
                : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-600/20'
            } disabled:opacity-50`}
          >
            {isSyncingSupabase ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : !isSupabaseConfigured ? (
              <AlertCircle className="w-6 h-6" />
            ) : (
              <Cloud className="w-6 h-6" />
            )}
            {!isSupabaseConfigured ? 'SUPABASE NÃO CONFIGURADO' : 'SINCRONIZAR COM SUPABASE'}
          </button>

          {/* Google Drive Backup Button */}
          <button
            onClick={handleBackupToDrive}
            disabled={isBackingUp}
            className={`flex items-center gap-3 px-8 py-4 rounded-2xl text-lg font-black transition-all shadow-xl hover:scale-105 active:scale-95 w-full max-w-sm ${
              !isGoogleConfigured
                ? 'bg-rose-50 text-rose-700 border border-rose-200 cursor-not-allowed'
                : isGoogleConnected 
                  ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-600/20' 
                  : 'bg-slate-600 text-white hover:bg-slate-700 shadow-slate-600/20'
            } disabled:opacity-50`}
          >
            {isBackingUp ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : !isGoogleConfigured ? (
              <AlertCircle className="w-6 h-6" />
            ) : isGoogleConnected ? (
              <ShieldCheck className="w-6 h-6" />
            ) : (
              <Cloud className="w-6 h-6" />
            )}
            {!isGoogleConfigured ? 'ERRO DRIVE CONFIG' : isGoogleConnected ? 'GUARDAR AGORA NO DRIVE' : 'CONECTAR GOOGLE DRIVE'}
          </button>
          
          {isGoogleConnected && (
            <button
              onClick={handleGoogleDisconnect}
              className="text-xs font-bold text-gray-400 hover:text-rose-600 transition-colors uppercase tracking-widest"
            >
              Desconectar Conta Google
            </button>
          )}
        </div>

        {!isGoogleConnected && isGoogleConfigured && (
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest max-w-xs">
            * Você será redirecionado para autorizar o acesso ao seu Google Drive.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto p-4 space-y-6">
      {/* Toasts */}
      <div className="fixed top-4 right-4 z-50 space-y-2">
        {toasts.map(toast => (
          <div 
            key={toast.id} 
            className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border animate-in slide-in-from-right duration-300 ${
              toast.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {toast.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            <span className="text-sm font-bold">{toast.message}</span>
            <button onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}>
              <X className="w-4 h-4 opacity-50 hover:opacity-100" />
            </button>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl font-black text-blue-900 uppercase flex items-center gap-2">
            <FileText className="w-6 h-6" /> HISTÓRICO DE ANÁLISES
          </h2>
          
          <div className="flex items-center gap-2">
            <button
              onClick={handleSyncToSupabase}
              disabled={isSyncingSupabase}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                !isSupabaseConfigured
                  ? 'bg-rose-50 text-rose-700 border border-rose-200 cursor-not-allowed'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
              } disabled:opacity-50`}
              title="Sincronizar com Supabase"
            >
              {isSyncingSupabase ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Cloud className="w-4 h-4" />
              )}
              <span className="hidden md:inline">SINCRONIZAR SUPABASE</span>
            </button>

            <button
              onClick={handleBackupToDrive}
              disabled={isBackingUp}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                !isGoogleConfigured
                  ? 'bg-rose-50 text-rose-700 border border-rose-200 cursor-not-allowed'
                  : isGoogleConnected 
                    ? 'bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200' 
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
              } disabled:opacity-50`}
            >
              {isBackingUp ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : !isGoogleConfigured ? (
                <AlertCircle className="w-4 h-4" />
              ) : isGoogleConnected ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Cloud className="w-4 h-4" />
              )}
              <span className="hidden md:inline">
                {!isGoogleConfigured ? 'ERRO DRIVE' : isGoogleConnected ? 'BACKUP NO DRIVE' : 'CONECTAR DRIVE'}
              </span>
            </button>

            {isGoogleConnected && (
              <button
                onClick={handleGoogleDisconnect}
                className="p-2 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                title="Desconectar Google Drive"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="BUSCAR POR FAZENDA OU TALHÃO..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value.toUpperCase())}
              className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10 uppercase font-bold"
            />
          </div>
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="date" 
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-900/10"
            />
          </div>
        </div>

        <div className="space-y-4">
          {filteredReports.length === 0 ? (
            <div className="text-center py-12 text-gray-400 font-medium">
              Nenhuma análise encontrada.
            </div>
          ) : (
            filteredReports.map((report) => (
              <div 
                key={report.header.id_analise}
                className="group bg-white border border-gray-100 rounded-2xl p-4 hover:border-blue-900/30 hover:shadow-md transition-all flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-900 font-black">
                    {report.header.talhao}
                  </div>
                  <div>
                    <h3 className="font-black text-blue-900 uppercase text-sm">{report.header.fazenda}</h3>
                    <div className="flex items-center gap-3 text-[10px] font-bold text-gray-400 uppercase mt-1">
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {report.header.data.split('-').reverse().join('/')}</span>
                      <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> Talhão {report.header.talhao}</span>
                      <span className="bg-gray-100 px-2 py-0.5 rounded text-gray-600">{report.header.turno}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => onOpen(report)}
                    className="p-2.5 text-blue-900 hover:bg-blue-50 rounded-xl transition-colors"
                    title="Abrir"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => onDuplicate(report)}
                    className="p-2.5 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors"
                    title="Duplicar"
                  >
                    <Copy className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => handleExportPDF(report)}
                    disabled={exportingId === report.header.id_analise}
                    className="p-2.5 text-gray-400 hover:bg-gray-50 rounded-xl transition-colors disabled:opacity-50"
                    title="Baixar PDF"
                  >
                    {exportingId === report.header.id_analise ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Download className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Hidden Dashboard for PDF Export removed as we use utility now */}
    </div>
  );
};
