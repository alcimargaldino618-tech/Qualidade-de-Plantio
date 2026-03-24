import React, { useMemo, useState, useEffect, useRef } from 'react';
import { AnalysisRow, METAS, Report, ReportHeader } from '../types';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, ComposedChart, Line, PieChart, Pie } from 'recharts';
import { Filter, RefreshCcw, Download, Calendar, MapPin, Clock, Database } from 'lucide-react';
import { GaugeChart } from './GaugeChart';
import { db } from '../firebase';
import { collection, query, getDocs, orderBy, where } from 'firebase/firestore';
import { supabaseService } from '../services/supabaseService';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

interface DashboardProps {
  rows?: AnalysisRow[];
  reportHeader?: any;
  isGlobal?: boolean;
  initialFilters?: {
    fazenda?: string;
    talhao?: string;
    safra?: string;
    data_inicio?: string;
    data_fim?: string;
  };
}

const COLORS = {
  primary: '#1e3a8a', // blue-900
  emerald: '#10b981', // emerald-500
  rose: '#f43f5e',    // rose-500
  gray: '#f3f4f6',    // gray-100
  border: '#e5e7eb',  // gray-200
  greenHeader: '#15803d', // green-700
  blueHeader: '#1e3a8a',  // blue-900
};

const formatValue = (val: number | null | undefined) => {
  if (val === null || val === undefined) return '0,00';
  return val.toFixed(2).replace('.', ',');
};

const getNeedleColor = (_metric: any) => {
  // All needles should now use the same color as 'paralelismo' (the default blue gradient)
  return undefined;
};

const TOLERANCE = 0.10;

const ADHERENCE_LABELS = [
  'ENTRELINHA',
  'PROFUNDIDADE',
  'ESPAÇAMENTO-REBOLO',
  'TAMANHO REBOLO',
  'VIÁVEIS-INVIÁVEIS'
];

const EVOLUTION_LABELS = [
  'Evolução do Paralelismo',
  'Evolução da Profundidade',
  'Evolução do Espaçamento+Rebolo',
  'Evolução do Tamanho Rebolo',
  'Evolução das Gemas Viáveis'
];

export const Dashboard: React.FC<DashboardProps> = ({ rows, reportHeader, isGlobal = false, initialFilters }) => {
  const dashboardRef = useRef<HTMLDivElement>(null);
  const [dashboardHeight, setDashboardHeight] = useState(0);

  useEffect(() => {
    if (dashboardRef.current) {
      const resizeObserver = new ResizeObserver(() => {
        setDashboardHeight(dashboardRef.current?.offsetHeight || 0);
      });
      resizeObserver.observe(dashboardRef.current);
      return () => resizeObserver.disconnect();
    }
  }, []);
  const headerRef = useRef<HTMLDivElement>(null);
  const kpiRef = useRef<HTMLDivElement>(null);
  const adherenceRef = useRef<HTMLDivElement>(null);
  const evolutionRef = useRef<HTMLDivElement>(null);
  
  const [globalHistory, setGlobalHistory] = useState<Report[]>([]);
  const [filters, setFilters] = useState({
    fazenda: initialFilters?.fazenda || '',
    talhao: initialFilters?.talhao || '',
    safra: initialFilters?.safra || '',
    turno: '',
    data_inicio: initialFilters?.data_inicio || '',
    data_fim: initialFilters?.data_fim || ''
  });

  useEffect(() => {
    if (initialFilters?.safra && !filters.safra) {
      setFilters(prev => ({ ...prev, safra: initialFilters.safra || '' }));
    }
  }, [initialFilters?.safra]);

  const [availableFilters, setAvailableFilters] = useState<{ fazendas: string[], talhoes: string[], safras: string[], turnos: string[] }>({ 
    fazendas: [], 
    talhoes: [], 
    safras: [],
    turnos: []
  });
  const [loading, setLoading] = useState(false);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      const padding = 40;
      const availableWidth = window.innerWidth - padding;
      const targetWidth = 1100;
      
      if (availableWidth < targetWidth) {
        setScale(availableWidth / targetWidth);
      } else {
        setScale(1);
      }
    };

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === dashboardRef.current) {
          setDashboardHeight(entry.contentRect.height);
        }
      }
    });

    if (dashboardRef.current) {
      resizeObserver.observe(dashboardRef.current);
      // Initial height
      setDashboardHeight(dashboardRef.current.offsetHeight);
    }

    updateScale();
    window.addEventListener('resize', updateScale);
    window.addEventListener('orientationchange', updateScale);
    
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateScale);
      window.removeEventListener('orientationchange', updateScale);
    };
  }, []);

  const fetchGlobalData = async () => {
    setLoading(true);
    try {
      let qHeaders = query(collection(db, 'cabecalho_analise'), orderBy('data', 'desc'));
      
      if (filters.fazenda) {
        qHeaders = query(qHeaders, where('fazenda', '==', filters.fazenda));
      }
      if (filters.talhao) {
        qHeaders = query(qHeaders, where('talhao', '==', filters.talhao));
      }
      if (filters.safra) {
        qHeaders = query(qHeaders, where('safra', '==', filters.safra));
      }
      if (filters.turno) {
        qHeaders = query(qHeaders, where('turno', '==', filters.turno));
      }
      if (filters.data_inicio) {
        qHeaders = query(qHeaders, where('data', '>=', filters.data_inicio));
      }
      if (filters.data_fim) {
        qHeaders = query(qHeaders, where('data', '<=', filters.data_fim));
      }

      const headersSnapshot = await getDocs(qHeaders);
      const headers = headersSnapshot.docs.map(doc => doc.data() as ReportHeader);
      
      // Fetch from Supabase as well
      let supabaseReports: Report[] = [];
      try {
        supabaseReports = await supabaseService.getAnalysisHistory();
      } catch (e) {
        console.warn('Supabase fetch failed:', e);
      }
      
      const fullReports: Report[] = [];
      const fazendasSet = new Set<string>();
      const talhoesSet = new Set<string>();
      const safrasSet = new Set<string>();
      const turnosSet = new Set<string>();

      for (const header of headers) {
        fazendasSet.add(header.fazenda);
        talhoesSet.add(header.talhao);
        safrasSet.add(header.safra);
        if (header.turno) turnosSet.add(header.turno);

        const rowsQ = query(
          collection(db, 'controle_qualidade_plantio'),
          where('id_analise', '==', header.id_analise)
        );
        const rowsSnapshot = await getDocs(rowsQ);
        const rowsData = rowsSnapshot.docs.map(doc => doc.data() as AnalysisRow);
        fullReports.push({ header, rows: rowsData });
      }
      
      setGlobalHistory([...fullReports, ...supabaseReports]);
      setAvailableFilters({
        fazendas: Array.from(fazendasSet).sort(),
        talhoes: Array.from(talhoesSet).sort(),
        safras: Array.from(safrasSet).sort(),
        turnos: Array.from(turnosSet).sort()
      });
    } catch (error) {
      console.error('Failed to fetch global data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isGlobal) {
      fetchGlobalData();
    }
  }, [isGlobal, filters]);

  const calculateMetric = (fields: (keyof AnalysisRow)[], meta: number, label: string, currentRows: AnalysisRow[]) => {
    let values: number[] = [];
    
    if (label === 'TAMANHO - REBOLO') {
      currentRows.forEach(row => {
        const validSizes = [
          row.menor_rebolo_m, 
          row.tamanho_rebolo_1, 
          row.tamanho_rebolo_2, 
          row.tamanho_rebolo_3, 
          row.tamanho_rebolo_4
        ].filter(v => v !== null && v !== 0) as number[];
        if (validSizes.length > 0) {
          const avg = validSizes.reduce((a, b) => a + b, 0) / validSizes.length;
          values.push(avg);
        }
      });
    } else {
      currentRows.forEach(row => {
        const rowVals = fields.map(f => row[f] as number).filter(v => v !== null && v !== 0);
        if (rowVals.length > 0) {
          values.push(rowVals.reduce((a, b) => a + b, 0) / rowVals.length);
        }
      });
    }

    const current = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    
    // Adherence and Deviation
    const adherence = meta > 0 ? (current / meta) * 100 : 0;
    const deviation = meta > 0 ? ((current - meta) / meta) * 100 : 0;
    
    // Default vsMeta is adherence, except for TAMANHO - REBOLO which was deviation
    let vsMeta = label === 'TAMANHO - REBOLO' ? deviation : adherence;
    
    // User request: Show "Adherence - 100" (how much above/below meta)
    if (['PROFUNDIDADE', 'TAMANHO - REBOLO', 'GEMAS VIÁVEIS'].includes(label)) {
      vsMeta = adherence - 100;
    }
    
    // For Spacing, "above meta" is bad, so we want (100 - adherence) to show negative when bad
    if (label === 'ESPAÇAMENTO - REBOLO') {
      vsMeta = 100 - adherence;
    }
    
    const metricTolerance = label === 'PARALELISMO' ? 0.033 : TOLERANCE;
    const lower = meta * (1 - metricTolerance);
    const upper = meta * (1 + metricTolerance);
    const aderente = values.filter(v => v >= lower && v <= upper).length;
    const naoAderente = values.length - aderente;

    return {
      label,
      current,
      meta,
      vsMeta,
      deviation,
      aderente,
      naoAderente,
      unit: label === 'PARALELISMO' || label === 'GEMAS VIÁVEIS' ? 'm' : 'cm'
    };
  };

  const metrics = useMemo(() => {
    let activeRows: AnalysisRow[] = [];
    if (isGlobal) {
      // Use only the latest analysis for the KPI cards as requested
      activeRows = globalHistory.length > 0 ? globalHistory[0].rows : [];
    } else {
      activeRows = rows || [];
    }

    return [
      calculateMetric(['entrelinha_m'], METAS.entrelinha, 'PARALELISMO', activeRows),
      calculateMetric(['sulco_m_1'], METAS.sulco_profundidade, 'PROFUNDIDADE', activeRows),
      calculateMetric(['espacamento_rebolo_m'], METAS.espacamento, 'ESPAÇAMENTO - REBOLO', activeRows),
      calculateMetric([], METAS.menor_rebolo, 'TAMANHO - REBOLO', activeRows),
      calculateMetric(['gemas_viaveis_metro'], METAS.gemas_viaveis, 'GEMAS VIÁVEIS', activeRows),
    ];
  }, [rows, globalHistory, isGlobal]);

  const inviableStats = useMemo(() => {
    let activeRows: AnalysisRow[] = [];
    if (isGlobal) {
      // Use only the latest analysis for the KPI cards as requested
      activeRows = globalHistory.length > 0 ? globalHistory[0].rows : [];
    } else {
      activeRows = rows || [];
    }

    const stats = {
      enraizada: 0,
      brotada: 0,
      brocada: 0,
      danificada: 0,
      esmagada: 0,
      outras: 0,
      viaveis: 0
    };

    activeRows.forEach(row => {
      stats.enraizada += row.enraizada || 0;
      stats.brotada += row.brotada || 0;
      stats.brocada += row.brocada || 0;
      stats.danificada += row.danificada || 0;
      stats.esmagada += row.esmagada || 0;
      stats.outras += row.outras || 0;
      stats.viaveis += row.gemas_por_rebolo || 0; // Assuming this is total gemas
    });

    const totalInviaveis = stats.enraizada + stats.brotada + stats.brocada + stats.danificada + stats.esmagada + stats.outras;
    const total = totalInviaveis + stats.viaveis;

    return [
      { name: 'ENRAIZADA', value: stats.enraizada, color: '#fca5a5' },
      { name: 'BROTADA', value: stats.brotada, color: '#93c5fd' },
      { name: 'BROCADA', value: stats.brocada, color: '#67e8f9' },
      { name: 'DANIFICADA', value: stats.danificada, color: '#f97316' },
      { name: 'ESMAGADA', value: stats.esmagada, color: '#94a3b8' },
      { name: 'OUTRAS', value: stats.outras, color: '#86efac' },
      { name: 'VIÁVEIS', value: stats.viaveis, color: '#15803d' },
      { name: 'INVIÁVEIS', value: totalInviaveis, color: '#dc2626' }
    ];
  }, [rows, globalHistory, isGlobal]);

  const headerInfo = useMemo(() => {
    if (reportHeader) {
      const formattedData = reportHeader.data ? reportHeader.data.split('-').reverse().join('/') : '-';
      return { ...reportHeader, data: formattedData };
    }
    if (isGlobal) {
      // If filters are applied, use them. Otherwise, try to get info from the latest report.
      const latestReport = globalHistory[0];
      
      const formattedData = filters.data_inicio 
        ? filters.data_inicio.split('-').reverse().join('/') 
        : (latestReport ? latestReport.header.data.split('-').reverse().join('/') : 'Geral');
        
      return {
        data: formattedData,
        fazenda: filters.fazenda || (latestReport ? latestReport.header.fazenda : 'Todas'),
        talhao: filters.talhao || (latestReport ? latestReport.header.talhao : 'Todos'),
        turno: filters.turno || (latestReport ? latestReport.header.turno : 'Todos'),
        safra: filters.safra || (latestReport ? latestReport.header.safra : '25/26'),
        tipo_plantio: latestReport ? latestReport.header.tipo_plantio : 'Todos'
      };
    }
    return { data: '-', fazenda: '-', talhao: '-', turno: '-', safra: '25/26', tipo_plantio: '-' };
  }, [reportHeader, isGlobal, filters, globalHistory]);

  const evolutionData = useMemo(() => {
    const dates = Array.from(new Set(globalHistory.map(r => r.header.data))).sort().slice(-5);
    
    return dates.map(date => {
      const dayReports = globalHistory.filter(r => r.header.data === date);
      const dayRows = dayReports.flatMap(r => r.rows);
      
      const metrics = [
        calculateMetric(['entrelinha_m'], METAS.entrelinha, 'PARALELISMO', dayRows),
        calculateMetric(['sulco_m_1'], METAS.sulco_profundidade, 'PROFUNDIDADE', dayRows),
        calculateMetric(['espacamento_rebolo_m'], METAS.espacamento, 'ESPAÇAMENTO - REBOLO', dayRows),
        calculateMetric([], METAS.menor_rebolo, 'TAMANHO - REBOLO', dayRows),
        calculateMetric(['gemas_viaveis_metro'], METAS.gemas_viaveis, 'GEMAS VIÁVEIS', dayRows),
      ];

      return {
        date,
        paralelismo: metrics[0].current,
        profundidade: metrics[1].current,
        espacamento: metrics[2].current,
        tamanho: metrics[3].current,
        gemas: metrics[4].current
      };
    });
  }, [globalHistory]);

  const handleDownloadPDF = async () => {
    if (loading || metrics.length === 0 || !dashboardRef.current) return;
    
    setLoading(true);
    try {
      // Force a specific width for the capture to ensure A4 consistency
      const originalWidth = dashboardRef.current.style.width;
      const originalMaxWidth = dashboardRef.current.style.maxWidth;
      const originalTransform = dashboardRef.current.style.transform;
      const originalBoxShadow = dashboardRef.current.style.boxShadow;
      
      dashboardRef.current.style.width = '1100px';
      dashboardRef.current.style.maxWidth = '1100px';
      dashboardRef.current.style.transform = 'none';
      dashboardRef.current.style.boxShadow = 'none';
      
      // Wait for charts to resize
      await new Promise(resolve => setTimeout(resolve, 1000));

      const canvas = await html2canvas(dashboardRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: 1100,
        scrollX: 0,
        scrollY: 0,
        onclone: (clonedDoc) => {
          // Ensure no extra padding/margin in the clone
          const body = clonedDoc.body;
          body.style.margin = '0';
          body.style.padding = '0';
          
          // Fix for Tailwind v4 oklch/oklab colors in html2canvas
          const styleTags = clonedDoc.getElementsByTagName('style');
          for (let i = 0; i < styleTags.length; i++) {
            const style = styleTags[i];
            if (style.innerHTML.includes('oklab') || style.innerHTML.includes('oklch')) {
              style.innerHTML = style.innerHTML.replace(/oklch\([^)]+\)/g, '#374151');
              style.innerHTML = style.innerHTML.replace(/oklab\([^)]+\)/g, '#374151');
            }
          }
        }
      });

      // Create PDF with exact content size (100% scale)
      const widthPx = canvas.width / 2;
      const heightPx = canvas.height / 2;
      const widthMm = (widthPx * 25.4) / 96;
      const heightMm = (heightPx * 25.4) / 96;

      const pdf = new jsPDF({
        orientation: widthMm > heightMm ? 'l' : 'p',
        unit: 'mm',
        format: [heightMm, widthMm]
      });

      // Restore original styles
      dashboardRef.current.style.width = originalWidth;
      dashboardRef.current.style.maxWidth = originalMaxWidth;
      dashboardRef.current.style.transform = originalTransform;
      dashboardRef.current.style.boxShadow = originalBoxShadow;

      const imgData = canvas.toDataURL('image/png');
      
      const xOffset = 0;
      const yOffset = 0;

      pdf.addImage(imgData, 'PNG', xOffset, yOffset, widthMm, heightMm);

      const fileName = `Dashboard_Plantio_Talhao_${headerInfo.talhao || 'Geral'}_Data_${headerInfo.data || 'Hoje'}.pdf`;
      pdf.save(fileName);
    } catch (error) {
      console.error('Erro ao gerar PDF:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#f3f4f6] min-h-screen p-2 space-y-4 font-sans text-blue-900">
      {/* Top Controls (Hidden in PDF) */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-2 no-print">
        <div className="flex items-center gap-4">
          {isGlobal && (
            <div className="flex items-center gap-2 bg-white p-2 rounded-xl border border-gray-200 shadow-sm">
              <Filter className="w-4 h-4 text-emerald-600 mr-1" />
              
              <div className="flex items-center gap-1">
                <MapPin className="w-3 h-3 text-gray-400" />
                <select 
                  value={filters.fazenda}
                  onChange={(e) => setFilters({ ...filters, fazenda: e.target.value })}
                  className="text-sm font-bold bg-transparent focus:outline-none"
                >
                  <option value="">Fazenda: Todas</option>
                  {availableFilters.fazendas.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>

              <div className="w-px h-4 bg-gray-200" />

              <div className="flex items-center gap-1">
                <Database className="w-3 h-3 text-gray-400" />
                <select 
                  value={filters.talhao}
                  onChange={(e) => setFilters({ ...filters, talhao: e.target.value })}
                  className="text-sm font-bold bg-transparent focus:outline-none"
                >
                  <option value="">Talhão: Todos</option>
                  {availableFilters.talhoes.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div className="w-px h-4 bg-gray-200" />

              <div className="flex items-center gap-1">
                <Calendar className="w-3 h-3 text-gray-400" />
                <select 
                  value={filters.safra}
                  onChange={(e) => setFilters({ ...filters, safra: e.target.value })}
                  className="text-sm font-bold bg-transparent focus:outline-none"
                >
                  <option value="">Safra: Todas</option>
                  {availableFilters.safras.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="w-px h-4 bg-gray-200" />

              <div className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-gray-400" />
                <select 
                  value={filters.turno}
                  onChange={(e) => setFilters({ ...filters, turno: e.target.value })}
                  className="text-sm font-bold bg-transparent focus:outline-none"
                >
                  <option value="">Turno: Todos</option>
                  {availableFilters.turnos.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div className="w-px h-4 bg-gray-200" />

              <div className="flex items-center gap-1">
                <Calendar className="w-3 h-3 text-gray-400" />
                <input 
                  type="date"
                  value={filters.data_inicio}
                  onChange={(e) => setFilters({ ...filters, data_inicio: e.target.value })}
                  className="text-sm font-bold bg-transparent focus:outline-none"
                />
              </div>
              <button 
                onClick={fetchGlobalData}
                className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <RefreshCcw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          )}
        </div>
        
        <button 
          onClick={handleDownloadPDF}
          disabled={loading}
          className="flex items-center gap-2 px-6 py-2 bg-blue-900 text-white rounded-xl text-sm font-black uppercase tracking-widest hover:bg-blue-800 transition-all shadow-lg disabled:opacity-50"
        >
          {loading ? <RefreshCcw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          Baixar PDF
        </button>
      </div>

      {/* Dashboard Content */}
      <div className="w-full overflow-x-auto custom-scrollbar pb-8 flex justify-center px-2 min-h-[400px]">
        <div 
          className="transition-all duration-300 relative" 
          style={{ 
            height: `${(dashboardHeight * scale) + 60}px`,
            width: `${1100 * scale}px`,
          }}
        >
          <div 
            ref={dashboardRef} 
            className="bg-white p-4 space-y-2 border border-[#3b5998] w-[1100px] dashboard-container shrink-0 absolute top-0 left-0 box-border" 
            style={{ 
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              visibility: dashboardHeight > 0 ? 'visible' : 'hidden',
              overflow: 'visible'
            }}
          >
        {/* 1. Header Section */}
        <div className="space-y-0.5">
          <div className="flex items-center bg-[#15803d] text-white rounded-sm overflow-hidden border border-[#3b5998]">
            <div className="bg-white p-2 flex items-center justify-center border-r border-[#3b5998] h-full">
              <div className="flex flex-col items-center">
                <span className="text-[12px] font-black text-[#15803d] leading-none">USINA</span>
                <span className="text-lg font-black text-[#15803d] leading-none tracking-tighter">ESTIVAS</span>
                <span className="text-[10px] font-bold text-[#15803d] uppercase leading-none mt-0.5">AÇÚCAR E ETANOL</span>
              </div>
            </div>
            <div className="flex-1 py-3 text-center flex items-center justify-center">
              <h1 
                className="text-lg md:text-xl font-black uppercase tracking-tight text-center w-full block whitespace-nowrap"
                style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
              >
                DASHBOARD PLANTIO VERTICAL - USINA ESTIVAS SAFRA {filters.safra || headerInfo.safra || '25/26'}
              </h1>
            </div>
          </div>
          
          <div className="grid grid-cols-5 gap-3">
            <div className="bg-[#3b5998] text-white py-2 rounded-sm border border-[#3b5998] flex items-center justify-center overflow-hidden">
              <span 
                className="text-[11px] font-black uppercase text-center whitespace-nowrap px-1"
                style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
              >
                DATA: {headerInfo.data}
              </span>
            </div>
            <div className="bg-[#3b5998] text-white py-2 rounded-sm border border-[#3b5998] flex items-center justify-center overflow-hidden">
              <span 
                className="text-[11px] font-black uppercase text-center whitespace-nowrap px-1"
                style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
              >
                FAZENDA: {headerInfo.fazenda}
              </span>
            </div>
            <div className="bg-[#3b5998] text-white py-2 rounded-sm border border-[#3b5998] flex items-center justify-center overflow-hidden">
              <span 
                className="text-[11px] font-black uppercase text-center whitespace-nowrap px-1"
                style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
              >
                TALHÃO: {headerInfo.talhao}
              </span>
            </div>
            <div className="bg-[#3b5998] text-white py-2 rounded-sm border border-[#3b5998] flex items-center justify-center overflow-hidden">
              <span 
                className="text-[11px] font-black uppercase text-center whitespace-nowrap px-1"
                style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
              >
                TURNO: {headerInfo.turno}
              </span>
            </div>
            <div className="bg-[#3b5998] text-white py-2 rounded-sm border border-[#3b5998] flex items-center justify-center overflow-hidden">
              <span 
                className="text-[11px] font-black uppercase text-center whitespace-nowrap px-1"
                style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
              >
                PLANTIO: {headerInfo.tipo_plantio}
              </span>
            </div>
          </div>
        </div>

        {/* 2. KPI Section */}
        <div className="grid grid-cols-5 gap-3">
          {metrics.map((metric, idx) => (
            <div key={idx} className="border border-[#3b5998] rounded-sm overflow-hidden flex flex-col bg-white box-border" style={{ boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)', boxSizing: 'border-box' }}>
              <div className="bg-[#3b5998] text-white h-[26px] flex items-center justify-center px-2 w-full">
                <h3 
                  className="text-[12px] font-black uppercase tracking-wider text-center leading-none m-0 p-0 flex items-center justify-center h-full"
                  style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
                >
                  {metric.label.trim()}
                </h3>
              </div>
              <div className="bg-[#f3f4f6] h-[18px] flex items-center justify-center px-2 border-y border-[#3b5998] w-full">
                <span 
                  className="text-[10px] font-black text-[#1e3a8a] uppercase text-center leading-none m-0 p-0 whitespace-nowrap flex items-center justify-center h-full"
                  style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
                >
                  (%) PORCENTAGEM
                </span>
              </div>
              <div className="py-2 pl-3 pr-1 flex items-stretch justify-between flex-1 min-h-0 overflow-visible">
                <div className="flex flex-col w-[55%] min-w-0 h-full justify-between">
                  {/* Item 1: Label (Fixed Top) */}
                  <p className="text-[11px] font-bold text-[#6175ad] uppercase leading-none m-0 p-0 whitespace-nowrap">
                    {metric.label === 'PARALELISMO' ? 'ENTRELINHA (m)' : 
                     metric.label === 'PROFUNDIDADE' ? 'PROFUNDIDADE (m)' :
                     metric.label === 'ESPAÇAMENTO - REBOLO' ? 'ESPAÇAMENTO/ REBOLO (m)' :
                     metric.label === 'TAMANHO - REBOLO' ? 'TAMANHO/REBOLO (cm)' :
                     'GEMAS VIÁVEIS (m linear)'}
                  </p>
                  
                  {/* Item 2: Current Value */}
                  <p className="text-xl font-black text-[#1e3a8a] leading-none m-0 p-0">
                    {formatValue(metric.current)}
                  </p>

                  {/* Item 3: Meta Value */}
                  <p className="text-[11px] font-black text-[#1e3a8a] uppercase leading-none m-0 p-0 whitespace-nowrap">
                    META: {formatValue(metric.meta)}
                  </p>

                  {/* Item 4: VS Meta (Fixed Bottom) */}
                  <p className="text-[11px] font-black text-[#1e3a8a] uppercase leading-none m-0 p-0 whitespace-nowrap">
                    VS META: {metric.vsMeta > 0 ? '+' : ''}{Math.round(metric.vsMeta)}%
                  </p>
                </div>
                <div className="flex-1 flex items-end justify-center overflow-visible pb-0.5">
                  <div className="h-24 w-28">
                    <GaugeChart 
                      value={
                        (['PROFUNDIDADE', 'ESPAÇAMENTO - REBOLO', 'TAMANHO - REBOLO', 'GEMAS VIÁVEIS'].includes(metric.label) ? metric.vsMeta : metric.deviation)
                      } 
                      displayValue={metric.vsMeta}
                      needleColor={getNeedleColor(metric)} 
                      variant={
                        metric.label === 'PROFUNDIDADE' ? 'depth' : 
                        (metric.label === 'TAMANHO - REBOLO' ? 'absolute' : 
                        (metric.label === 'ESPAÇAMENTO - REBOLO' ? 'spacing' : 
                        (metric.label === 'GEMAS VIÁVEIS' ? 'gemas' : 'percentage')))
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* 3. Bar Chart Row */}
        <div className="grid grid-cols-5 gap-3">
          {metrics.map((metric, idx) => (
            <div key={idx} className="border border-[#3b5998] rounded-sm py-2 px-3 bg-white flex flex-col min-h-[220px] box-border" style={{ boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)' }}>
              {idx === 4 ? (
                <>
                  <div className="h-[26px] flex items-center justify-center mb-1 w-full">
                    <h3 
                      className="text-[12px] font-black text-[#1e3a8a] uppercase text-center leading-none m-0 p-0 flex items-center justify-center h-full"
                      style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
                    >
                      VIÁVEIS/INVIÁVEIS (m linear)
                    </h3>
                  </div>
                  <div className="flex-1 flex items-center justify-center min-h-0 overflow-visible">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={inviableStats.filter(s => s.name !== 'INVIÁVEIS' && s.value > 0)}
                          cx="50%"
                          cy="50%"
                          innerRadius="35%"
                          outerRadius="75%"
                          dataKey="value"
                          label={({ name, percent }) => `${(percent * 100).toFixed(0)}%`}
                          labelLine={false}
                          fontSize={11}
                          isAnimationActive={false}
                        >
                          {inviableStats.filter(s => s.name !== 'INVIÁVEIS' && s.value > 0).map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-3 gap-x-1 gap-y-1 mt-2">
                    {inviableStats.map((stat, sIdx) => (
                      <div key={sIdx} className="flex items-center gap-1">
                        <div className="w-1.5 h-1.5 flex-shrink-0" style={{ backgroundColor: stat.color }} />
                        <span className="text-[10px] font-bold text-[#1e3a8a] uppercase truncate">{stat.name}</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="h-[26px] flex items-center justify-center mb-1 w-full">
                    <h3 
                      className="text-[12px] font-black text-[#1e3a8a] uppercase text-center leading-none m-0 p-0 flex items-center justify-center h-full whitespace-nowrap"
                      style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
                    >
                      {metric.label === 'PARALELISMO' ? 'ENTRELINHA (m)' : 
                       metric.label === 'PROFUNDIDADE' ? 'PROFUNDIDADE (m)' :
                       metric.label === 'ESPAÇAMENTO - REBOLO' ? 'ESPAÇAMENTO/ REBOLO (m)' :
                       'TAMANHO/ REBOLO (m)'}
                    </h3>
                  </div>
                  <div className="flex-1 relative min-h-0 overflow-visible">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart 
                        data={[
                          { name: 'ADERENTE', value: metric.aderente },
                          { name: 'NÃO ADERENTE', value: metric.naoAderente }
                        ]}
                        margin={{ top: 10, right: 10, left: 10, bottom: 5 }}
                      >
                        <XAxis dataKey="name" hide />
                        <YAxis hide />
                        <Bar dataKey="value" barSize={20} label={{ position: 'top', fontSize: 11, fontWeight: 'bold', fill: '#1e3a8a' }} isAnimationActive={false}>
                          <Cell fill="#15803d" />
                          <Cell fill="#dc2626" />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex justify-center gap-3 mt-2">
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 bg-[#15803d]" />
                      <span className="text-[10px] font-bold text-[#1e3a8a] uppercase tracking-tighter">ADERENTE</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 bg-[#dc2626]" />
                      <span className="text-[10px] font-bold text-[#1e3a8a] uppercase tracking-tighter">NÃO ADERENTE</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        {/* 4. Evolution Section */}
        <div className="space-y-1">
          <div className="bg-[#3b5998] text-white h-[26px] flex items-center justify-center px-4 rounded-sm border border-[#3b5998] w-full">
            <h2 
              className="text-xs font-black uppercase tracking-widest text-center leading-none m-0 p-0 flex items-center justify-center h-full"
              style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
            >
              EVOLUÇÕES DOS ÚLTIMOS 5 DIAS
            </h2>
          </div>
          
          <div className="grid grid-cols-1 gap-2">
            {[
              { key: 'paralelismo', label: 'PARALELISMO', meta: METAS.entrelinha, unit: 'm' },
              { key: 'profundidade', label: 'PROFUNDIDADE', meta: METAS.sulco_profundidade, unit: 'm' },
              { key: 'espacamento', label: 'ESPAÇAMENTO', meta: METAS.espacamento, unit: 'm' },
              { key: 'tamanho', label: 'TAMANHO - REBOLO', meta: 0.50, unit: 'cm' },
              { key: 'gemas', label: 'GEMAS', meta: METAS.gemas_viaveis, unit: '' },
            ].map((evo, eIdx) => (
              <div key={eIdx} className="border border-[#3b5998] py-1.5 px-4 bg-white min-h-[180px] flex flex-col box-border" style={{ boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)' }}>
                <div className="h-[20px] flex items-center justify-center mb-1 w-full">
                  <h3 
                    className="text-[12px] font-black text-[#1e3a8a] uppercase text-center leading-none m-0 p-0 flex items-center justify-center h-full whitespace-nowrap"
                    style={{ fontFamily: 'Arial, "Segoe UI", sans-serif' }}
                  >
                    EVOLUÇÃO DO {evo.label.trim()} DOS ÚLTIMOS 5 DIAS
                  </h3>
                </div>
                <div className="flex-1 overflow-visible">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={evolutionData} margin={{ top: 20, right: 70, left: 20, bottom: 10 }}>
                      <XAxis 
                        dataKey="date" 
                        hide
                      />
                      <YAxis hide />
                      <Tooltip />
                      <Bar 
                        dataKey={evo.key} 
                        fill="#3b5998" 
                        barSize={50} 
                        label={{ position: 'top', fontSize: 11, fontWeight: 'bold', fill: '#3b5998', formatter: (v: number) => formatValue(v) }} 
                        isAnimationActive={false}
                      />
                      <Line 
                        type="monotone" 
                        dataKey={() => evo.meta} 
                        stroke="#15803d" 
                        strokeWidth={2} 
                        dot={false} 
                        isAnimationActive={false}
                        label={{ 
                          position: 'right', 
                          content: `META: ${formatValue(evo.meta)}`, 
                          fontSize: 10, 
                          fill: '#15803d', 
                          fontWeight: 'bold',
                          offset: 15
                        }} 
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex justify-center gap-8 mt-4">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-2 bg-[#3b5998]" />
                    <span className="text-[10px] font-bold text-[#1e3a8a] uppercase">MÉDIA</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-0.5 bg-[#15803d]" />
                    <span className="text-[10px] font-black text-[#1e3a8a] uppercase">META: {formatValue(evo.meta)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
);
};
