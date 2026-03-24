import React, { useState, useEffect } from 'react';
import { QualityControlForm } from './components/QualityControlForm';
import { Dashboard } from './components/Dashboard';
import { HistoryPage } from './components/HistoryPage';
import { Login } from './components/Login';
import { FirebaseProvider, useAuth } from './FirebaseProvider';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Report, ReportHeader, AnalysisRow } from './types';
import { LayoutDashboard, Database, PlusCircle, Menu, X, LogOut, FileText, TrendingUp, Cloud } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { v4 as uuidv4 } from 'uuid';

type View = 'dashboard' | 'lancamento' | 'historico' | 'backup';

function AppContent() {
  const { user, profile, loading, login, logout } = useAuth();
  const [currentView, setCurrentView] = useState<View>('lancamento');
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [editingReport, setEditingReport] = useState<{ header: ReportHeader; rows: AnalysisRow[] } | undefined>(undefined);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-900"></div>
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={login} />;
  }

  const handleOpenReport = (report: Report) => {
    setEditingReport({ header: report.header, rows: report.rows });
    setCurrentView('lancamento');
  };

  const handleDuplicateReport = (report: Report) => {
    const newHeader = { ...report.header, id_analise: uuidv4(), data: new Date().toISOString().split('T')[0] };
    const newRows = report.rows.map(r => ({ ...r, id_analise: newHeader.id_analise }));
    setEditingReport({ header: newHeader, rows: newRows });
    setCurrentView('lancamento');
  };

  const handleNewAnalysis = () => {
    setEditingReport(undefined);
    setCurrentView('lancamento');
  };

  return (
    <div className="min-h-screen bg-gray-50 flex font-sans">
      {/* Sidebar */}
      <AnimatePresence>
        {isSidebarExpanded && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarExpanded(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden"
            />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              className="fixed left-0 top-0 h-screen w-64 bg-blue-950 text-white flex flex-col shadow-2xl z-50"
            >
              <div className="p-6 flex-1 flex flex-col">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg">
                      <LayoutDashboard className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h1 className="font-black text-lg leading-none tracking-tight">ESTIVAS</h1>
                      <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest mt-1">Plantio Vertical</p>
                    </div>
                  </div>
                  <button onClick={() => setIsSidebarExpanded(false)} className="p-2 hover:bg-white/5 rounded-lg">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav className="space-y-2">
                  <button
                    onClick={() => { setCurrentView('dashboard'); setIsSidebarExpanded(false); }}
                    className={`w-full flex items-center gap-3 p-4 rounded-xl text-sm font-bold transition-all ${currentView === 'dashboard' ? 'bg-emerald-600 text-white shadow-lg' : 'text-blue-200 hover:text-white hover:bg-white/5'}`}
                  >
                    <LayoutDashboard className="w-5 h-5" />
                    Dashboard
                  </button>
                  <button
                    onClick={() => { handleNewAnalysis(); setIsSidebarExpanded(false); }}
                    className={`w-full flex items-center gap-3 p-4 rounded-xl text-sm font-bold transition-all ${currentView === 'lancamento' ? 'bg-emerald-600 text-white shadow-lg' : 'text-blue-200 hover:text-white hover:bg-white/5'}`}
                  >
                    <PlusCircle className="w-5 h-5" />
                    Nova Análise
                  </button>
                  <button
                    onClick={() => { setCurrentView('historico'); setIsSidebarExpanded(false); }}
                    className={`w-full flex items-center gap-3 p-4 rounded-xl text-sm font-bold transition-all ${currentView === 'historico' ? 'bg-emerald-600 text-white shadow-lg' : 'text-blue-200 hover:text-white hover:bg-white/5'}`}
                  >
                    <Database className="w-5 h-5" />
                    Histórico
                  </button>
                  <button
                    onClick={() => { setCurrentView('backup'); setIsSidebarExpanded(false); }}
                    className={`w-full flex items-center gap-3 p-4 rounded-xl text-sm font-bold transition-all ${currentView === 'backup' ? 'bg-emerald-600 text-white shadow-lg' : 'text-blue-200 hover:text-white hover:bg-white/5'}`}
                  >
                    <Cloud className="w-5 h-5" />
                    Backup Drive
                  </button>
                  <button
                    onClick={logout}
                    className="w-full flex items-center gap-3 p-4 rounded-xl text-sm font-bold text-rose-400 hover:text-rose-300 hover:bg-rose-500/5 transition-all mt-4"
                  >
                    <LogOut className="w-5 h-5" />
                    Sair do Sistema
                  </button>
                </nav>
              </div>

              <div className="p-6 border-t border-white/5">
                <div className="flex items-center gap-3 p-3 bg-white/5 rounded-2xl">
                  <div className="w-8 h-8 bg-blue-900 rounded-full flex items-center justify-center text-[10px] font-bold uppercase">
                    {profile?.displayName?.substring(0, 2) || 'US'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">{profile?.displayName || 'Usuário'}</p>
                    <p className="text-[10px] text-blue-300 truncate uppercase">{profile?.role || 'Analista'}</p>
                  </div>
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="p-4 md:p-8">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center gap-4 mb-8">
              <button
                onClick={() => setIsSidebarExpanded(true)}
                className="p-3 bg-white border border-gray-200 rounded-2xl shadow-sm hover:bg-gray-50 transition-all active:scale-95 group"
              >
                <Menu className="w-6 h-6 text-gray-600 group-hover:text-emerald-600 transition-colors" />
              </button>
              <div className="h-8 w-px bg-gray-200" />
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-blue-900 tracking-tight uppercase">
                  {currentView === 'dashboard' ? 'Dashboard' : currentView === 'lancamento' ? 'Controle de Qualidade' : 'Histórico de Análises'}
                </h2>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {currentView === 'dashboard' && (
                <motion.div
                  key="dashboard"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <Dashboard 
                    isGlobal={true} 
                    initialFilters={{ safra: profile?.lastSafra }} 
                  />
                </motion.div>
              )}

              {currentView === 'lancamento' && (
                <motion.div
                  key="lancamento"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <QualityControlForm 
                    onBack={() => setCurrentView('dashboard')} 
                    initialData={editingReport}
                  />
                </motion.div>
              )}

              {currentView === 'historico' && (
                <motion.div
                  key="historico"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <HistoryPage 
                    onOpen={handleOpenReport}
                    onDuplicate={handleDuplicateReport}
                  />
                </motion.div>
              )}

              {currentView === 'backup' && (
                <motion.div
                  key="backup"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                >
                  <div className="bg-white rounded-3xl p-8 shadow-xl border border-gray-100 max-w-2xl mx-auto text-center">
                    <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-6">
                      <Cloud className="w-10 h-10 text-blue-600" />
                    </div>
                    <h3 className="text-2xl font-black text-blue-900 uppercase mb-4 tracking-tight">Backup de Segurança</h3>
                    <p className="text-gray-500 font-medium mb-8">
                      Mantenha sua base de dados segura salvando uma cópia completa no seu Google Drive. 
                      Isso inclui todos os relatórios e configurações do sistema.
                    </p>
                    
                    <HistoryPage 
                      onOpen={handleOpenReport}
                      onDuplicate={handleDuplicateReport}
                      compactMode={true}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <FirebaseProvider>
      <ErrorBoundary>
        <AppContent />
      </ErrorBoundary>
    </FirebaseProvider>
  );
}
