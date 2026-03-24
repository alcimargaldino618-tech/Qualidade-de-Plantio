import React, { useState, useEffect } from 'react';
import { AnalysisRow, ReportHeader, METAS, Fazenda, TipoPlantio } from '../types';
import { Save, ArrowLeft, X, CheckCircle, AlertCircle, FileText, Plus, Search, Pencil } from 'lucide-react';
import { db } from '../firebase';
import { collection, doc, writeBatch, getDocs, query, orderBy, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../FirebaseProvider';
import { v4 as uuidv4 } from 'uuid';
import { generateAnalysisPDF } from '../utils/pdfGenerator';
import { handleFirestoreError, OperationType } from '../utils/firestoreErrorHandler';
import { supabaseService } from '../services/supabaseService';

interface QualityControlFormProps {
  onBack: () => void;
  initialData?: { header: ReportHeader; rows: AnalysisRow[] };
}

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error';
}

export const QualityControlForm: React.FC<QualityControlFormProps> = ({ onBack, initialData }) => {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [fazendas, setFazendas] = useState<Fazenda[]>([]);
  const [showNewFazendaModal, setShowNewFazendaModal] = useState(false);
  const [newFazendaNome, setNewFazendaNome] = useState('');
  const [editingFazendaId, setEditingFazendaId] = useState<string | null>(null);
  const [isSavingFazenda, setIsSavingFazenda] = useState(false);
  const [showFazendaDropdown, setShowFazendaDropdown] = useState(false);
  const [fazendaSearch, setFazendaSearch] = useState('');

  const [tiposPlantio, setTiposPlantio] = useState<TipoPlantio[]>([]);
  const [showNewTipoPlantioModal, setShowNewTipoPlantioModal] = useState(false);
  const [newTipoPlantioNome, setNewTipoPlantioNome] = useState('');
  const [editingTipoPlantioId, setEditingTipoPlantioId] = useState<string | null>(null);
  const [isSavingTipoPlantio, setIsSavingTipoPlantio] = useState(false);
  const [showTipoPlantioDropdown, setShowTipoPlantioDropdown] = useState(false);
  const [tipoPlantioSearch, setTipoPlantioSearch] = useState('');
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [autoBackupDrive, setAutoBackupDrive] = useState(false);

  const [header, setHeader] = useState<ReportHeader>(() => {
    if (initialData?.header) {
      const h = initialData.header as any;
      return {
        ...initialData.header,
        tipo_plantio: h.tipo_plantio || h.tipo_teste || 'PLANTIO MECANIZADO'
      };
    }
    return {
      id_analise: uuidv4(),
      data: new Date().toISOString().split('T')[0],
      fazenda: '',
      talhao: '',
      turno: 'TURNO A',
      tipo_plantio: 'PLANTIO MECANIZADO',
      safra: '25/26'
    };
  });

  useEffect(() => {
    fetchFazendas();
    fetchTiposPlantio();
    checkGoogleStatus();
  }, []);

  const checkGoogleStatus = async () => {
    if (!user) return;
    try {
      const response = await fetch('/api/auth/google/status', {
        headers: { 'x-user-email': user.email || '' }
      });
      const data = await response.json();
      setIsGoogleConnected(data.connected);
      // Default to true if connected
      if (data.connected) setAutoBackupDrive(true);
    } catch (error) {
      console.error('Erro ao verificar status Google:', error);
    }
  };

  useEffect(() => {
    if (profile?.lastSafra && !initialData) {
      setHeader(prev => ({ ...prev, safra: profile.lastSafra }));
    }
  }, [profile, initialData]);

  const updateLastSafra = async (safra: string) => {
    if (!user) return;
    try {
      const profileRef = doc(db, 'users', user.uid);
      await updateDoc(profileRef, { lastSafra: safra });
    } catch (error) {
      console.error('Erro ao atualizar última safra:', error);
    }
  };

  const fetchFazendas = async () => {
    try {
      const q = query(collection(db, 'fazendas'), orderBy('nome', 'asc'));
      const snapshot = await getDocs(q);
      const firebaseList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Fazenda));
      
      let supabaseList: Fazenda[] = [];
      try {
        supabaseList = await supabaseService.getFazendas();
      } catch (e) {
        console.warn('Supabase fetch fazendas failed:', e);
      }

      // Merge and deduplicate by name
      const combined = [...firebaseList, ...supabaseList];
      const unique = Array.from(new Map(combined.map(item => [item.nome, item])).values());
      setFazendas(unique.sort((a, b) => a.nome.localeCompare(b.nome)));
    } catch (error) {
      console.error('Erro ao buscar fazendas:', error);
      handleFirestoreError(error, OperationType.LIST, 'fazendas');
    }
  };

  const fetchTiposPlantio = async () => {
    try {
      const q = query(collection(db, 'tipos_plantio'), orderBy('nome', 'asc'));
      const snapshot = await getDocs(q);
      const firebaseList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TipoPlantio));
      
      let supabaseList: TipoPlantio[] = [];
      try {
        supabaseList = await supabaseService.getTiposPlantio();
      } catch (e) {
        console.warn('Supabase fetch tipos_plantio failed:', e);
      }

      // Merge and deduplicate by name
      const combined = [...firebaseList, ...supabaseList];
      const unique = Array.from(new Map(combined.map(item => [item.nome, item])).values());
      setTiposPlantio(unique.sort((a, b) => a.nome.localeCompare(b.nome)));
    } catch (error) {
      console.error('Erro ao buscar tipos de plantio:', error);
      handleFirestoreError(error, OperationType.LIST, 'tipos_plantio');
    }
  };

  const handleCreateFazenda = async () => {
    if (!user || !newFazendaNome.trim()) return;
    
    setIsSavingFazenda(true);
    try {
      if (editingFazendaId) {
        const fazendaRef = doc(db, 'fazendas', editingFazendaId);
        await updateDoc(fazendaRef, {
          nome: newFazendaNome.trim().toUpperCase(),
          updatedBy: user.uid,
          updatedAt: new Date().toISOString()
        });
        addToast('Fazenda atualizada com sucesso!', 'success');
      } else {
        const id = uuidv4();
        const fazendaRef = doc(db, 'fazendas', id);
        await setDoc(fazendaRef, {
          id,
          nome: newFazendaNome.trim().toUpperCase(),
          createdBy: user.uid,
          createdAt: new Date().toISOString()
        });
        addToast('Fazenda cadastrada com sucesso!', 'success');
        
        // Save to Supabase
        try {
          await supabaseService.addFazenda({
            id,
            nome: newFazendaNome.trim().toUpperCase(),
            createdBy: user.uid
          });
        } catch (e) {
          console.warn('Supabase save fazenda failed:', e);
        }
      }
      
      setNewFazendaNome('');
      setEditingFazendaId(null);
      setShowNewFazendaModal(false);
      await fetchFazendas();
      setHeader(prev => ({ ...prev, fazenda: newFazendaNome.trim().toUpperCase() }));
    } catch (error) {
      console.error('Erro ao salvar fazenda:', error);
      addToast('Erro ao salvar fazenda.', 'error');
      handleFirestoreError(error, OperationType.WRITE, 'fazendas');
    } finally {
      setIsSavingFazenda(false);
    }
  };

  const handleEditFazenda = (e: React.MouseEvent, fazenda: Fazenda) => {
    e.stopPropagation();
    setEditingFazendaId(fazenda.id);
    setNewFazendaNome(fazenda.nome);
    setShowNewFazendaModal(true);
  };

  const handleCreateTipoPlantio = async () => {
    if (!user || !newTipoPlantioNome.trim()) return;
    
    setIsSavingTipoPlantio(true);
    try {
      if (editingTipoPlantioId) {
        const ref = doc(db, 'tipos_plantio', editingTipoPlantioId);
        await updateDoc(ref, {
          nome: newTipoPlantioNome.trim().toUpperCase(),
          updatedBy: user.uid,
          updatedAt: new Date().toISOString()
        });
        addToast('Tipo de plantio atualizado!', 'success');
      } else {
        const id = uuidv4();
        const ref = doc(db, 'tipos_plantio', id);
        await setDoc(ref, {
          id,
          nome: newTipoPlantioNome.trim().toUpperCase(),
          createdBy: user.uid,
          createdAt: new Date().toISOString()
        });
        addToast('Tipo de plantio cadastrado!', 'success');
        
        // Save to Supabase
        try {
          await supabaseService.addTipoPlantio({
            id,
            nome: newTipoPlantioNome.trim().toUpperCase(),
            createdBy: user.uid
          });
        } catch (e) {
          console.warn('Supabase save tipo_plantio failed:', e);
        }
      }
      
      setNewTipoPlantioNome('');
      setEditingTipoPlantioId(null);
      setShowNewTipoPlantioModal(false);
      await fetchTiposPlantio();
      setHeader(prev => ({ ...prev, tipo_plantio: newTipoPlantioNome.trim().toUpperCase() }));
    } catch (error) {
      console.error('Erro ao salvar tipo de plantio:', error);
      addToast('Erro ao salvar tipo de plantio.', 'error');
      handleFirestoreError(error, OperationType.WRITE, 'tipos_plantio');
    } finally {
      setIsSavingTipoPlantio(false);
    }
  };

  const handleEditTipoPlantio = (e: React.MouseEvent, item: TipoPlantio) => {
    e.stopPropagation();
    setEditingTipoPlantioId(item.id);
    setNewTipoPlantioNome(item.nome);
    setShowNewTipoPlantioModal(true);
  };

  const addToast = (message: string, type: 'success' | 'error') => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  const [rows, setRows] = useState<AnalysisRow[]>(initialData?.rows || 
    Array.from({ length: 30 }, (_, i) => ({
      id_analise: header.id_analise,
      row_index: i + 1,
      entrelinha_m: null,
      sulco_m_1: null,
      sulco_m_2: METAS.sulco_paralelismo,
      espacamento_rebolo_m: null,
      menor_rebolo_m: null,
      tamanho_rebolo_1: null,
      tamanho_rebolo_2: null,
      tamanho_rebolo_3: null,
      tamanho_rebolo_4: null,
      gemas_por_rebolo: null,
      total_gemas_metro: null,
      enraizada: null,
      brotada: null,
      brocada: null,
      danificada: null,
      esmagada: null,
      outras: null,
      gemas_viaveis_metro: null
    }))
  );

  const handleHeaderChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    
    if (name === 'talhao') {
      // Only allow numbers and max 3 digits
      const onlyNums = value.replace(/[^0-9]/g, '').slice(0, 3);
      setHeader(prev => ({ ...prev, [name]: onlyNums }));
      return;
    }

    const upperValue = value.toUpperCase();
    setHeader(prev => ({ ...prev, [name]: upperValue }));

    if (name === 'safra') {
      updateLastSafra(upperValue);
    }
  };

  const handleTalhaoBlur = () => {
    if (header.talhao && header.talhao.length > 0) {
      const padded = header.talhao.padStart(3, '0');
      setHeader(prev => ({ ...prev, talhao: padded }));
    }
  };

  const handleRowChange = (index: number, field: keyof AnalysisRow, value: string) => {
    const numValue = value === '' ? null : parseFloat(value);
    const newRows = [...rows];
    newRows[index] = { ...newRows[index], [field]: numValue };
    
    // Recalculate Gemas Viáveis
    if (field === 'total_gemas_metro' || field === 'enraizada' || field === 'brotada' || field === 'brocada' || field === 'danificada' || field === 'esmagada' || field === 'outras') {
      const row = newRows[index];
      const total = row.total_gemas_metro || 0;
      const inviaveis = (row.enraizada || 0) + (row.brotada || 0) + (row.brocada || 0) + (row.danificada || 0) + (row.esmagada || 0) + (row.outras || 0);
      newRows[index].gemas_viaveis_metro = total - inviaveis;
    }

    // Recalculate Gemas por Rebolo (P/reb.)
    if (field === 'total_gemas_metro' || field === 'menor_rebolo_m' || field === 'tamanho_rebolo_1' || field === 'tamanho_rebolo_2' || field === 'tamanho_rebolo_3' || field === 'tamanho_rebolo_4') {
      const row = newRows[index];
      const totalGemas = row.total_gemas_metro || 0;
      const reboloFields = [
        row.menor_rebolo_m,
        row.tamanho_rebolo_1,
        row.tamanho_rebolo_2,
        row.tamanho_rebolo_3,
        row.tamanho_rebolo_4
      ];
      const reboloCount = reboloFields.filter(v => v !== null && v > 0).length;
      newRows[index].gemas_por_rebolo = reboloCount > 0 ? parseFloat((totalGemas / reboloCount).toFixed(2)) : 0;
    }

    setRows(newRows);
  };

  const calculateStats = (field: keyof AnalysisRow, meta: number) => {
    const values = rows.map(r => r[field] as number).filter(v => v !== null);
    const media = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    const porcentagem = meta > 0 ? (media / meta) * 100 : 0;
    const relatorio = media - meta;
    return { media, porcentagem, relatorio };
  };

  const handleSave = async (skipRedirect = false) => {
    if (!user) return false;
    if (!header.fazenda || !header.talhao) {
      addToast('Por favor, preencha Fazenda e Talhão.', 'error');
      return false;
    }

    setLoading(true);
    try {
      const batch = writeBatch(db);
      
      const headerRef = doc(db, 'cabecalho_analise', header.id_analise);
      batch.set(headerRef, {
        ...header,
        createdBy: user.uid,
        createdAt: new Date().toISOString()
      });

      rows.forEach(row => {
        const rowId = `${header.id_analise}_${row.row_index}`;
        const rowRef = doc(db, 'controle_qualidade_plantio', rowId);
        batch.set(rowRef, { ...row, id_analise: header.id_analise });
      });

      await batch.commit();

      // Backup to Google Drive if requested
      if (autoBackupDrive && isGoogleConnected) {
        try {
          const response = await fetch('/api/backup/drive', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'x-user-email': user.email || '' 
            },
            body: JSON.stringify({
              data: { header, rows },
              filename: `analise_${header.fazenda}_${header.talhao}_${new Date().toISOString().split('T')[0]}.json`
            })
          });

          if (response.ok) {
            addToast('Backup automático concluído no Google Drive!', 'success');
          } else {
            const contentType = response.headers.get('content-type');
            let errorMessage = 'Falha no backup automático';
            
            if (contentType && contentType.includes('application/json')) {
              const errData = await response.json();
              errorMessage = errData.error || errorMessage;
            } else {
              const text = await response.text();
              console.error('Resposta não-JSON do servidor (auto-backup):', text);
              errorMessage = `Erro do servidor (${response.status})`;
            }
            
            addToast(errorMessage, 'error');
          }
        } catch (driveError) {
          console.warn('Google Drive backup failed:', driveError);
          addToast('Erro de conexão ao realizar backup automático', 'error');
        }
      }

      // Dual Save to Supabase (if configured)
      try {
        await supabaseService.saveAnalysis({
          ...header,
          createdBy: user.uid,
          createdAt: new Date().toISOString()
        }, rows);
      } catch (supabaseError) {
        console.warn('Supabase save failed, but Firebase succeeded:', supabaseError);
        // We don't fail the whole operation if Supabase fails, as it might not be configured yet
      }

      addToast('Análise salva com sucesso!', 'success');
      if (!skipRedirect) {
        setTimeout(onBack, 1500);
      }
      return true;
    } catch (error) {
      console.error('Erro ao salvar:', error);
      try {
        handleFirestoreError(error, OperationType.WRITE, 'batch_save');
      } catch (e) {
        // If it's a permission error, it will be rethrown as JSON and caught by ErrorBoundary
        // If not, we just show the toast
        addToast('Erro de permissão ao salvar análise.', 'error');
      }
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleExportPDF = async () => {
    const saved = await handleSave(true);
    if (!saved) return;

    addToast('Gerando PDF...', 'success');
    try {
      generateAnalysisPDF(header, rows);
      addToast('PDF baixado com sucesso!', 'success');
    } catch (error) {
      console.error('Erro ao gerar PDF:', error);
      addToast('Erro ao gerar PDF.', 'error');
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto p-4 space-y-6">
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

      <div className="flex items-center justify-between">
        <button onClick={onBack} className="flex items-center gap-2 text-blue-900 font-bold hover:underline">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </button>
        <div className="flex items-center gap-3">
          {isGoogleConnected && (
            <label className="flex items-center gap-2 bg-white/50 px-3 py-2 rounded-xl border border-blue-100 cursor-pointer hover:bg-white transition-colors">
              <input 
                type="checkbox" 
                checked={autoBackupDrive} 
                onChange={(e) => setAutoBackupDrive(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-blue-900 focus:ring-blue-900"
              />
              <span className="text-[10px] font-black text-blue-900 uppercase">Backup no Drive</span>
            </label>
          )}
          <button 
            onClick={handleExportPDF} 
            disabled={loading}
            className="flex items-center gap-2 bg-blue-900 text-white px-6 py-2 rounded-xl font-bold hover:bg-blue-800 transition-colors shadow-lg disabled:opacity-50"
          >
            <FileText className="w-4 h-4" /> BAIXAR PDF
          </button>
          <button 
            onClick={() => handleSave()} 
            disabled={loading}
            className="flex items-center gap-2 bg-emerald-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-emerald-700 transition-colors shadow-lg disabled:opacity-50"
          >
            <Save className="w-4 h-4" /> {loading ? 'Salvando...' : 'SALVAR ANÁLISE'}
          </button>
        </div>
      </div>

      {/* Header Section */}
      <div className="bg-[#15803d] rounded-t-3xl p-6 text-white shadow-lg">
        <h2 className="text-xl font-black uppercase tracking-tighter text-center mb-6 whitespace-nowrap overflow-hidden text-ellipsis">
          {header.tipo_plantio || 'PLANTIO'}
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase opacity-70">Data</label>
            <input type="date" name="data" value={header.data} onChange={handleHeaderChange} className="w-full bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:bg-white/20" />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase opacity-70">Fazenda</label>
            <div className="flex-1 relative">
              <button 
                type="button"
                onClick={() => setShowFazendaDropdown(!showFazendaDropdown)}
                className="w-full flex items-center justify-between bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:bg-white/20 transition-all"
              >
                <span className={header.fazenda ? 'text-white' : 'text-white/40'}>
                  {header.fazenda || 'Selecione...'}
                </span>
                <Search className="w-3 h-3 opacity-50" />
              </button>

              {showFazendaDropdown && (
                <>
                  <div 
                    className="fixed inset-0 z-[70]" 
                    onClick={() => setShowFazendaDropdown(false)}
                  />
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-xl shadow-2xl border border-gray-100 z-[80] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="p-2 border-b border-gray-50">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400" />
                        <input 
                          type="text"
                          placeholder="Pesquisar fazenda..."
                          value={fazendaSearch}
                          onChange={(e) => setFazendaSearch(e.target.value.toUpperCase())}
                          className="w-full pl-8 pr-10 py-2 bg-gray-50 border-none rounded-lg text-xs font-bold text-blue-900 focus:ring-0 uppercase"
                          autoFocus
                          onClick={(e) => e.stopPropagation()}
                        />
                        <button 
                          type="button"
                          onClick={() => {
                            setEditingFazendaId(null);
                            setNewFazendaNome('');
                            setShowNewFazendaModal(true);
                            setShowFazendaDropdown(false);
                          }}
                          className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors"
                          title="Cadastrar Nova Fazenda"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="max-h-48 overflow-y-auto custom-scrollbar">
                        {fazendas
                          .filter(f => f.nome.toLowerCase().includes(fazendaSearch.toLowerCase()))
                          .map(f => (
                            <div 
                              key={f.id}
                              className={`w-full flex items-center justify-between px-4 py-3 transition-colors hover:bg-emerald-50 group ${
                                header.fazenda === f.nome ? 'bg-emerald-50' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setHeader(prev => ({ ...prev, fazenda: f.nome }));
                                  setShowFazendaDropdown(false);
                                  setFazendaSearch('');
                                }}
                                className={`flex-1 text-left text-xs font-bold ${
                                  header.fazenda === f.nome ? 'text-emerald-700' : 'text-gray-700'
                                }`}
                              >
                                {f.nome}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleEditFazenda(e, f)}
                                className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                                title="Editar Fazenda"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        {fazendas.length === 0 && (
                          <div className="p-4 text-center text-[10px] text-gray-400 font-bold uppercase">
                            Nenhuma fazenda encontrada
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase opacity-70">Talhão</label>
            <input 
              type="text" 
              name="talhao" 
              value={header.talhao} 
              onChange={handleHeaderChange} 
              onBlur={handleTalhaoBlur}
              placeholder="Ex: 102" 
              className="w-full bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:bg-white/20" 
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase opacity-70">Turno</label>
            <select name="turno" value={header.turno} onChange={handleHeaderChange} className="w-full bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:bg-white/20">
              <option value="TURNO A">TURNO A</option>
              <option value="TURNO B">TURNO B</option>
              <option value="TURNO C">TURNO C</option>
              <option value="NÃO IDENTIFICADO">NÃO IDENTIFICADO</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase opacity-70">Tipo de Plantio</label>
            <div className="flex-1 relative">
              <button 
                type="button"
                onClick={() => setShowTipoPlantioDropdown(!showTipoPlantioDropdown)}
                className="w-full flex items-center justify-between bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:bg-white/20 transition-all overflow-hidden"
              >
                <span className={`${header.tipo_plantio ? 'text-white' : 'text-white/40'} whitespace-nowrap truncate mr-2`}>
                  {header.tipo_plantio || 'Selecione...'}
                </span>
                <Search className="w-3 h-3 opacity-50 flex-shrink-0" />
              </button>

              {showTipoPlantioDropdown && (
                <>
                  <div 
                    className="fixed inset-0 z-[70]" 
                    onClick={() => setShowTipoPlantioDropdown(false)}
                  />
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-xl shadow-2xl border border-gray-100 z-[80] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="p-2 border-b border-gray-50">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400" />
                        <input 
                          type="text"
                          placeholder="Pesquisar tipo..."
                          value={tipoPlantioSearch}
                          onChange={(e) => setTipoPlantioSearch(e.target.value.toUpperCase())}
                          className="w-full pl-8 pr-10 py-2 bg-gray-50 border-none rounded-lg text-xs font-bold text-blue-900 focus:ring-0 uppercase"
                          autoFocus
                          onClick={(e) => e.stopPropagation()}
                        />
                        <button 
                          type="button"
                          onClick={() => {
                            setEditingTipoPlantioId(null);
                            setNewTipoPlantioNome('');
                            setShowNewTipoPlantioModal(true);
                            setShowTipoPlantioDropdown(false);
                          }}
                          className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors"
                          title="Cadastrar Novo Tipo"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="max-h-48 overflow-y-auto custom-scrollbar">
                        {tiposPlantio
                          .filter(t => t.nome.toLowerCase().includes(tipoPlantioSearch.toLowerCase()))
                          .map(t => (
                            <div 
                              key={t.id}
                              className={`w-full flex items-center justify-between px-4 py-3 transition-colors hover:bg-emerald-50 group ${
                                header.tipo_plantio === t.nome ? 'bg-emerald-50' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setHeader(prev => ({ ...prev, tipo_plantio: t.nome }));
                                  setShowTipoPlantioDropdown(false);
                                  setTipoPlantioSearch('');
                                }}
                                className={`flex-1 text-left text-xs font-bold whitespace-nowrap truncate ${
                                  header.tipo_plantio === t.nome ? 'text-emerald-700' : 'text-gray-700'
                                }`}
                              >
                                {t.nome}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleEditTipoPlantio(e, t)}
                                className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                                title="Editar Tipo"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        {tiposPlantio.length === 0 && (
                          <div className="p-4 text-center text-[10px] text-gray-400 font-bold uppercase">
                            Nenhum tipo encontrado
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase opacity-70">Safra</label>
            <input type="text" name="safra" value={header.safra} onChange={handleHeaderChange} className="w-full bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:bg-white/20 uppercase" />
          </div>
        </div>
      </div>

      {/* New Fazenda Modal */}
      {showNewFazendaModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in duration-200">
            <div className="bg-blue-900 p-6 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                {editingFazendaId ? <Pencil className="w-6 h-6 text-emerald-400" /> : <Plus className="w-6 h-6 text-emerald-400" />}
                <h3 className="text-lg font-black uppercase tracking-tight">
                  {editingFazendaId ? 'Editar Fazenda' : 'Cadastrar Fazenda'}
                </h3>
              </div>
              <button 
                onClick={() => {
                  setShowNewFazendaModal(false);
                  setEditingFazendaId(null);
                  setNewFazendaNome('');
                }} 
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-8 space-y-6">
              <div className="space-y-2">
                <label className="text-xs font-black text-blue-900 uppercase tracking-widest">Nome da Fazenda</label>
                <div className="relative">
                  <input 
                    type="text" 
                    value={newFazendaNome}
                    onChange={(e) => setNewFazendaNome(e.target.value.toUpperCase())}
                    placeholder="Digite o nome da fazenda..."
                    className="w-full bg-gray-50 border-2 border-gray-100 rounded-2xl px-5 py-4 text-sm font-bold focus:outline-none focus:border-blue-900 transition-all uppercase"
                    autoFocus
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => {
                    setShowNewFazendaModal(false);
                    setEditingFazendaId(null);
                    setNewFazendaNome('');
                  }}
                  className="flex-1 px-6 py-4 rounded-2xl text-sm font-black uppercase tracking-widest text-gray-500 hover:bg-gray-50 transition-all"
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleCreateFazenda}
                  disabled={isSavingFazenda || !newFazendaNome.trim()}
                  className="flex-1 bg-emerald-600 text-white px-6 py-4 rounded-2xl text-sm font-black uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-50"
                >
                  {isSavingFazenda ? 'Salvando...' : editingFazendaId ? 'Atualizar' : 'Cadastrar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Tipo Plantio Modal */}
      {showNewTipoPlantioModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in duration-200">
            <div className="bg-blue-900 p-6 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                {editingTipoPlantioId ? <Pencil className="w-6 h-6 text-emerald-400" /> : <Plus className="w-6 h-6 text-emerald-400" />}
                <h3 className="text-lg font-black uppercase tracking-tight">
                  {editingTipoPlantioId ? 'Editar Tipo de Plantio' : 'Cadastrar Tipo de Plantio'}
                </h3>
              </div>
              <button 
                onClick={() => {
                  setShowNewTipoPlantioModal(false);
                  setEditingTipoPlantioId(null);
                  setNewTipoPlantioNome('');
                }} 
                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-8 space-y-6">
              <div className="space-y-2">
                <label className="text-xs font-black text-blue-900 uppercase tracking-widest">Nome do Tipo</label>
                <div className="relative">
                  <input 
                    type="text" 
                    value={newTipoPlantioNome}
                    onChange={(e) => setNewTipoPlantioNome(e.target.value.toUpperCase())}
                    placeholder="Ex: PLANTIO MECANIZADO..."
                    className="w-full bg-gray-50 border-2 border-gray-100 rounded-2xl px-5 py-4 text-sm font-bold focus:outline-none focus:border-blue-900 transition-all uppercase"
                    autoFocus
                  />
                </div>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => {
                    setShowNewTipoPlantioModal(false);
                    setEditingTipoPlantioId(null);
                    setNewTipoPlantioNome('');
                  }}
                  className="flex-1 px-6 py-4 rounded-2xl text-sm font-black uppercase tracking-widest text-gray-500 hover:bg-gray-50 transition-all"
                >
                  Cancelar
                </button>
                <button 
                  onClick={handleCreateTipoPlantio}
                  disabled={isSavingTipoPlantio || !newTipoPlantioNome.trim()}
                  className="flex-1 bg-emerald-600 text-white px-6 py-4 rounded-2xl text-sm font-black uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-50"
                >
                  {isSavingTipoPlantio ? 'Salvando...' : editingTipoPlantioId ? 'Atualizar' : 'Cadastrar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Table */}
      <div className="bg-[#1e3a8a] p-1 rounded-b-3xl shadow-2xl overflow-x-auto max-h-[80vh] overflow-y-auto">
        <table className="w-full border-separate border-spacing-0 bg-white">
          <thead>
            <tr className="bg-[#1e3a8a] text-white text-[9px] font-black uppercase tracking-widest sticky top-0 z-30">
              <th className="p-2 border-b border-r-2 border-blue-900/30 w-10 sticky left-0 z-40 bg-[#1e3a8a] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.3)]">N°</th>
              <th className="p-2 border-b border-r border-white/10" colSpan={2}>PARALELISMO</th>
              <th className="p-2 border-b border-r border-white/10" colSpan={2}>PROFUNDIDADE</th>
              <th className="p-2 border-b border-r border-white/10" colSpan={5}>TAMANHO REBOLO</th>
              <th className="p-2 border-b border-r border-white/10" colSpan={2}>GEMAS</th>
              <th className="p-2 border-b border-r border-white/10" colSpan={6}>GEMAS INVIÁVEIS</th>
              <th className="p-2 border-b border-white/10">FINAL</th>
            </tr>
            <tr className="bg-[#1e3a8a] text-white text-[8px] font-bold uppercase sticky top-[29px] z-30">
              <th className="p-2 border-b border-r-2 border-blue-900/30 sticky left-0 z-40 bg-[#1e3a8a] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.3)]"></th>
              <th className="p-1 border-b border-r border-white/10">Entrel.</th>
              <th className="p-1 border-b border-r border-white/10">Sulco</th>
              <th className="p-1 border-b border-r border-white/10">Sulco</th>
              <th className="p-1 border-b border-r border-white/10">Espaç.</th>
              <th className="p-1 border-b border-r border-white/10 w-14">Menor</th>
              <th className="p-1 border-b border-r border-white/10 w-14">R1</th>
              <th className="p-1 border-b border-r border-white/10 w-14">R2</th>
              <th className="p-1 border-b border-r border-white/10 w-14">R3</th>
              <th className="p-1 border-b border-r border-white/10 w-14">R4</th>
              <th className="p-1 border-b border-r border-white/10">P/ Reb.</th>
              <th className="p-1 border-b border-r border-white/10">Total/m</th>
              <th className="p-1 border-b border-r border-white/10 w-12">Enr.</th>
              <th className="p-1 border-b border-r border-white/10 w-12">Brot.</th>
              <th className="p-1 border-b border-r border-white/10 w-12">Broc.</th>
              <th className="p-1 border-b border-r border-white/10 w-12">Danif.</th>
              <th className="p-1 border-b border-r border-white/10 w-12">Esmag.</th>
              <th className="p-1 border-b border-r border-white/10 w-12">Outr.</th>
              <th className="p-1 border-b border-white/10">Viáveis</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                <td className="p-1 border-b border-r-2 border-blue-900/30 text-center font-black text-blue-900 text-xs bg-gray-100 sticky left-0 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.2)]">{idx + 1}°</td>
                <td className="p-0 border-b border-r border-gray-200">
                  <input 
                    type="number" 
                    step="0.01" 
                    value={row.entrelinha_m || ''} 
                    onChange={(e) => handleRowChange(idx, 'entrelinha_m', e.target.value)} 
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const nextInput = document.getElementById(`sulco_m_1_${idx}`);
                        if (nextInput) nextInput.focus();
                      }
                    }}
                    className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" 
                  />
                </td>
                <td className="p-0 border-b border-r border-gray-200 bg-gray-50">
                  <input 
                    type="number" 
                    readOnly 
                    value={METAS.sulco_paralelismo.toFixed(2)} 
                    className="w-full p-1 text-center text-xs bg-gray-50 text-gray-500 outline-none cursor-not-allowed font-bold" 
                  />
                </td>
                <td className="p-0 border-b border-r border-gray-200">
                  <input 
                    id={`sulco_m_1_${idx}`}
                    type="number" 
                    step="0.01" 
                    value={row.sulco_m_1 || ''} 
                    onChange={(e) => handleRowChange(idx, 'sulco_m_1', e.target.value)} 
                    className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" 
                  />
                </td>
                <td className="p-0 border-b border-r border-gray-200"><input type="number" step="0.01" value={row.espacamento_rebolo_m || ''} onChange={(e) => handleRowChange(idx, 'espacamento_rebolo_m', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-14"><input type="number" step="0.01" value={row.menor_rebolo_m || ''} onChange={(e) => handleRowChange(idx, 'menor_rebolo_m', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-14"><input type="number" step="0.01" value={row.tamanho_rebolo_1 || ''} onChange={(e) => handleRowChange(idx, 'tamanho_rebolo_1', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-14"><input type="number" step="0.01" value={row.tamanho_rebolo_2 || ''} onChange={(e) => handleRowChange(idx, 'tamanho_rebolo_2', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-14"><input type="number" step="0.01" value={row.tamanho_rebolo_3 || ''} onChange={(e) => handleRowChange(idx, 'tamanho_rebolo_3', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-14"><input type="number" step="0.01" value={row.tamanho_rebolo_4 || ''} onChange={(e) => handleRowChange(idx, 'tamanho_rebolo_4', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 bg-gray-50">
                  <input 
                    type="number" 
                    readOnly 
                    value={row.gemas_por_rebolo || '0'} 
                    className="w-full p-1 text-center text-xs bg-gray-50 text-blue-900 font-bold outline-none cursor-not-allowed" 
                  />
                </td>
                <td className="p-0 border-b border-r border-gray-200"><input type="number" step="0.01" value={row.total_gemas_metro || ''} onChange={(e) => handleRowChange(idx, 'total_gemas_metro', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-12"><input type="number" step="0.01" value={row.enraizada || ''} onChange={(e) => handleRowChange(idx, 'enraizada', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-12"><input type="number" step="0.01" value={row.brotada || ''} onChange={(e) => handleRowChange(idx, 'brotada', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-12"><input type="number" step="0.01" value={row.brocada || ''} onChange={(e) => handleRowChange(idx, 'brocada', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-12"><input type="number" step="0.01" value={row.danificada || ''} onChange={(e) => handleRowChange(idx, 'danificada', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-12"><input type="number" step="0.01" value={row.esmagada || ''} onChange={(e) => handleRowChange(idx, 'esmagada', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-0 border-b border-r border-gray-200 w-12"><input type="number" step="0.01" value={row.outras || ''} onChange={(e) => handleRowChange(idx, 'outras', e.target.value)} className="w-full p-1 text-center text-xs focus:bg-yellow-50 outline-none" /></td>
                <td className="p-1 border-b border-r border-gray-200 text-center text-xs font-bold bg-gray-50">{row.gemas_viaveis_metro || '-'}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-gray-100 font-black text-[10px] text-blue-900 uppercase">
            {/* MÉDIA */}
            <tr>
              <td className="p-2 border-b border-r-2 border-blue-900/30 bg-gray-200 sticky left-0 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.2)]">MÉDIA</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('entrelinha_m', METAS.entrelinha).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('sulco_m_2', 0).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('sulco_m_1', 0).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('espacamento_rebolo_m', METAS.espacamento).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{calculateStats('menor_rebolo_m', 0).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{calculateStats('tamanho_rebolo_1', 0).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{calculateStats('tamanho_rebolo_2', 0).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{calculateStats('tamanho_rebolo_3', 0).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{calculateStats('tamanho_rebolo_4', 0).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('gemas_por_rebolo', METAS.gemas_rebolo).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('total_gemas_metro', METAS.total_gemas).media.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-gray-300 text-center">{calculateStats('gemas_viaveis_metro', METAS.gemas_viaveis).media.toFixed(2)}</td>
            </tr>
            {/* % */}
            <tr className="bg-blue-50">
              <td className="p-2 border-b border-r-2 border-blue-900/30 bg-blue-100 sticky left-0 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.2)]">%</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('entrelinha_m', METAS.entrelinha).porcentagem.toFixed(1)}%</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('sulco_m_2', METAS.sulco_paralelismo).porcentagem.toFixed(1)}%</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('sulco_m_1', METAS.sulco_profundidade).porcentagem.toFixed(1)}%</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('espacamento_rebolo_m', METAS.espacamento).porcentagem.toFixed(1)}%</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{calculateStats('menor_rebolo_m', METAS.menor_rebolo).porcentagem.toFixed(1)}%</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('gemas_por_rebolo', METAS.gemas_rebolo).porcentagem.toFixed(1)}%</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('total_gemas_metro', METAS.total_gemas).porcentagem.toFixed(1)}%</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-gray-300 text-center">{calculateStats('gemas_viaveis_metro', METAS.gemas_viaveis).porcentagem.toFixed(1)}%</td>
            </tr>
            {/* META */}
            <tr>
              <td className="p-2 border-b border-r-2 border-blue-900/30 bg-gray-200 sticky left-0 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.2)]">META</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{METAS.entrelinha.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{METAS.sulco_paralelismo.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{METAS.sulco_profundidade.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{METAS.espacamento.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{METAS.menor_rebolo.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{METAS.menor_rebolo.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{METAS.menor_rebolo.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{METAS.menor_rebolo.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{METAS.menor_rebolo.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{METAS.gemas_rebolo.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{METAS.total_gemas.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-gray-300 text-center">{METAS.gemas_viaveis.toFixed(2)}</td>
            </tr>
            {/* RELATÓRIO */}
            <tr className="bg-emerald-50">
              <td className="p-2 border-b border-r-2 border-blue-900/30 bg-emerald-100 sticky left-0 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.2)]">RELATÓRIO</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('entrelinha_m', METAS.entrelinha).relatorio.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('sulco_m_2', METAS.sulco_paralelismo).relatorio.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('sulco_m_1', METAS.sulco_profundidade).relatorio.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('espacamento_rebolo_m', METAS.espacamento).relatorio.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">{calculateStats('menor_rebolo_m', METAS.menor_rebolo).relatorio.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-14">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('gemas_por_rebolo', METAS.gemas_rebolo).relatorio.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center">{calculateStats('total_gemas_metro', METAS.total_gemas).relatorio.toFixed(2)}</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-r border-gray-300 text-center w-12">-</td>
              <td className="p-2 border-b border-gray-300 text-center">{calculateStats('gemas_viaveis_metro', METAS.gemas_viaveis).relatorio.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
