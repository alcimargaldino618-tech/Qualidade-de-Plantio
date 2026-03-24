import React, { useRef, useState } from 'react';
import { ReportHeader } from '../types';
import { formatDateBR, getTodayDate } from '../utils/dateUtils';
import { Calendar, MapPin, Hash, Clock, ChevronDown, PlusCircle, Loader2 } from 'lucide-react';

interface HeaderProps {
  header: ReportHeader;
  onChange: (header: ReportHeader) => void;
  fazendas: string[];
  onAddFazenda: (fazenda: string) => void;
  onReset: () => void;
}

export const Header: React.FC<HeaderProps> = ({ header, onChange, fazendas, onAddFazenda, onReset }) => {
  const dataRef = useRef<HTMLInputElement>(null);
  const fazendaRef = useRef<HTMLInputElement>(null);
  const talhaoRef = useRef<HTMLInputElement>(null);
  const turnoRef = useRef<HTMLSelectElement>(null);
  const [showFazendaList, setShowFazendaList] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [newFazendaCode, setNewFazendaCode] = useState('');
  const [newFazendaName, setNewFazendaName] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    onChange({ ...header, [name]: value.toUpperCase() });
  };

  const handleFazendaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.toUpperCase();
    
    // If it starts with digits, format it
    const match = val.match(/^(\d{0,3})(.*)$/);
    if (match) {
      const digits = match[1];
      let rest = match[2];
      
      if (digits.length === 3 && !rest.startsWith(' - ')) {
        // Auto-insert separator when 3 digits are reached
        rest = ' - ' + rest.replace(/[^A-Z\s]/g, '');
      } else if (rest.includes(' - ')) {
        // Maintain separator and clean name part
        const parts = rest.split(' - ');
        rest = ' - ' + (parts[1] || '').replace(/[^A-Z\s]/g, '');
      } else {
        // If not at 3 digits yet, only allow more digits
        // or if they are typing the name part manually
        if (digits.length < 3) {
          rest = ''; // Block letters until 3 digits
        } else {
          rest = rest.replace(/[^A-Z\s]/g, '');
        }
      }
      
      val = digits + rest;
    } else {
      // Must start with digits
      val = val.replace(/[^0-9]/g, '');
    }

    onChange({ ...header, fazenda: val });
  };

  const formatFazendaOnFinalize = () => {
    let val = header.fazenda.trim();
    if (!val) return;

    // Check if it's just digits
    if (/^\d+$/.test(val)) {
      val = val.padStart(3, '0') + ' - ';
    } else {
      const parts = val.split(' - ');
      let digits = parts[0].replace(/\D/g, '');
      let name = (parts[1] || '').trim();
      
      if (digits.length > 0) {
        digits = digits.padStart(3, '0');
        val = `${digits} - ${name}`;
      }
    }
    onChange({ ...header, fazenda: val });
  };

  const handleTalhaoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 3);
    onChange({ ...header, talhao: val });
  };

  const formatTalhaoOnFinalize = () => {
    if (header.talhao && header.talhao.length > 0) {
      const padded = header.talhao.padStart(3, '0');
      onChange({ ...header, talhao: padded });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>, nextRef?: React.RefObject<HTMLElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const name = e.currentTarget.name;
      const value = (e.currentTarget as HTMLInputElement).value;

      if (name === 'fazenda') {
        // If it's just digits, pad them and add the separator, but stay in the field
        if (/^\d+$/.test(value)) {
          const padded = value.padStart(3, '0') + ' - ';
          onChange({ ...header, fazenda: padded });
          return; // Don't move focus yet
        }
        
        // Strict check: must have 3 digits, " - ", and at least one character for the name
        if (/^\d{3} - .+$/.test(value)) {
          formatFazendaOnFinalize();
          if (nextRef && nextRef.current) {
            nextRef.current.focus();
          }
        } else {
          alert("Digite no formato 001 - nome");
        }
      } else if (name === 'talhao') {
        formatTalhaoOnFinalize();
        if (nextRef && nextRef.current) {
          nextRef.current.focus();
        }
      } else {
        if (nextRef && nextRef.current) {
          nextRef.current.focus();
        }
      }
    }
  };

  return (
    <div className="bg-white p-6 rounded-3xl shadow-sm border border-black/5 mb-6">
      <div className="flex flex-col items-center text-center mb-8">
        <h1 className="text-4xl font-black tracking-tighter text-zinc-900 uppercase whitespace-nowrap">
          Controle de <span className="text-emerald-600">Qualidade</span>
        </h1>
        <div className="flex items-center gap-1.5 text-zinc-500 font-mono text-[10px] mt-2 uppercase tracking-[0.15em] leading-none">
          <span className="shrink-0">Plantio Vertical - Estivas Safra</span>
          <input
            type="text"
            name="safra"
            value={header.safra}
            onChange={handleChange}
            onKeyDown={(e) => handleKeyDown(e, dataRef)}
            className="w-16 bg-transparent border-b border-zinc-200 focus:border-emerald-500 outline-none px-1 font-bold text-zinc-800 font-mono text-[10px] transition-colors"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="relative">
          <label className="absolute -top-2 left-3 px-1 bg-white text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
            Data
          </label>
          <div 
            className="flex items-center border border-zinc-200 rounded-2xl p-3 focus-within:border-emerald-500 transition-colors relative group/date cursor-pointer"
            onClick={() => {
              if (dataRef.current && 'showPicker' in dataRef.current) {
                (dataRef.current as any).showPicker();
              } else if (dataRef.current) {
                dataRef.current.focus();
              }
            }}
          >
            <Calendar className="w-4 h-4 text-zinc-400 mr-2" />
            <input
              ref={dataRef}
              type="date"
              name="data"
              value={header.data}
              onChange={handleChange}
              onKeyDown={(e) => handleKeyDown(e, fazendaRef)}
              onClick={(e) => e.stopPropagation()}
              className="w-full text-sm outline-none bg-transparent"
            />
            <button
              onClick={() => onChange({ ...header, data: getTodayDate() })}
              className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 bg-zinc-100 text-[8px] font-black text-zinc-500 rounded-lg opacity-0 group-hover/date:opacity-100 transition-opacity hover:bg-emerald-500 hover:text-white"
            >
              HOJE
            </button>
          </div>
        </div>

        <div className="relative group">
          <label className="absolute -top-2 left-3 px-1 bg-white text-[10px] font-bold text-zinc-400 uppercase tracking-wider z-20">
            Fazenda
          </label>
          <div className="flex items-center border border-zinc-200 rounded-2xl p-3 focus-within:border-emerald-500 transition-colors relative">
            {(!header.fazenda || showFazendaList) ? (
              <Loader2 className="w-4 h-4 text-emerald-500 mr-2 animate-spin" />
            ) : (
              <MapPin className="w-4 h-4 text-zinc-400 mr-2" />
            )}
            <input
              ref={fazendaRef}
              type="text"
              name="fazenda"
              placeholder="000 - NOME"
              list="fazendas-list"
              value={header.fazenda}
              onChange={handleFazendaChange}
              onBlur={() => {
                formatFazendaOnFinalize();
                // Delay hiding to allow click on option
                setTimeout(() => setShowFazendaList(false), 200);
              }}
              onFocus={() => setShowFazendaList(true)}
              onKeyDown={(e) => handleKeyDown(e, talhaoRef)}
              className="w-full text-sm outline-none bg-transparent"
            />
            <button 
              type="button"
              onClick={() => setShowFazendaList(!showFazendaList)}
              className="p-1 hover:bg-zinc-100 rounded-lg transition-colors"
            >
              <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform ${showFazendaList ? 'rotate-180' : ''}`} />
            </button>
            
            <datalist id="fazendas-list">
              {fazendas.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>

            {showFazendaList && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-zinc-200 rounded-2xl shadow-xl z-50 overflow-hidden py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="px-4 py-2 text-[10px] font-bold text-zinc-400 uppercase tracking-widest border-b border-zinc-50 mb-1 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-3 h-3 animate-spin text-emerald-500" />
                    <span>Sugestões</span>
                  </div>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsRegistering(true);
                      setShowFazendaList(false);
                    }}
                    className="text-emerald-600 hover:text-emerald-700 transition-colors text-xs font-black uppercase tracking-tight"
                  >
                    + Cadastrar
                  </button>
                </div>
                <div className="max-h-[200px] overflow-y-auto custom-scrollbar">
                  {fazendas.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        onChange({ ...header, fazenda: f });
                        setShowFazendaList(false);
                        if (talhaoRef.current) talhaoRef.current.focus();
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs font-bold text-zinc-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors flex items-center justify-between group"
                    >
                      {f}
                      <div className="w-4 h-4 rounded-full border border-zinc-200 group-hover:border-emerald-500 group-hover:bg-emerald-500/10 flex items-center justify-center transition-all">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Register Fazenda Modal */}
        {isRegistering && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="p-6 border-b border-zinc-100 flex justify-between items-center bg-zinc-50/50">
                <h3 className="text-lg font-black text-zinc-900 tracking-tight uppercase">Cadastrar Fazenda</h3>
                <button onClick={() => setIsRegistering(false)} className="p-2 hover:bg-zinc-200 rounded-xl transition-colors">
                  <Hash className="w-5 h-5 text-zinc-400" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider ml-1">Código (3 dígitos)</label>
                  <input
                    type="text"
                    placeholder="000"
                    maxLength={3}
                    value={newFazendaCode}
                    onChange={(e) => setNewFazendaCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider ml-1">Nome da Fazenda</label>
                  <input
                    type="text"
                    placeholder="NOME"
                    value={newFazendaName}
                    onChange={(e) => setNewFazendaName(e.target.value.toUpperCase())}
                    className="w-full px-4 py-3 bg-zinc-50 border border-zinc-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                  />
                </div>
              </div>
              <div className="p-6 bg-zinc-50/50 border-t border-zinc-100 flex gap-3">
                <button
                  onClick={() => setIsRegistering(false)}
                  className="flex-1 px-6 py-3 border border-zinc-200 text-zinc-600 rounded-2xl text-xs font-bold uppercase tracking-wider hover:bg-white transition-all"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    if (newFazendaCode.length > 0 && newFazendaName.trim().length > 0) {
                      const code = newFazendaCode.padStart(3, '0');
                      const full = `${code} - ${newFazendaName.trim().toUpperCase()}`;
                      onAddFazenda(full);
                      onChange({ ...header, fazenda: full });
                      setIsRegistering(false);
                      setNewFazendaCode('');
                      setNewFazendaName('');
                      if (talhaoRef.current) talhaoRef.current.focus();
                    } else {
                      alert('Preencha o código e o nome corretamente.');
                    }
                  }}
                  className="flex-1 px-6 py-4 bg-emerald-500 text-white rounded-2xl text-sm font-black uppercase tracking-wider hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
                >
                  Confirmar
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="relative">
          <label className="absolute -top-2 left-3 px-1 bg-white text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
            Talhão
          </label>
          <div className="flex items-center border border-zinc-200 rounded-2xl p-3 focus-within:border-emerald-500 transition-colors">
            <Hash className="w-4 h-4 text-zinc-400 mr-2" />
            <input
              ref={talhaoRef}
              type="text"
              inputMode="numeric"
              name="talhao"
              placeholder="000"
              value={header.talhao}
              onChange={handleTalhaoChange}
              onBlur={formatTalhaoOnFinalize}
              onKeyDown={(e) => handleKeyDown(e, turnoRef)}
              className="w-full text-sm outline-none bg-transparent"
            />
          </div>
        </div>

        <div className="relative">
          <label className="absolute -top-2 left-3 px-1 bg-white text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
            Turno
          </label>
          <div className="flex items-center border border-zinc-200 rounded-2xl p-3 focus-within:border-emerald-500 transition-colors">
            <Clock className="w-4 h-4 text-zinc-400 mr-2" />
            <select
              ref={turnoRef}
              name="turno"
              value={header.turno}
              onChange={handleChange}
              onKeyDown={(e) => handleKeyDown(e)}
              className="w-full text-sm outline-none bg-transparent appearance-none"
            >
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
              <option value="NÃO IDENTIFICADO">NÃO IDENTIFICADO</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
